import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Ban,
  CheckCircle2,
  History,
  KeyRound,
  Loader2,
  Mail,
  Plus,
  RefreshCw,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCog,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { invokeAdminUsersFunction, supabase } from '../lib/supabase';
import {
  ROLE_BADGE_CLASSES,
  ROLE_LABELS,
  USER_ROLES,
  type AccessAuditLogRecord,
  type AppModuleRecord,
  type ModuleGrantInput,
  type UserModuleAccessRecord,
  type UserProfile,
  type UserRole,
} from '../types/auth';

const AUDIT_ACTION_LABELS: Record<string, string> = {
  user_created: 'Usuário cadastrado',
  user_updated: 'Perfil e permissões atualizados',
  user_deactivated: 'Conta bloqueada',
  permissions_updated: 'Permissões atualizadas',
  password_reset_sent: 'Reset de senha enviado',
};

function formatDateTime(iso: string | null): string {
  if (!iso) return '—';
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      dateStyle: 'short',
      timeStyle: 'short',
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function UsersAdminPage() {
  const { profile: currentAdmin } = useAuth();

  const [loading, setLoading] = useState(true);
  const [users, setUsers] = useState<UserProfile[]>([]);
  const [modules, setModules] = useState<AppModuleRecord[]>([]);
  const [allAccess, setAllAccess] = useState<UserModuleAccessRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AccessAuditLogRecord[]>([]);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Filters
  const [search, setSearch] = useState('');
  const [roleFilter, setRoleFilter] = useState<'all' | UserRole>('all');
  const [statusFilter, setStatusFilter] = useState<'all' | 'active' | 'blocked'>('all');

  // Create Modal
  const [createOpen, setCreateOpen] = useState(false);
  const [createSaving, setCreateSaving] = useState(false);
  const [createError, setCreateError] = useState<string | null>(null);
  const [newName, setNewName] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newPhone, setNewPhone] = useState('');
  const [newRole, setNewRole] = useState<UserRole>('operador');
  const [credentialMode, setCredentialMode] = useState<'invite' | 'password'>('password');
  const [tempPassword, setTempPassword] = useState('');
  const [newGrants, setNewGrants] = useState<Record<string, { canView: boolean; canEdit: boolean }>>(
    {}
  );

  // Edit Modal
  const [editingUser, setEditingUser] = useState<UserProfile | null>(null);
  const [editSaving, setEditSaving] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);
  const [editName, setEditName] = useState('');
  const [editPhone, setEditPhone] = useState('');
  const [editRole, setEditRole] = useState<UserRole>('cliente');
  const [editActive, setEditActive] = useState(true);
  const [editGrants, setEditGrants] = useState<
    Record<string, { canView: boolean; canEdit: boolean }>
  >({});

  const loadData = useCallback(async () => {
    if (!supabase) return;
    setLoading(true);
    setLoadError(null);
    try {
      const [usersRes, modulesRes, accessRes, logsRes] = await Promise.all([
        supabase.from('user_profiles').select('*').order('created_at', { ascending: false }),
        supabase.from('app_modules').select('*').order('sort_order', { ascending: true }),
        supabase.from('user_module_access').select('*'),
        supabase
          .from('access_audit_logs')
          .select('*')
          .order('created_at', { ascending: false })
          .limit(15),
      ]);

      if (usersRes.error) {
        setLoadError(usersRes.error.message);
        return;
      }

      setUsers((usersRes.data ?? []) as UserProfile[]);
      setModules((modulesRes.data ?? []) as AppModuleRecord[]);
      setAllAccess((accessRes.data ?? []) as UserModuleAccessRecord[]);
      setAuditLogs((logsRes.data ?? []) as AccessAuditLogRecord[]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 15_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const userNameById = useMemo(() => {
    const map: Record<string, string> = {};
    for (const u of users) {
      map[u.id] = u.full_name || u.email;
    }
    return map;
  }, [users]);

  const grantsByUser = useMemo(() => {
    const map: Record<string, UserModuleAccessRecord[]> = {};
    for (const row of allAccess) {
      if (!row.can_view) continue;
      if (!map[row.user_id]) map[row.user_id] = [];
      map[row.user_id].push(row);
    }
    return map;
  }, [allAccess]);

  const filteredUsers = useMemo(() => {
    const q = search.trim().toLowerCase();
    return users.filter((u) => {
      if (roleFilter !== 'all' && u.role !== roleFilter) return false;
      if (statusFilter === 'active' && !u.is_active) return false;
      if (statusFilter === 'blocked' && u.is_active) return false;
      if (!q) return true;
      return (
        u.full_name.toLowerCase().includes(q) ||
        u.email.toLowerCase().includes(q) ||
        (u.phone ?? '').toLowerCase().includes(q)
      );
    });
  }, [users, search, roleFilter, statusFilter]);

  const stats = useMemo(
    () => ({
      total: users.length,
      active: users.filter((u) => u.is_active).length,
      admins: users.filter((u) => u.role === 'admin' && u.is_active).length,
      blocked: users.filter((u) => !u.is_active).length,
    }),
    [users]
  );

  const manageableModules = useMemo(
    () => modules.filter((m) => m.slug !== 'painel' && m.slug !== 'usuarios' && m.slug !== 'empresas'),
    [modules]
  );

  const openCreateModal = () => {
    setCreateError(null);
    setNewName('');
    setNewEmail('');
    setNewPhone('');
    setNewRole('operador');
    setCredentialMode('password');
    setTempPassword('');
    const initial: Record<string, { canView: boolean; canEdit: boolean }> = {};
    for (const m of manageableModules) {
      initial[m.slug] = { canView: true, canEdit: false };
    }
    setNewGrants(initial);
    setCreateOpen(true);
  };

  const openEditModal = (u: UserProfile) => {
    setEditError(null);
    setEditingUser(u);
    setEditName(u.full_name);
    setEditPhone(u.phone ?? '');
    setEditRole(u.role);
    setEditActive(u.is_active);

    const existing = grantsByUser[u.id] ?? [];
    const map: Record<string, { canView: boolean; canEdit: boolean }> = {};
    for (const m of manageableModules) {
      const found = existing.find((g) => g.module_slug === m.slug);
      map[m.slug] = {
        canView: Boolean(found?.can_view),
        canEdit: Boolean(found?.can_edit),
      };
    }
    setEditGrants(map);
  };

  const buildGrantsArray = (
    grantMap: Record<string, { canView: boolean; canEdit: boolean }>
  ): ModuleGrantInput[] => {
    return Object.entries(grantMap).map(([moduleSlug, val]) => ({
      moduleSlug,
      canView: val.canView,
      canEdit: val.canView && val.canEdit,
    }));
  };

  const handleCreateUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setCreateError(null);

    if (credentialMode === 'password' && tempPassword.length < 8) {
      setCreateError('A senha temporária deve ter pelo menos 8 caracteres.');
      return;
    }

    setCreateSaving(true);
    try {
      const redirectTo =
        typeof window !== 'undefined' ? `${window.location.origin}/app/#/redefinir-senha` : '';

      const res = await invokeAdminUsersFunction({
        action: 'create_user',
        email: newEmail.trim().toLowerCase(),
        fullName: newName.trim(),
        phone: newPhone.trim(),
        role: newRole,
        credentialMode,
        tempPassword,
        redirectTo,
        moduleGrants: buildGrantsArray(newGrants),
      });

      if (res.errorMessage) {
        if (res.functionUnavailable) {
          setCreateError(
            'A Edge Function "admin-users" ainda não foi publicada no seu Supabase. Você pode publicá-la (ver GUIA_CONFIGURACAO_SUPABASE_WALCO.md) ou criar a conta em Authentication > Users no painel do Supabase — o perfil aparecerá aqui automaticamente para gerenciar papéis e módulos.'
          );
        } else {
          setCreateError(res.errorMessage);
        }
        return;
      }

      setCreateOpen(false);
      setToast({ type: 'ok', text: `Usuário ${newName.trim()} cadastrado com sucesso.` });
      await loadData();
    } finally {
      setCreateSaving(false);
    }
  };

  const handleUpdateUser = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!editingUser || !supabase || !currentAdmin) return;
    setEditError(null);

    if (editingUser.id === currentAdmin.id && (!editActive || editRole !== 'admin')) {
      setEditError('Por segurança, você não pode bloquear ou rebaixar a sua própria conta Admin.');
      return;
    }

    setEditSaving(true);
    try {
      const grantsPayload = buildGrantsArray(editGrants);
      const res = await invokeAdminUsersFunction({
        action: 'update_user',
        userId: editingUser.id,
        fullName: editName.trim(),
        phone: editPhone.trim(),
        role: editRole,
        isActive: editActive,
        moduleGrants: grantsPayload,
      });

      // Fallback direto via RLS caso a Edge Function ainda não esteja implantada
      if (res.functionUnavailable) {
        const { error: upErr } = await supabase
          .from('user_profiles')
          .update({
            full_name: editName.trim(),
            phone: editPhone.trim() || null,
            role: editRole,
            is_active: editActive,
          })
          .eq('id', editingUser.id);

        if (upErr) {
          setEditError(upErr.message);
          return;
        }

        const { error: delErr } = await supabase
          .from('user_module_access')
          .delete()
          .eq('user_id', editingUser.id);
        if (delErr) {
          setEditError(delErr.message);
          return;
        }

        const activeGrants = grantsPayload
          .filter((g) => g.canView)
          .map((g) => ({
            user_id: editingUser.id,
            module_slug: g.moduleSlug,
            can_view: true,
            can_edit: g.canEdit,
            granted_by: currentAdmin.id,
          }));

        if (activeGrants.length > 0) {
          const { error: grantErr } = await supabase.from('user_module_access').insert(activeGrants);
          if (grantErr) {
            setEditError(grantErr.message);
            return;
          }
        }

        await supabase.from('access_audit_logs').insert({
          actor_id: currentAdmin.id,
          target_user_id: editingUser.id,
          action: editActive ? 'user_updated' : 'user_deactivated',
          details: { role: editRole, isActive: editActive, via: 'rls' },
        });
      } else if (res.errorMessage) {
        setEditError(res.errorMessage);
        return;
      }

      setEditingUser(null);
      setToast({ type: 'ok', text: `Permissões de ${editName.trim()} atualizadas.` });
      await loadData();
    } finally {
      setEditSaving(false);
    }
  };

  const handleSendPasswordReset = async (u: UserProfile) => {
    if (!supabase || !currentAdmin) return;
    setEditError(null);
    const redirectTo =
      typeof window !== 'undefined' ? `${window.location.origin}/app/#/redefinir-senha` : '';

    const { error } = await supabase.auth.resetPasswordForEmail(u.email, { redirectTo });
    if (error) {
      setEditError(error.message);
      return;
    }

    await supabase.from('access_audit_logs').insert({
      actor_id: currentAdmin.id,
      target_user_id: u.id,
      action: 'password_reset_sent',
      details: { email: u.email },
    });

    setToast({ type: 'ok', text: `Link de redefinição enviado para ${u.email}.` });
    await loadData();
  };

  if (!currentAdmin || currentAdmin.role !== 'admin') {
    return (
      <div className="rounded-2xl border border-rose-200 bg-white p-8 text-center shadow-sm">
        <ShieldAlert className="mx-auto h-10 w-10 text-rose-600" />
        <h2 className="mt-3 text-lg font-bold text-walco-navy-900">Acesso Restrito</h2>
        <p className="mt-1 text-sm text-walco-graphite-600">
          Somente usuários com perfil <strong>Administrador</strong> podem gerenciar contas e
          permissões.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6">
      {/* Feedback Toast */}
      {toast && (
        <div
          className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-3 text-sm font-medium shadow-sm ${
            toast.type === 'ok'
              ? 'border-walco-green-500/40 bg-white text-walco-navy-900'
              : 'border-rose-200 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-walco-green-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            className="text-slate-400 hover:text-walco-navy-900"
            aria-label="Fechar aviso"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      )}

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
        {[
          { label: 'Total de Contas', value: stats.total, tone: 'text-walco-navy-900' },
          { label: 'Contas Ativas', value: stats.active, tone: 'text-walco-green-700' },
          { label: 'Administradores', value: stats.admins, tone: 'text-walco-navy-600' },
          { label: 'Bloqueadas', value: stats.blocked, tone: 'text-rose-600' },
        ].map((kpi) => (
          <div key={kpi.label} className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-[11px] font-bold tracking-wider text-walco-graphite-600 uppercase">
              {kpi.label}
            </div>
            <div className={`mt-1 font-display text-2xl font-extrabold ${kpi.tone}`}>{kpi.value}</div>
          </div>
        ))}
      </div>

      {/* Controls & Users Table */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex flex-col gap-4 border-b border-slate-100 p-5 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-lg font-bold text-walco-navy-900">Usuários Cadastrados</h2>
            <p className="text-xs text-walco-graphite-600">
              Gerencie papéis, bloqueios e módulos liberados por usuário.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => void loadData()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`} />
              <span>Atualizar</span>
            </button>
            <button
              type="button"
              onClick={openCreateModal}
              className="inline-flex items-center gap-1.5 rounded-lg bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white transition-colors hover:bg-walco-navy-800 sm:text-sm"
            >
              <Plus className="h-4 w-4 text-walco-green-400" />
              <span>Novo Usuário</span>
            </button>
          </div>
        </div>

        {/* Search & Filters */}
        <div className="grid grid-cols-1 gap-3 border-b border-slate-100 bg-walco-surface/50 px-5 py-3.5 md:grid-cols-12">
          <div className="relative md:col-span-6">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              aria-label="Buscar usuário por nome, e-mail ou telefone"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar por nome, e-mail ou telefone..."
              className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:outline-none"
            />
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filtrar por papel"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value as 'all' | UserRole)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
            >
              <option value="all">Todos os papéis</option>
              {USER_ROLES.map((r) => (
                <option key={r} value={r}>
                  {ROLE_LABELS[r]}
                </option>
              ))}
            </select>
          </div>

          <div className="md:col-span-3">
            <select
              aria-label="Filtrar por status"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | 'active' | 'blocked')}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
            >
              <option value="all">Todos os status</option>
              <option value="active">Somente ativos</option>
              <option value="blocked">Somente bloqueados</option>
            </select>
          </div>
        </div>

        {loadError && (
          <div
            role="alert"
            className="m-5 flex items-center gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-900"
          >
            <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>{loadError}</span>
          </div>
        )}

        {loading ? (
          <div className="flex items-center justify-center gap-2 py-12 text-sm text-walco-graphite-600">
            <Loader2 className="h-5 w-5 animate-spin text-walco-navy-900" />
            <span>Carregando usuários e permissões...</span>
          </div>
        ) : filteredUsers.length === 0 ? (
          <div className="py-12 text-center text-sm text-walco-graphite-600">
            Nenhum usuário encontrado com os filtros aplicados.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-200 bg-slate-50/80 text-[11px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                  <th className="px-5 py-3">Usuário</th>
                  <th className="px-4 py-3">Papel</th>
                  <th className="px-4 py-3">Status</th>
                  <th className="px-4 py-3">Módulos</th>
                  <th className="px-4 py-3">Último Acesso</th>
                  <th className="px-5 py-3 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredUsers.map((u) => {
                  const userGrants = grantsByUser[u.id] ?? [];
                  return (
                    <tr key={u.id} className="hover:bg-walco-surface/50">
                      <td className="px-5 py-3.5">
                        <div className="font-bold text-walco-navy-900">{u.full_name}</div>
                        <div className="text-xs text-walco-graphite-600">{u.email}</div>
                        {u.phone && (
                          <div className="text-[11px] text-slate-500">{u.phone}</div>
                        )}
                      </td>
                      <td className="px-4 py-3.5">
                        <span
                          className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-bold ${
                            ROLE_BADGE_CLASSES[u.role]
                          }`}
                        >
                          {ROLE_LABELS[u.role]}
                        </span>
                      </td>
                      <td className="px-4 py-3.5">
                        {u.is_active ? (
                          <span className="inline-flex items-center gap-1 rounded-full bg-walco-green-500/15 px-2.5 py-0.5 text-xs font-bold text-walco-green-700">
                            <ShieldCheck className="h-3.5 w-3.5" />
                            <span>Ativo</span>
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-1 rounded-full bg-rose-100 px-2.5 py-0.5 text-xs font-bold text-rose-700">
                            <Ban className="h-3.5 w-3.5" />
                            <span>Bloqueado</span>
                          </span>
                        )}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-walco-graphite-600">
                        {u.role === 'admin'
                          ? 'Acesso total'
                          : userGrants.length > 0
                            ? `${userGrants.length} módulo(s)`
                            : 'Somente Painel'}
                      </td>
                      <td className="px-4 py-3.5 text-xs text-walco-graphite-600">
                        {formatDateTime(u.last_login_at)}
                      </td>
                      <td className="px-5 py-3.5 text-right">
                        <button
                          type="button"
                          onClick={() => openEditModal(u)}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-walco-navy-900 transition-colors hover:border-walco-navy-900 hover:bg-walco-surface"
                        >
                          <UserCog className="h-3.5 w-3.5 text-walco-green-600" />
                          <span>Gerenciar</span>
                        </button>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Recent Audit Log */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
          <History className="h-4 w-4 text-walco-green-600" />
          <span>Registro Recente de Auditoria</span>
        </div>

        {auditLogs.length === 0 ? (
          <p className="mt-3 text-xs text-walco-graphite-600">
            Nenhuma alteração administrativa registrada ainda.
          </p>
        ) : (
          <ul className="mt-3 divide-y divide-slate-100 text-xs">
            {auditLogs.map((log) => (
              <li
                key={log.id}
                className="flex flex-col justify-between gap-1 py-2.5 sm:flex-row sm:items-center"
              >
                <div className="text-walco-graphite-900">
                  <strong className="text-walco-navy-900">
                    {AUDIT_ACTION_LABELS[log.action] ?? log.action}
                  </strong>{' '}
                  — alvo:{' '}
                  <span className="font-medium">
                    {(log.target_user_id && userNameById[log.target_user_id]) || 'Usuário'}
                  </span>{' '}
                  <span className="text-slate-500">
                    (por {(log.actor_id && userNameById[log.actor_id]) || 'Sistema'})
                  </span>
                </div>
                <span className="shrink-0 text-[11px] text-slate-500">
                  {formatDateTime(log.created_at)}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Modal: Create User */}
      {createOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="create-user-title"
        >
          <div
            className="fixed inset-0 bg-walco-navy-950/75 backdrop-blur-sm"
            onClick={() => setCreateOpen(false)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="create-user-title" className="text-xl font-bold text-walco-navy-900">
                    Cadastrar Novo Usuário
                  </h3>
                  <p className="mt-0.5 text-xs text-walco-graphite-600">
                    Acesso controlado: apenas contas criadas aqui podem entrar no portal.
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setCreateOpen(false)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-walco-navy-900"
                  aria-label="Fechar janela"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleCreateUser} className="mt-5 space-y-4">
                {createError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{createError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cu-name"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Nome completo *
                    </label>
                    <input
                      id="cu-name"
                      type="text"
                      required
                      value={newName}
                      onChange={(e) => setNewName(e.target.value)}
                      placeholder="Nome do usuário"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cu-phone"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Telefone / WhatsApp
                    </label>
                    <input
                      id="cu-phone"
                      type="tel"
                      value={newPhone}
                      onChange={(e) => setNewPhone(e.target.value)}
                      placeholder="(62) 9XXXX-XXXX"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="cu-email"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      E-mail de acesso *
                    </label>
                    <input
                      id="cu-email"
                      type="email"
                      required
                      value={newEmail}
                      onChange={(e) => setNewEmail(e.target.value)}
                      placeholder="usuario@empresa.com.br"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>

                  <div>
                    <label
                      htmlFor="cu-role"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Papel / Perfil *
                    </label>
                    <select
                      id="cu-role"
                      value={newRole}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        setNewRole(nextRole);
                        if (nextRole === 'cliente') {
                          setNewGrants((prev) => ({
                            ...prev,
                            propostas: {
                              canView: prev.propostas?.canView ?? false,
                              canEdit: false,
                            },
                            catalogo: { canView: false, canEdit: false },
                          }));
                        }
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    >
                      {USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                <div>
                  <span className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase">
                    Forma de credencial inicial
                  </span>
                  <div className="mt-1.5 grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <button
                      type="button"
                      onClick={() => setCredentialMode('password')}
                      className={`rounded-xl border px-3 py-2.5 text-left text-xs ${
                        credentialMode === 'password'
                          ? 'border-walco-navy-900 bg-walco-navy-900 text-white'
                          : 'border-slate-200 bg-walco-surface text-walco-graphite-900'
                      }`}
                    >
                      <div className="font-bold">Senha temporária</div>
                      <div className="mt-0.5 opacity-80">Troca obrigatória no 1º login</div>
                    </button>
                    <button
                      type="button"
                      onClick={() => setCredentialMode('invite')}
                      className={`rounded-xl border px-3 py-2.5 text-left text-xs ${
                        credentialMode === 'invite'
                          ? 'border-walco-navy-900 bg-walco-navy-900 text-white'
                          : 'border-slate-200 bg-walco-surface text-walco-graphite-900'
                      }`}
                    >
                      <div className="font-bold">Convite por e-mail</div>
                      <div className="mt-0.5 opacity-80">Usuário define a senha pelo link</div>
                    </button>
                  </div>
                </div>

                {credentialMode === 'password' && (
                  <div>
                    <label
                      htmlFor="cu-temp-pass"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Senha temporária *
                    </label>
                    <input
                      id="cu-temp-pass"
                      type="text"
                      required
                      minLength={8}
                      value={tempPassword}
                      onChange={(e) => setTempPassword(e.target.value)}
                      placeholder="Mínimo 8 caracteres"
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                )}

                {newRole !== 'admin' && manageableModules.length > 0 && (
                  <div className="rounded-xl border border-slate-200 bg-walco-surface p-4">
                    <div className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                      Permissões por Módulo
                    </div>
                    <div className="mt-3 space-y-2">
                      {manageableModules
                        .filter((m) => !(newRole === 'cliente' && m.slug === 'catalogo'))
                        .map((m) => {
                        const grant = newGrants[m.slug] ?? { canView: false, canEdit: false };
                        const lockReadOnly = newRole === 'cliente' && m.slug === 'propostas';
                        return (
                          <div
                            key={m.slug}
                            className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs"
                          >
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-semibold text-walco-navy-900">{m.name}</span>
                              {lockReadOnly && (
                                <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                                  Somente Visualização
                                </span>
                              )}
                            </div>
                            <div className="flex items-center gap-4">
                              <label className="inline-flex items-center gap-1.5">
                                <input
                                  type="checkbox"
                                  checked={grant.canView}
                                  onChange={(e) =>
                                    setNewGrants((prev) => ({
                                      ...prev,
                                      [m.slug]: {
                                        canView: e.target.checked,
                                        canEdit:
                                          e.target.checked && !lockReadOnly ? grant.canEdit : false,
                                      },
                                    }))
                                  }
                                />
                                <span>Visualizar</span>
                              </label>
                              <label
                                className={`inline-flex items-center gap-1.5 ${
                                  lockReadOnly ? 'cursor-not-allowed opacity-45' : ''
                                }`}
                              >
                                <input
                                  type="checkbox"
                                  disabled={!grant.canView || lockReadOnly}
                                  checked={grant.canView && grant.canEdit && !lockReadOnly}
                                  onChange={(e) =>
                                    setNewGrants((prev) => ({
                                      ...prev,
                                      [m.slug]: {
                                        canView: true,
                                        canEdit: lockReadOnly ? false : e.target.checked,
                                      },
                                    }))
                                  }
                                />
                                <span>Editar</span>
                              </label>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}

                <div className="flex justify-end gap-2.5 pt-2">
                  <button
                    type="button"
                    onClick={() => setCreateOpen(false)}
                    className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                  >
                    Cancelar
                  </button>
                  <button
                    type="submit"
                    disabled={createSaving}
                    className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-70"
                  >
                    {createSaving && <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />}
                    <span>Cadastrar Usuário</span>
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}

      {/* Modal: Edit User & Permissions */}
      {editingUser && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-user-title"
        >
          <div
            className="fixed inset-0 bg-walco-navy-950/75 backdrop-blur-sm"
            onClick={() => setEditingUser(null)}
            aria-hidden="true"
          />
          <div className="relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
            <div className="h-1.5 w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />
            <div className="p-6">
              <div className="flex items-start justify-between gap-4">
                <div>
                  <h3 id="edit-user-title" className="text-xl font-bold text-walco-navy-900">
                    Gerenciar Usuário
                  </h3>
                  <p className="mt-0.5 text-xs text-walco-graphite-600">{editingUser.email}</p>
                </div>
                <button
                  type="button"
                  onClick={() => setEditingUser(null)}
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-walco-navy-900"
                  aria-label="Fechar janela"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              <form onSubmit={handleUpdateUser} className="mt-5 space-y-4">
                {editError && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
                  >
                    <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                    <span>{editError}</span>
                  </div>
                )}

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="eu-name"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Nome completo *
                    </label>
                    <input
                      id="eu-name"
                      type="text"
                      required
                      value={editName}
                      onChange={(e) => setEditName(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label
                      htmlFor="eu-phone"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Telefone / WhatsApp
                    </label>
                    <input
                      id="eu-phone"
                      type="tel"
                      value={editPhone}
                      onChange={(e) => setEditPhone(e.target.value)}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label
                      htmlFor="eu-role"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Papel *
                    </label>
                    <select
                      id="eu-role"
                      value={editRole}
                      onChange={(e) => {
                        const nextRole = e.target.value as UserRole;
                        setEditRole(nextRole);
                        if (nextRole === 'cliente') {
                          setEditGrants((prev) => ({
                            ...prev,
                            propostas: {
                              canView: prev.propostas?.canView ?? false,
                              canEdit: false,
                            },
                            catalogo: { canView: false, canEdit: false },
                          }));
                        }
                      }}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm focus:border-walco-navy-600 focus:outline-none"
                    >
                      {USER_ROLES.map((r) => (
                        <option key={r} value={r}>
                          {ROLE_LABELS[r]}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <span className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase">
                      Status da Conta
                    </span>
                    <button
                      type="button"
                      onClick={() => setEditActive((prev) => !prev)}
                      className={`mt-1.5 flex w-full items-center justify-between rounded-lg border px-3.5 py-2 text-sm font-semibold ${
                        editActive
                          ? 'border-walco-green-500/40 bg-walco-green-500/10 text-walco-green-700'
                          : 'border-rose-300 bg-rose-50 text-rose-700'
                      }`}
                    >
                      <span>{editActive ? 'Conta Ativa' : 'Conta Bloqueada'}</span>
                      <span className="text-[11px] underline">Alternar</span>
                    </button>
                  </div>
                </div>

                {editRole !== 'admin' ? (
                  <div className="rounded-xl border border-slate-200 bg-walco-surface p-4">
                    <div className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                      Matriz de Módulos Liberados
                    </div>
                    {manageableModules.length === 0 ? (
                      <p className="mt-2 text-xs text-walco-graphite-600">
                        Os novos módulos das aplicações futuras aparecerão aqui automaticamente para
                        liberação granular por usuário.
                      </p>
                    ) : (
                      <div className="mt-3 space-y-2">
                        {manageableModules
                          .filter((m) => !(editRole === 'cliente' && m.slug === 'catalogo'))
                          .map((m) => {
                          const grant = editGrants[m.slug] ?? { canView: false, canEdit: false };
                          const lockReadOnly = editRole === 'cliente' && m.slug === 'propostas';
                          return (
                            <div
                              key={m.slug}
                              className="flex items-center justify-between gap-2 rounded-lg bg-white px-3 py-2 text-xs"
                            >
                              <div className="flex flex-wrap items-center gap-2">
                                <span className="font-semibold text-walco-navy-900">{m.name}</span>
                                {lockReadOnly && (
                                  <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                                    Somente Visualização
                                  </span>
                                )}
                              </div>
                              <div className="flex items-center gap-4">
                                <label className="inline-flex items-center gap-1.5">
                                  <input
                                    type="checkbox"
                                    checked={grant.canView}
                                    onChange={(e) =>
                                      setEditGrants((prev) => ({
                                        ...prev,
                                        [m.slug]: {
                                          canView: e.target.checked,
                                          canEdit:
                                            e.target.checked && !lockReadOnly
                                              ? grant.canEdit
                                              : false,
                                        },
                                      }))
                                    }
                                  />
                                  <span>Visualizar</span>
                                </label>
                                <label
                                  className={`inline-flex items-center gap-1.5 ${
                                    lockReadOnly ? 'cursor-not-allowed opacity-45' : ''
                                  }`}
                                >
                                  <input
                                    type="checkbox"
                                    disabled={!grant.canView || lockReadOnly}
                                    checked={grant.canView && grant.canEdit && !lockReadOnly}
                                    onChange={(e) =>
                                      setEditGrants((prev) => ({
                                        ...prev,
                                        [m.slug]: {
                                          canView: true,
                                          canEdit: lockReadOnly ? false : e.target.checked,
                                        },
                                      }))
                                    }
                                  />
                                  <span>Editar</span>
                                </label>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="rounded-xl border border-walco-navy-600/20 bg-walco-surface p-3.5 text-xs text-walco-navy-900">
                    Contas com perfil <strong>Administrador</strong> têm acesso completo automático a
                    todos os módulos e à gestão de usuários.
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => void handleSendPasswordReset(editingUser)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                  >
                    <KeyRound className="h-3.5 w-3.5 text-walco-green-600" />
                    <Mail className="h-3.5 w-3.5 text-walco-navy-600" />
                    <span>Enviar Reset de Senha</span>
                  </button>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setEditingUser(null)}
                      className="rounded-lg border border-slate-300 px-4 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                    >
                      Cancelar
                    </button>
                    <button
                      type="submit"
                      disabled={editSaving}
                      className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-70"
                    >
                      {editSaving && <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />}
                      <span>Salvar Alterações</span>
                    </button>
                  </div>
                </div>
              </form>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
