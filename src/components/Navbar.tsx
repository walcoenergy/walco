import { useState, useEffect } from 'react';
import { Menu, X, ArrowUpRight, LogIn } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';

interface NavLinkItem {
  href: string;
  id: string;
  label: string;
  hidden?: boolean;
}

const NAV_LINKS: NavLinkItem[] = [
  { href: '#inicio', id: 'inicio', label: 'Início' },
  { href: '#solucoes', id: 'solucoes', label: 'Soluções' },
  { href: '#tecnologia', id: 'tecnologia', label: 'Solar & BESS' },
  { href: '#metodologia', id: 'metodologia', label: 'Metodologia' },
  { href: '#sobre', id: 'sobre', label: 'Sobre' },
  { href: '#contato', id: 'contato', label: 'Contato' },
];

const VISIBLE_NAV_LINKS = NAV_LINKS.filter((item) => !item.hidden);

export function Navbar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);
  const [activeSection, setActiveSection] = useState<string>('inicio');

  useEffect(() => {
    const onScroll = () => {
      setScrolled(window.scrollY > 16);

      const scrollPosition = window.scrollY + 140;
      let current = 'inicio';

      for (const link of VISIBLE_NAV_LINKS) {
        const el = document.getElementById(link.id);
        if (el && el.offsetTop <= scrollPosition) {
          current = link.id;
        }
      }
      setActiveSection(current);
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
      }
    };

    onScroll();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, []);

  return (
    <header
      className={`fixed inset-x-0 top-0 z-50 transition-all duration-300 ${
        scrolled
          ? 'bg-white/95 shadow-sm shadow-walco-navy-900/5 backdrop-blur-md border-b border-slate-200/80'
          : 'bg-white/92 backdrop-blur-md border-b border-slate-200/60'
      }`}
    >
      {/* Subtle top corporate accent line */}
      <div className="h-[3px] w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />

      <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-3 sm:px-6 lg:px-8">
        <a
          href="#inicio"
          onClick={() => setMobileOpen(false)}
          className="group flex items-center gap-3 rounded-md focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-walco-green-500"
          aria-label={`${COMPANY_CONFIG.commercialIdentity} — Início`}
        >
          <img
            src="/brand/walco-logo-light.png"
            alt={COMPANY_CONFIG.commercialIdentity}
            className="h-10 w-auto object-contain transition-transform duration-200 group-hover:scale-[1.01] sm:h-11"
          />
        </a>

        {/* Desktop navigation */}
        <nav className="hidden items-center gap-5 md:flex lg:gap-7" aria-label="Navegação principal">
          {VISIBLE_NAV_LINKS.map((item) => {
            const isActive = activeSection === item.id;
            return (
              <a
                key={item.href}
                href={item.href}
                aria-current={isActive ? 'location' : undefined}
                className={`relative py-1 text-sm font-medium transition-colors ${
                  isActive
                    ? 'font-semibold text-walco-navy-900'
                    : 'text-walco-graphite-900 hover:text-walco-navy-600'
                }`}
              >
                {item.label}
                {isActive && (
                  <span className="absolute inset-x-0 -bottom-0.5 h-[2px] rounded-full bg-walco-green-500" />
                )}
              </a>
            );
          })}
        </nav>

        {/* Desktop CTA */}
        <div className="hidden items-center gap-2.5 md:flex">
          <a
            href="/app/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm font-semibold text-walco-navy-900 transition-all hover:border-walco-navy-900 hover:bg-walco-surface focus:outline-none focus:ring-2 focus:ring-walco-navy-600/30"
          >
            <LogIn className="h-4 w-4 text-walco-green-600" />
            <span>Entrar</span>
          </a>
          <a
            href="#contato"
            className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition-all hover:bg-walco-navy-800 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-walco-green-500 focus:ring-offset-2 lg:px-5"
          >
            <span>Solicitar Orçamento</span>
            <ArrowUpRight className="h-4 w-4 text-walco-green-400" />
          </a>
        </div>

        {/* Mobile menu trigger */}
        <button
          type="button"
          onClick={() => setMobileOpen((prev) => !prev)}
          className="inline-flex items-center justify-center rounded-lg border border-slate-200 p-2 text-walco-navy-900 transition-colors hover:bg-slate-100 md:hidden"
          aria-expanded={mobileOpen}
          aria-label={mobileOpen ? 'Fechar menu' : 'Abrir menu'}
        >
          {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
        </button>
      </div>

      {/* Mobile drawer */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 shadow-lg md:hidden">
          <nav className="flex flex-col space-y-1" aria-label="Navegação mobile">
            {VISIBLE_NAV_LINKS.map((item) => {
              const isActive = activeSection === item.id;
              return (
                <a
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  aria-current={isActive ? 'location' : undefined}
                  className={`rounded-lg px-3 py-2.5 text-base transition-colors ${
                    isActive
                      ? 'bg-walco-surface font-semibold text-walco-navy-900'
                      : 'font-medium text-walco-graphite-900 hover:bg-walco-surface hover:text-walco-navy-900'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>
          <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
            <a
              href="/app/"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface"
            >
              <LogIn className="h-4 w-4 text-walco-green-600" />
              <span>Entrar (Área Restrita)</span>
            </a>
            <a
              href="#contato"
              onClick={() => setMobileOpen(false)}
              className="flex w-full items-center justify-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-walco-navy-800"
            >
              <span>Solicitar Orçamento</span>
              <ArrowUpRight className="h-4 w-4 text-walco-green-400" />
            </a>
          </div>
        </div>
      )}
    </header>
  );
}
