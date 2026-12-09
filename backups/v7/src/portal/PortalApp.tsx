import { useEffect, useState } from 'react';
import { Loader2, ShieldAlert } from 'lucide-react';
import { AuthProvider, useAuth } from './context/AuthContext';
import { PortalLayout } from './components/PortalLayout';
import { PORTAL_MODULES } from './modules/registry';
import { DashboardPage } from './pages/DashboardPage';
import { LoginPage } from './pages/LoginPage';
import { ProfilePage } from './pages/ProfilePage';
import { ResetPasswordPage } from './pages/ResetPasswordPage';
import { UsersAdminPage } from './pages/UsersAdminPage';

function normalizeHash(rawHash: string): string {
  const clean = rawHash.split('?')[0].trim();
  if (!clean || clean === '#' || clean === '#/') {
    return '#/painel';
  }
  return clean;
}

function PortalRouter() {
  const { loading, session, profile, needsPasswordReset, canAccessModule } = useAuth();
  const [hash, setHash] = useState<string>(() =>
    typeof window !== 'undefined' ? normalizeHash(window.location.hash) : '#/painel'
  );

  useEffect(() => {
    const onHashChange = () => {
      setHash(normalizeHash(window.location.hash));
    };
    window.addEventListener('hashchange', onHashChange);
    return () => window.removeEventListener('hashchange', onHashChange);
  }, []);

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

  if (!session || !profile) {
    return <LoginPage />;
  }

  if (needsPasswordReset || hash.startsWith('#/redefinir-senha')) {
    return <ResetPasswordPage />;
  }

  if (hash === '#/login') {
    window.location.hash = '#/painel';
    return null;
  }

  if (hash.startsWith('#/usuarios')) {
    return (
      <PortalLayout
        currentHash={hash}
        pageTitle="Usuários & Permissões"
        pageSubtitle="Gestão controlada de contas, papéis e acessos aos módulos."
      >
        <UsersAdminPage />
      </PortalLayout>
    );
  }

  if (hash.startsWith('#/perfil')) {
    return (
      <PortalLayout
        currentHash={hash}
        pageTitle="Meu Perfil & Segurança"
        pageSubtitle="Atualize seus dados pessoais, senha e confira módulos liberados."
      >
        <ProfilePage />
      </PortalLayout>
    );
  }

  if (hash.startsWith('#/modulo/')) {
    const slug = hash.replace('#/modulo/', '').split('/')[0];
    const modDef = PORTAL_MODULES.find((m) => m.slug === slug);

    if (!modDef || !canAccessModule(modDef.slug, 'view') || !modDef.render) {
      return (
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
      );
    }

    return (
      <PortalLayout
        currentHash={hash}
        pageTitle={modDef.title}
        pageSubtitle={modDef.description}
      >
        {modDef.render()}
      </PortalLayout>
    );
  }

  return (
    <PortalLayout
      currentHash="#/painel"
      pageTitle="Visão Geral do Portal"
      pageSubtitle="Walco Serviços de Energia Elétrica — Ambiente Interno"
    >
      <DashboardPage />
    </PortalLayout>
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
