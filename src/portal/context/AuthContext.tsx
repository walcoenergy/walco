import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Session } from '@supabase/supabase-js';
import {
  IDLE_LAST_ACTIVITY_KEY,
  IDLE_LOGOUT_MESSAGE,
  IDLE_LOGOUT_REASON_KEY,
  IDLE_TIMEOUT_MS,
  clearStoredActivity,
  writeStoredActivity,
} from '../hooks/useIdleAutoLogout';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
import { PORTAL_MODULES } from '../modules/registry';
import type {
  AppModuleRecord,
  ModulePermission,
  UserModuleAccessRecord,
  UserProfile,
  UserRole,
} from '../types/auth';

interface AuthContextValue {
  configured: boolean;
  loading: boolean;
  session: Session | null;
  profile: UserProfile | null;
  modules: AppModuleRecord[];
  permissions: Record<string, ModulePermission>;
  needsPasswordReset: boolean;
  authError: string | null;
  authNotice: string | null;
  clearAuthError: () => void;
  clearAuthNotice: () => void;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: (options?: { reason?: 'idle' | 'manual' }) => Promise<void>;
  requestPasswordReset: (email: string) => Promise<{ error: string | null }>;
  updateOwnPassword: (newPassword: string) => Promise<{ error: string | null }>;
  refreshProfile: () => Promise<void>;
  hasRole: (roles: UserRole[]) => boolean;
  canAccessModule: (slug: string, level?: 'view' | 'edit') => boolean;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

function getPortalRedirectUrl(hashPath: string): string {
  if (typeof window === 'undefined') return '';
  return `${window.location.origin}/app/${hashPath}`;
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [loading, setLoading] = useState<boolean>(isSupabaseConfigured);
  const [session, setSession] = useState<Session | null>(null);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [modules, setModules] = useState<AppModuleRecord[]>([]);
  const [permissions, setPermissions] = useState<Record<string, ModulePermission>>({});
  const [needsPasswordReset, setNeedsPasswordReset] = useState<boolean>(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    try {
      return window.localStorage.getItem(IDLE_LOGOUT_REASON_KEY) === 'idle'
        ? IDLE_LOGOUT_MESSAGE
        : null;
    } catch {
      return null;
    }
  });

  // Mantém o ID do usuário já carregado para evitar recarregar/desmontar a tela no TOKEN_REFRESHED ao trocar de aba
  const loadedUserIdRef = useRef<string | null>(null);

  const clearAuthError = useCallback(() => setAuthError(null), []);
  const clearAuthNotice = useCallback(() => {
    setAuthNotice(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.removeItem(IDLE_LOGOUT_REASON_KEY);
      } catch {
        // ignora
      }
    }
  }, []);

  const loadUserContext = useCallback(
    async (activeSession: Session | null, options?: { silent?: boolean }) => {
      const silent = Boolean(options?.silent);

      if (!supabase || !activeSession?.user) {
        loadedUserIdRef.current = null;
        setProfile(null);
        setModules([]);
        setPermissions({});
        setLoading(false);
        return;
      }

      if (!silent) {
        setLoading(true);
      }

      try {
        const userId = activeSession.user.id;
        const { data: profileData, error: profileErr } = await supabase
          .from('user_profiles')
          .select('*')
          .eq('id', userId)
          .single<UserProfile>();

        if (profileErr || !profileData) {
          loadedUserIdRef.current = null;
          if (supabase) {
            await supabase.auth.signOut();
          }
          setSession(null);
          setProfile(null);
          setModules([]);
          setPermissions({});
          setAuthError(
            'Perfil de acesso não encontrado. Solicite ao administrador da Walco o cadastro do seu usuário.'
          );
          return;
        }

        if (!profileData.is_active) {
          loadedUserIdRef.current = null;
          if (supabase) {
            await supabase.auth.signOut();
          }
          setSession(null);
          setProfile(null);
          setModules([]);
          setPermissions({});
          setAuthError(
            'Sua conta está temporariamente bloqueada ou inativa. Entre em contato com o administrador da Walco.'
          );
          return;
        }

        const [modulesRes, grantsRes] = await Promise.all([
          supabase
            .from('app_modules')
            .select('*')
            .eq('is_enabled', true)
            .order('sort_order', { ascending: true }),
          supabase.from('user_module_access').select('*').eq('user_id', userId),
        ]);

        if (modulesRes.error || grantsRes.error) {
          const errMsg = modulesRes.error?.message ?? grantsRes.error?.message ?? 'Erro desconhecido';
          setAuthError(`Erro ao carregar permissões de acesso: ${errMsg}`);
        }

        const permMap: Record<string, ModulePermission> = {};
        for (const row of (grantsRes.data ?? []) as UserModuleAccessRecord[]) {
          permMap[row.module_slug] = {
            canView: row.can_view,
            canEdit: row.can_edit,
          };
        }

        loadedUserIdRef.current = userId;
        setProfile(profileData);
        setModules((modulesRes.data ?? []) as AppModuleRecord[]);
        setPermissions(permMap);
        if (profileData.must_change_password) {
          setNeedsPasswordReset(true);
        }

        if (!silent) {
          void supabase.rpc('record_my_login');
        }
      } finally {
        setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(async ({ data }) => {
      if (!mounted) return;
      if (data.session) {
        let expiredByIdle = false;
        try {
          const rawLast = window.localStorage.getItem(IDLE_LAST_ACTIVITY_KEY);
          if (rawLast) {
            const lastTs = Number(rawLast);
            if (Number.isFinite(lastTs) && lastTs > 0 && Date.now() - lastTs >= IDLE_TIMEOUT_MS) {
              expiredByIdle = true;
            }
          } else {
            writeStoredActivity(Date.now());
          }
        } catch {
          // ignora
        }

        if (expiredByIdle) {
          loadedUserIdRef.current = null;
          clearStoredActivity();
          try {
            window.localStorage.setItem(IDLE_LOGOUT_REASON_KEY, 'idle');
          } catch {
            // ignora
          }
          if (supabase) {
            await supabase.auth.signOut();
          }
          if (!mounted) return;
          setSession(null);
          setProfile(null);
          setModules([]);
          setPermissions({});
          setAuthNotice(IDLE_LOGOUT_MESSAGE);
          setLoading(false);
          return;
        }
      }
      setSession(data.session);
      void loadUserContext(data.session, { silent: false });
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setNeedsPasswordReset(true);
        if (nextSession) {
          void loadUserContext(nextSession, { silent: loadedUserIdRef.current === nextSession.user.id });
        }
        return;
      }

      if (event === 'SIGNED_OUT') {
        loadedUserIdRef.current = null;
        setProfile(null);
        setModules([]);
        setPermissions({});
        setNeedsPasswordReset(false);
        setLoading(false);
        return;
      }

      // Ao voltar de outra aba no navegador, o Supabase dispara TOKEN_REFRESHED / SIGNED_IN para o mesmo usuário.
      // Atualizamos apenas a sessão sem chamar setLoading(true), preservando a tela e dados digitados.
      if (event === 'TOKEN_REFRESHED') {
        return;
      }

      const sameLoadedUser =
        Boolean(nextSession?.user?.id) &&
        nextSession?.user?.id === loadedUserIdRef.current;

      if (sameLoadedUser) {
        return;
      }

      if (nextSession) {
        void loadUserContext(nextSession, { silent: false });
      } else {
        loadedUserIdRef.current = null;
        setLoading(false);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [loadUserContext]);

  const signIn = useCallback(async (email: string, password: string) => {
    if (!supabase) {
      return { error: 'Supabase não configurado.' };
    }
    setAuthError(null);
    clearAuthNotice();
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim().toLowerCase(),
      password,
    });
    if (error) {
      if (/Invalid login credentials/i.test(error.message)) {
        return { error: 'E-mail ou senha inválidos.' };
      }
      if (/User is banned/i.test(error.message)) {
        return { error: 'Conta bloqueada pelo administrador da Walco.' };
      }
      return { error: error.message };
    }
    writeStoredActivity(Date.now());
    return { error: null };
  }, [clearAuthNotice]);

  const signOut = useCallback(async (options?: { reason?: 'idle' | 'manual' }) => {
    if (!supabase) return;
    loadedUserIdRef.current = null;
    clearStoredActivity();
    if (options?.reason === 'idle') {
      try {
        window.localStorage.setItem(IDLE_LOGOUT_REASON_KEY, 'idle');
      } catch {
        // ignora
      }
      setAuthNotice(IDLE_LOGOUT_MESSAGE);
    } else {
      clearAuthNotice();
    }
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setModules([]);
    setPermissions({});
    setNeedsPasswordReset(false);
  }, [clearAuthNotice]);

  const requestPasswordReset = useCallback(async (email: string) => {
    if (!supabase) {
      return { error: 'Supabase não configurado.' };
    }
    const { error } = await supabase.auth.resetPasswordForEmail(email.trim().toLowerCase(), {
      redirectTo: getPortalRedirectUrl('#/redefinir-senha'),
    });
    if (error) {
      return { error: error.message };
    }
    return { error: null };
  }, []);

  const updateOwnPassword = useCallback(
    async (newPassword: string) => {
      if (!supabase || !profile) {
        return { error: 'Sessão inválida.' };
      }

      const { error } = await supabase.auth.updateUser({ password: newPassword });
      if (error) {
        return { error: error.message };
      }

      if (profile.must_change_password) {
        const { error: flagErr } = await supabase
          .from('user_profiles')
          .update({ must_change_password: false })
          .eq('id', profile.id);
        if (flagErr) {
          return {
            error: `Senha alterada, mas falhou ao atualizar perfil: ${flagErr.message}`,
          };
        }
      }

      setNeedsPasswordReset(false);
      await loadUserContext(session, { silent: true });
      return { error: null };
    },
    [profile, session, loadUserContext]
  );

  const refreshProfile = useCallback(async () => {
    await loadUserContext(session, { silent: true });
  }, [loadUserContext, session]);

  const hasRole = useCallback(
    (roles: UserRole[]) => {
      if (!profile || !profile.is_active) return false;
      return roles.includes(profile.role);
    },
    [profile]
  );

  const canAccessModule = useCallback(
    (slug: string, level: 'view' | 'edit' = 'view') => {
      if (!profile || !profile.is_active) return false;
      if (profile.role === 'admin') return true;
      if (slug === 'painel') return true;
      if (slug === 'usuarios' || slug === 'empresas') return false;

      const modDef = PORTAL_MODULES.find((m) => m.slug === slug);
      if (modDef && !modDef.allowedRoles.includes(profile.role)) return false;

      // Garantia estrita: cliente nunca tem edição em Propostas Comerciais
      if (profile.role === 'cliente' && slug === 'propostas' && level === 'edit') return false;

      const explicit = permissions[slug];
      if (!explicit) return false;
      return level === 'edit' ? explicit.canView && explicit.canEdit : explicit.canView;
    },
    [profile, permissions]
  );

  return (
    <AuthContext.Provider
      value={{
        configured: isSupabaseConfigured,
        loading,
        session,
        profile,
        modules,
        permissions,
        needsPasswordReset,
        authError,
        authNotice,
        clearAuthError,
        clearAuthNotice,
        signIn,
        signOut,
        requestPasswordReset,
        updateOwnPassword,
        refreshProfile,
        hasRole,
        canAccessModule,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth deve ser utilizado dentro de AuthProvider.');
  }
  return ctx;
}
