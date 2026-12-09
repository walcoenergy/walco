import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import type { Session } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../lib/supabase';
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
  clearAuthError: () => void;
  signIn: (email: string, password: string) => Promise<{ error: string | null }>;
  signOut: () => Promise<void>;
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

  const clearAuthError = useCallback(() => setAuthError(null), []);

  const loadUserContext = useCallback(async (activeSession: Session | null) => {
    if (!supabase || !activeSession?.user) {
      setProfile(null);
      setModules([]);
      setPermissions({});
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const userId = activeSession.user.id;
      const { data: profileData, error: profileErr } = await supabase
        .from('user_profiles')
        .select('*')
        .eq('id', userId)
        .single<UserProfile>();

      if (profileErr || !profileData) {
        await supabase.auth.signOut();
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
        await supabase.auth.signOut();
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
        supabase
          .from('user_module_access')
          .select('*')
          .eq('user_id', userId),
      ]);

      const permMap: Record<string, ModulePermission> = {};
      for (const row of (grantsRes.data ?? []) as UserModuleAccessRecord[]) {
        permMap[row.module_slug] = {
          canView: row.can_view,
          canEdit: row.can_edit,
        };
      }

      setProfile(profileData);
      setModules((modulesRes.data ?? []) as AppModuleRecord[]);
      setPermissions(permMap);
      if (profileData.must_change_password) {
        setNeedsPasswordReset(true);
      }

      // Atualiza último login sem travar a renderização
      void supabase.rpc('record_my_login');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      return;
    }

    let mounted = true;

    void supabase.auth.getSession().then(({ data }) => {
      if (!mounted) return;
      setSession(data.session);
      void loadUserContext(data.session);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, nextSession) => {
      if (!mounted) return;
      setSession(nextSession);

      if (event === 'PASSWORD_RECOVERY') {
        setNeedsPasswordReset(true);
      }

      if (event === 'SIGNED_OUT') {
        setProfile(null);
        setModules([]);
        setPermissions({});
        setNeedsPasswordReset(false);
        setLoading(false);
        return;
      }

      if (nextSession) {
        void loadUserContext(nextSession);
      } else {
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
    return { error: null };
  }, []);

  const signOut = useCallback(async () => {
    if (!supabase) return;
    await supabase.auth.signOut();
    setSession(null);
    setProfile(null);
    setModules([]);
    setPermissions({});
    setNeedsPasswordReset(false);
  }, []);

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
        await supabase
          .from('user_profiles')
          .update({ must_change_password: false })
          .eq('id', profile.id);
      }

      setNeedsPasswordReset(false);
      await loadUserContext(session);
      return { error: null };
    },
    [profile, session, loadUserContext]
  );

  const refreshProfile = useCallback(async () => {
    await loadUserContext(session);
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
      if (slug === 'usuarios') return false;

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
        clearAuthError,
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
