import { useEffect, useState, type ReactNode } from 'react';
import {
  Building2,
  ExternalLink,
  FileText,
  LayoutDashboard,
  LogOut,
  Menu,
  PanelLeftClose,
  PanelLeftOpen,
  ShieldCheck,
  Sun,
  UserCircle2,
  Users,
  Wrench,
  X,
  Zap,
} from 'lucide-react';
import { COMPANY_CONFIG } from '../../config/company';
import { useAuth } from '../context/AuthContext';
import { PORTAL_MODULES } from '../modules/registry';
import { ROLE_BADGE_CLASSES, ROLE_LABELS, type PortalModuleDefinition } from '../types/auth';
import { CatalogSyncLoginBanner } from './CatalogSyncLoginBanner';

const MODULE_ICONS: Record<PortalModuleDefinition['icon'], typeof LayoutDashboard> = {
  'layout-dashboard': LayoutDashboard,
  users: Users,
  building: Building2,
  wrench: Wrench,
  'file-text': FileText,
  zap: Zap,
  sun: Sun,
};

interface PortalLayoutProps {
  currentHash: string;
  pageTitle: string;
  pageSubtitle?: string;
  fullWidth?: boolean;
  children: ReactNode;
}

export function PortalLayout({
  currentHash,
  pageTitle,
  pageSubtitle,
  fullWidth = false,
  children,
}: PortalLayoutProps) {
  const { profile, canAccessModule, signOut } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [desktopSidebarCollapsed, setDesktopSidebarCollapsed] = useState(false);

  useEffect(() => {
    if (!sidebarOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setSidebarOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [sidebarOpen]);

  const visibleModules = PORTAL_MODULES.filter((mod) => canAccessModule(mod.slug, 'view'));

  const handleNavigate = (hash: string) => {
    window.location.hash = hash;
    setSidebarOpen(false);
  };

  const sidebarContent = (
    <div className="flex h-full flex-col bg-walco-navy-950 text-white">
      <div className="h-[3px] w-full bg-gradient-to-r from-walco-navy-800 via-walco-navy-600 to-walco-green-500" />

      {/* Brand */}
      <div className="flex items-center justify-between border-b border-white/10 px-5 py-5">
        <button
          type="button"
          onClick={() => handleNavigate('#/painel')}
          className="rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-walco-green-500"
        >
          <img
            src="/brand/walco-logo-dark.png"
            alt={COMPANY_CONFIG.commercialIdentity}
            className="h-9 w-auto object-contain"
          />
          <span className="mt-2 block text-[10px] font-bold tracking-[0.18em] text-walco-green-400 uppercase">
            Portal Interno
          </span>
        </button>

        <button
          type="button"
          onClick={() => setSidebarOpen(false)}
          className="rounded-lg border border-white/15 p-1.5 text-slate-300 hover:text-white lg:hidden"
          aria-label="Fechar menu"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      {/* Navigation */}
      <nav className="flex-1 space-y-1.5 overflow-y-auto px-3 py-5" aria-label="Menu do portal">
        <p className="px-3 pb-1 text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
          Módulos Liberados
        </p>

        {visibleModules.map((mod) => {
          const Icon = MODULE_ICONS[mod.icon];
          const isActive = currentHash.startsWith(mod.routeHash);
          return (
            <button
              key={mod.slug}
              type="button"
              onClick={() => handleNavigate(mod.routeHash)}
              className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
                isActive
                  ? 'bg-walco-navy-800 font-semibold text-white ring-1 ring-walco-green-400/40'
                  : 'text-slate-300 hover:bg-white/5 hover:text-white'
              }`}
            >
              <Icon
                className={`h-4 w-4 shrink-0 ${
                  isActive ? 'text-walco-green-400' : 'text-slate-400'
                }`}
              />
              <span>{mod.title}</span>
            </button>
          );
        })}

        <div className="pt-4">
          <p className="px-3 pb-1 text-[10px] font-bold tracking-[0.18em] text-slate-400 uppercase">
            Conta
          </p>
          <button
            type="button"
            onClick={() => handleNavigate('#/perfil')}
            className={`flex w-full items-center gap-3 rounded-xl px-3.5 py-2.5 text-left text-sm font-medium transition-colors ${
              currentHash.startsWith('#/perfil')
                ? 'bg-walco-navy-800 font-semibold text-white ring-1 ring-walco-green-400/40'
                : 'text-slate-300 hover:bg-white/5 hover:text-white'
            }`}
          >
            <UserCircle2
              className={`h-4 w-4 shrink-0 ${
                currentHash.startsWith('#/perfil') ? 'text-walco-green-400' : 'text-slate-400'
              }`}
            />
            <span>Meu Perfil & Senha</span>
          </button>
        </div>
      </nav>

      {/* Bottom status & actions */}
      <div className="border-t border-white/10 p-4 space-y-2.5">
        {profile && (
          <div className="rounded-xl border border-white/10 bg-white/[0.04] p-3">
            <div className="truncate text-xs font-bold text-white">{profile.full_name}</div>
            <div className="truncate text-[11px] text-slate-400">{profile.email}</div>
            <div className="mt-2 inline-flex items-center gap-1.5 rounded-full bg-walco-green-500/15 px-2.5 py-0.5 text-[10px] font-bold tracking-wider text-walco-green-400 uppercase">
              <ShieldCheck className="h-3 w-3" />
              <span>{ROLE_LABELS[profile.role]}</span>
            </div>
          </div>
        )}

        <div className="grid grid-cols-2 gap-2">
          <a
            href="/"
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/15 px-3 py-2 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10 hover:text-white"
          >
            <ExternalLink className="h-3.5 w-3.5 text-walco-green-400" />
            <span>Site</span>
          </a>

          <button
            type="button"
            onClick={() => void signOut()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-rose-400/30 bg-rose-500/10 px-3 py-2 text-xs font-semibold text-rose-200 transition-colors hover:bg-rose-500/20 hover:text-white"
          >
            <LogOut className="h-3.5 w-3.5" />
            <span>Sair</span>
          </button>
        </div>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-screen bg-walco-surface text-walco-graphite-900">
      {/* Desktop Sidebar — fixa durante rolagem e retrátil */}
      <aside
        className={
          desktopSidebarCollapsed
            ? 'hidden'
            : 'hidden w-64 shrink-0 lg:sticky lg:top-0 lg:block lg:h-screen lg:self-start'
        }
      >
        {sidebarContent}
      </aside>

      {/* Mobile Drawer */}
      {sidebarOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Menu de navegação"
          className="fixed inset-0 z-50 flex lg:hidden"
        >
          <div
            className="fixed inset-0 bg-walco-navy-950/75 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 h-full w-72 max-w-[85vw] shadow-2xl">{sidebarContent}</aside>
        </div>
      )}

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-md">
          <div className="flex items-center justify-between gap-4 px-4 py-3.5 sm:px-6 lg:px-8">
            <div className="flex min-w-0 items-center gap-3">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-walco-navy-900 hover:bg-slate-100 lg:hidden"
                aria-label="Abrir menu do portal"
              >
                <Menu className="h-5 w-5" />
              </button>

              <button
                type="button"
                onClick={() => setDesktopSidebarCollapsed((prev) => !prev)}
                className="hidden items-center justify-center rounded-lg border border-slate-200 p-2 text-walco-navy-900 hover:bg-slate-100 lg:inline-flex"
                title={desktopSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'}
                aria-label={
                  desktopSidebarCollapsed ? 'Expandir menu lateral' : 'Recolher menu lateral'
                }
              >
                {desktopSidebarCollapsed ? (
                  <PanelLeftOpen className="h-4 w-4" />
                ) : (
                  <PanelLeftClose className="h-4 w-4" />
                )}
              </button>

              <div className="min-w-0">
                <h1 className="truncate text-lg font-bold text-walco-navy-900 sm:text-xl">
                  {pageTitle}
                </h1>
                {pageSubtitle && (
                  <p className="truncate text-xs text-walco-graphite-600 sm:text-sm">
                    {pageSubtitle}
                  </p>
                )}
              </div>
            </div>

            {profile && (
              <div className="hidden items-center gap-3 sm:flex">
                <span
                  className={`rounded-full px-3 py-1 text-xs font-bold ${
                    ROLE_BADGE_CLASSES[profile.role]
                  }`}
                >
                  {ROLE_LABELS[profile.role]}
                </span>
              </div>
            )}
          </div>
        </header>

        <main
          className={
            fullWidth
              ? 'w-full flex-1 px-3 py-4 sm:px-5 lg:px-6 lg:py-5'
              : 'mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8 lg:py-8'
          }
        >
          <CatalogSyncLoginBanner />
          {children}
        </main>
      </div>
    </div>
  );
}
