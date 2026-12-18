import {
  ArrowRight,
  Blocks,
  FileText,
  LayoutDashboard,
  ShieldCheck,
  Sun,
  UserCheck,
  Users,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { PORTAL_MODULES } from '../modules/registry';
import { ROLE_DESCRIPTIONS, ROLE_LABELS } from '../types/auth';

export function DashboardPage() {
  const { profile, canAccessModule, permissions } = useAuth();

  if (!profile) return null;

  const isAdmin = profile.role === 'admin';
  const accessibleModules = PORTAL_MODULES.filter(
    (mod) => mod.slug !== 'painel' && canAccessModule(mod.slug, 'view')
  );
  const customModulesCount = PORTAL_MODULES.filter(
    (mod) => mod.slug !== 'painel' && mod.slug !== 'usuarios' && mod.slug !== 'empresas'
  ).length;

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm sm:p-7">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full bg-walco-green-500/12 px-3 py-1 text-[11px] font-bold tracking-wider text-walco-green-700 uppercase">
              <UserCheck className="h-3.5 w-3.5" />
              <span>Sessão Ativa</span>
            </span>
            <h2 className="mt-3 text-2xl font-bold text-walco-navy-900">
              Olá, {profile.full_name}
            </h2>
            <p className="mt-1 text-sm text-walco-graphite-600">
              Perfil <strong className="text-walco-navy-900">{ROLE_LABELS[profile.role]}</strong>:{' '}
              {ROLE_DESCRIPTIONS[profile.role]}
            </p>
          </div>

          <div className="flex shrink-0 flex-wrap gap-2.5">
            {canAccessModule('usuarios', 'view') && (
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#/usuarios';
                }}
                className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-walco-navy-800 sm:text-sm"
              >
                <Users className="h-4 w-4 text-walco-green-400" />
                <span>Gerenciar Usuários</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                window.location.hash = '#/perfil';
              }}
              className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-xs font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface sm:text-sm"
            >
              <span>Meu Perfil</span>
            </button>
          </div>
        </div>
      </section>

      {/* Accessible Modules Grid */}
      <section aria-labelledby="modules-heading">
        <div className="mb-3 flex items-center justify-between">
          <h3
            id="modules-heading"
            className="text-xs font-bold tracking-[0.18em] text-walco-navy-900 uppercase"
          >
            Módulos Disponíveis para sua Conta
          </h3>
          <span className="text-xs text-walco-graphite-600">
            {accessibleModules.length} módulo(s) liberado(s)
          </span>
        </div>

        {accessibleModules.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-walco-graphite-600">
            Nenhum módulo foi liberado para sua conta ainda. Entre em contato com o administrador
            da Walco para solicitar acesso.
          </div>
        ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
          {accessibleModules.map((mod) => {
            const explicit = permissions[mod.slug];
            const accessMode =
              profile.role === 'admin'
                ? 'Acesso total'
                : profile.role === 'cliente' && mod.slug === 'propostas'
                  ? 'Somente visualização'
                  : explicit?.canEdit
                    ? 'Visualizar e editar'
                    : 'Somente visualização';

            return (
              <button
                key={mod.slug}
                type="button"
                onClick={() => {
                  window.location.hash = mod.routeHash;
                }}
                className="group flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 text-left shadow-sm transition-all hover:-translate-y-0.5 hover:border-walco-navy-600/40 hover:shadow-md"
              >
                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-walco-navy-900 text-walco-green-400">
                      {mod.slug === 'usuarios' ? (
                        <Users className="h-5 w-5" />
                      ) : mod.slug === 'calculadora-solar' ? (
                        <Sun className="h-5 w-5" />
                      ) : mod.slug === 'propostas' ? (
                        <FileText className="h-5 w-5" />
                      ) : (
                        <LayoutDashboard className="h-5 w-5" />
                      )}
                    </div>
                    <span className="rounded-full bg-walco-surface px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900">
                      {accessMode}
                    </span>
                  </div>
                  <h4 className="mt-4 text-base font-bold text-walco-navy-900">{mod.title}</h4>
                  <p className="mt-1.5 text-sm leading-relaxed text-walco-graphite-600">
                    {mod.description}
                  </p>
                </div>

                <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-walco-navy-800 uppercase group-hover:text-walco-green-600">
                  <span>Abrir módulo</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5" />
                </div>
              </button>
            );
          })}

          {/* Ready slot for next application (admin only) */}
          {isAdmin && (
            <div className="flex flex-col justify-between rounded-2xl border border-dashed border-slate-300 bg-white/60 p-6">
              <div>
                <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-walco-green-500/15 text-walco-green-700">
                  <Blocks className="h-5 w-5" />
                </div>
                <h4 className="mt-4 text-base font-bold text-walco-navy-900">
                  Aplicação Modular ({customModulesCount}{' '}
                  {customModulesCount === 1 ? 'ativa' : 'ativas'})
                </h4>
                <p className="mt-1.5 text-sm leading-relaxed text-walco-graphite-600">
                  Estrutura de autenticação e permissões preparada para acoplar a próxima aplicação da
                  Walco com controle por usuário.
                </p>
              </div>
              <div className="mt-5 inline-flex items-center gap-1.5 text-xs font-semibold text-walco-graphite-600">
                <ShieldCheck className="h-4 w-4 text-walco-green-600" />
                <span>RBAC & RLS ativos</span>
              </div>
            </div>
          )}
        </div>
        )}
      </section>
    </div>
  );
}
