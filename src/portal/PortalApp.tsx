import { lazy, Suspense, useEffect, useState } from 'react';
import { ArrowLeft, Clock, ExternalLink, Loader2, ShieldAlert } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';
import { AuthProvider, useAuth } from './context/AuthContext';
import { useIdleAutoLogout } from './hooks/useIdleAutoLogout';
import { PortalLayout } from './components/PortalLayout';
import { PORTAL_MODULES } from './modules/registry';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';

const SolarCalculatorModule = lazy(() =>
  import('./modules/solar-calculator/SolarCalculatorModule').then((m) => ({
    default: m.SolarCalculatorModule,
  }))
);
const IssuerCompaniesAdminPage = lazy(() =>
  import('./pages/IssuerCompaniesAdminPage').then((m) => ({
    default: m.IssuerCompaniesAdminPage,
  }))
);
const UsersAdminPage = lazy(() =>
  import('./pages/UsersAdminPage').then((m) => ({
    default: m.UsersAdminPage,
  }))
);

function ModuleLoadingFallback() {
  return (
    <div
      role="status"
      aria-live="polite"
      className="flex min-h-[320px] flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white p-10 text-walco-graphite-600 shadow-sm"
    >
      <Loader2 className="h-7 w-7 animate-spin text-walco-navy-900" />
      <p className="mt-3 text-xs font-semibold tracking-wider text-walco-navy-900 uppercase">
        Carregando módulo...
      </p>
    </div>
  );
}

function normalizeHash(rawHash: string): string {
  const clean = rawHash.split('?')[0].trim();
  if (!clean || clean === '#' || clean === '#/') {
    return '#/painel';
  }
  return clean;
}

function LocalCalculatorPreviewShell() {
  return (
    <div className="min-h-screen bg-walco-surface text-walco-graphite-900">
      <div className="h-1 w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />

      <header className="sticky top-0 z-30 border-b border-slate-200 bg-walco-navy-950 text-white shadow-sm">
        <div className="mx-auto flex max-w-7xl items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
          <div className="flex items-center gap-4">
            <img
              src="/brand/walco-logo-dark.png"
              alt={COMPANY_CONFIG.commercialIdentity}
              className="h-9 w-auto object-contain"
            />
            <span className="hidden rounded-full border border-amber-400/35 bg-amber-500/15 px-3 py-1 text-[11px] font-bold tracking-wider text-amber-300 uppercase sm:inline-flex">
              Pré-visualização Local • Modo Teste
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <a
              href="#/login"
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/20 px-3 py-2 text-xs font-semibold text-white transition-colors hover:bg-white/10"
            >
              <ArrowLeft className="h-3.5 w-3.5 text-walco-green-400" />
              <span>Voltar ao Login</span>
            </a>
            <a
              href="/"
              className="inline-flex items-center gap-1.5 rounded-lg bg-walco-green-500 px-3 py-2 text-xs font-bold text-walco-navy-950 transition-colors hover:bg-walco-green-400"
            >
              <span>Site</span>
              <ExternalLink className="h-3.5 w-3.5" />
            </a>
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 lg:px-8 lg:py-8">
        <Suspense fallback={<ModuleLoadingFallback />}>
          <SolarCalculatorModule previewMode />
        </Suspense>
      </main>
    </div>
  );
}

function PortalRouter() {
  const {
    configured,
    loading,
    session,
    profile,
    needsPasswordReset,
    canAccessModule,
    signOut,
  } = useAuth();
  const [hash, setHash] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizeHash(window.location.hash) : '#/painel'
  );

  const isAuthenticated = Boolean(session && profile);
  const { showWarning, remainingSeconds, keepAlive } = useIdleAutoLogout({
    enabled: isAuthenticated,
    onTimeout: () => {
      void signOut({ reason: 'idle' });
    },
  });

  const idleWarningBanner =
    isAuthenticated && showWarning ? (
      <div
        role="alert"
        className="fixed right-4 bottom-4 z-50 flex max-w-sm items-center gap-3 rounded-2xl border border-amber-400/60 bg-walco-navy-950 px-4 py-3 text-xs text-white shadow-2xl"
      >
        <Clock className="h-5 w-5 shrink-0 text-amber-400" />
        <div className="min-w-0 flex-1">
          <div className="font-bold text-white">Sessão inativa</div>
          <div className="text-[11px] text-slate-300">
            Desconexão automática em{' '}
            <strong className="text-amber-300">{remainingSeconds}s</strong>.
          </div>
        </div>
        <button
          type="button"
          onClick={keepAlive}
          className="shrink-0 rounded-lg bg-walco-green-500 px-3 py-1.5 text-[11px] font-bold text-walco-navy-950 hover:bg-walco-green-400"
        >
          Continuar
        </button>
      </div>
    ) : null;

  useEffect(() => {
    const onHashChange = () => {
      setHash(normalizeHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

  useEffect(() => {
    if (!loading && session && profile && !needsPasswordReset && hash === '#/login') {
      window.location.hash = '#/painel';
    }
  }, [loading, session, profile, needsPasswordReset, hash]);

  if (loading) {
    return (
      <div className="walco-grid-bg flex min-h-screen flex-col items-center justify-center bg-walco-navy-950 text-white">
        <Loader2 className="h-8 w-8 animate-spin text-walco-green-400" />
        <p className="mt-3 text-xs font-semibold tracking-widest text-slate-300 uppercase">
          Verificando acesso...
        </p>
      </div>
    );
  }

  // Modo de pré-visualização local disponível somente enquanto o Supabase não estiver conectado
  if (!configured && hash.startsWith('#/preview/calculadora-solar')) {
    return <LocalCalculatorPreviewShell />;
  }

  if (!session || !profile) {
    return <LoginPage />;
  }

  if (needsPasswordReset || hash.startsWith('#/redefinir-senha')) {
    return (
      <>
        <ResetPasswordPage />
        {idleWarningBanner}
      </>
    );
  }

  if (hash === '#/login') {
    return null;
  }

  if (hash.startsWith('#/usuarios')) {
    if (profile.role !== 'admin') {
      return (
        <>
          <PortalLayout
            currentHash={hash}
            pageTitle="Módulo Indisponível"
            pageSubtitle="Verifique com o administrador da Walco as permissões da sua conta."
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
              <h2 className="mt-3 text-lg font-bold text-walco-navy-900">
                Você não possui acesso a este módulo
              </h2>
              <p className="mt-1 text-sm text-walco-graphite-600">
                Retorne ao painel principal para visualizar os recursos liberados para seu perfil.
              </p>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#/painel';
                }}
                className="mt-5 rounded-lg bg-walco-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-walco-navy-800"
              >
                Ir para Visão Geral
              </button>
            </div>
          </PortalLayout>
          {idleWarningBanner}
        </>
      );
    }

    return (
      <>
        <PortalLayout
          currentHash={hash}
          pageTitle="Usuários & Permissões"
          pageSubtitle="Gestão controlada de contas, papéis e acessos aos módulos."
        >
          <Suspense fallback={<ModuleLoadingFallback />}>
            <UsersAdminPage />
          </Suspense>
        </PortalLayout>
        {idleWarningBanner}
      </>
    );
  }

  if (hash.startsWith('#/empresas')) {
    if (profile.role !== 'admin') {
      return (
        <>
          <PortalLayout
            currentHash={hash}
            pageTitle="Módulo Indisponível"
            pageSubtitle="Verifique com o administrador da Walco as permissões da sua conta."
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
              <h2 className="mt-3 text-lg font-bold text-walco-navy-900">
                Você não possui acesso a este módulo
              </h2>
              <p className="mt-1 text-sm text-walco-graphite-600">
                Retorne ao painel principal para visualizar os recursos liberados para seu perfil.
              </p>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#/painel';
                }}
                className="mt-5 rounded-lg bg-walco-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-walco-navy-800"
              >
                Ir para Visão Geral
              </button>
            </div>
          </PortalLayout>
          {idleWarningBanner}
        </>
      );
    }

    return (
      <>
        <PortalLayout
          currentHash={hash}
          pageTitle="Empresas Emissoras"
          pageSubtitle="Identidade visual e dados das empresas que emitem propostas e relatórios."
        >
          <Suspense fallback={<ModuleLoadingFallback />}>
            <IssuerCompaniesAdminPage />
          </Suspense>
        </PortalLayout>
        {idleWarningBanner}
      </>
    );
  }

  if (hash.startsWith('#/perfil')) {
    return (
      <>
        <PortalLayout
          currentHash={hash}
          pageTitle="Meu Perfil & Segurança"
          pageSubtitle="Atualize seus dados pessoais, senha e confira módulos liberados."
        >
          <ProfilePage />
        </PortalLayout>
        {idleWarningBanner}
      </>
    );
  }

  if (hash.startsWith('#/modulo/')) {
    const slug = hash.replace('#/modulo/', '').split('/')[0];
    const modDef = PORTAL_MODULES.find((m) => m.slug === slug);
    const ModuleComponent = modDef?.component;
    const hasContent = Boolean(ModuleComponent || modDef?.render);

    if (!modDef || !canAccessModule(modDef.slug, 'view') || !hasContent) {
      return (
        <>
          <PortalLayout
            currentHash={hash}
            pageTitle="Módulo Indisponível"
            pageSubtitle="Verifique com o administrador da Walco as permissões da sua conta."
          >
            <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
              <ShieldAlert className="mx-auto h-10 w-10 text-amber-500" />
              <h2 className="mt-3 text-lg font-bold text-walco-navy-900">
                Você não possui acesso a este módulo
              </h2>
              <p className="mt-1 text-sm text-walco-graphite-600">
                Retorne ao painel principal para visualizar os recursos liberados para seu perfil.
              </p>
              <button
                type="button"
                onClick={() => {
                  window.location.hash = '#/painel';
                }}
                className="mt-5 rounded-lg bg-walco-navy-900 px-5 py-2.5 text-xs font-bold text-white hover:bg-walco-navy-800"
              >
                Ir para Visão Geral
              </button>
            </div>
          </PortalLayout>
          {idleWarningBanner}
        </>
      );
    }

    return (
      <>
        <PortalLayout
          currentHash={hash}
          pageTitle={modDef.title}
          pageSubtitle={modDef.description}
          fullWidth={modDef.slug === 'propostas' || modDef.slug === 'catalogo'}
        >
          <Suspense fallback={<ModuleLoadingFallback />}>
            {ModuleComponent ? <ModuleComponent /> : modDef.render?.()}
          </Suspense>
        </PortalLayout>
        {idleWarningBanner}
      </>
    );
  }

  return (
    <>
      <PortalLayout
        currentHash="#/painel"
        pageTitle="Visão Geral do Portal"
        pageSubtitle="Walco Serviços de Energia Elétrica — Ambiente Interno"
      >
        <DashboardPage />
      </PortalLayout>
      {idleWarningBanner}
    </>
  );
}

export function PortalApp() {
  return (
    <AuthProvider>
      <PortalRouter />
    </AuthProvider>
  );
}

export default PortalApp;
