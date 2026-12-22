import { useState } from 'react';
import {
  ArrowRight,
  ArrowUpRight,
  BatteryCharging,
  CalendarClock,
  FileCheck2,
  Globe,
  MapPin,
  ShieldCheck,
  Wrench,
  Zap,
} from 'lucide-react';
import { COMPANY_CONFIG } from './config/company';
import { QUICK_TRIAGE_CONTENT, type QuickAttendanceMode } from './data/quickServices';
import { WALCO_SERVICES, type WalcoService } from './data/services';
import { QuickServiceModal } from './components/QuickServiceModal';
import { ProjectQuoteModal } from './components/ProjectQuoteModal';

const SERVICE_ICONS: Record<WalcoService['icon'], typeof Zap> = {
  zap: Zap,
  wrench: Wrench,
  'file-check': FileCheck2,
  'sun-battery': BatteryCharging,
};

export function BioApp() {
  const [quickModalMode, setQuickModalMode] = useState<QuickAttendanceMode | null>(null);
  const [quoteModalService, setQuoteModalService] = useState<string | null>(null);

  const { location } = COMPANY_CONFIG.contact;
  const { instagramUrl, linkedinUrl } = COMPANY_CONFIG.social;
  const year = new Date().getFullYear();

  return (
    <div className="walco-grid-bg relative min-h-screen overflow-x-hidden bg-walco-navy-950 text-white">
      {/* Subtle top energy bar */}
      <div className="h-1 w-full bg-gradient-to-r from-walco-navy-800 via-walco-navy-600 to-walco-green-500" />

      {/* Subtle ambient glow */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 left-1/2 h-72 w-72 -translate-x-1/2 rounded-full bg-walco-navy-600/20 blur-3xl"
      />

      <main className="relative mx-auto flex max-w-md flex-col px-4 pt-8 pb-10 sm:px-5">
        {/* Brand Identity Header */}
        <header className="flex flex-col items-center text-center">
          <h1 className="sr-only">Walco Engenharia Elétrica — Links Oficiais</h1>
          <div className="rounded-2xl border border-white/12 bg-white/[0.04] px-6 py-4 shadow-lg backdrop-blur-md">
            <img
              src="/brand/walco-logo-dark.png"
              alt={COMPANY_CONFIG.commercialIdentity}
              className="h-11 w-auto object-contain"
            />
          </div>

          <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3.5 py-1">
            <span className="h-2 w-2 rounded-full bg-walco-green-400 shadow-[0_0_8px_rgba(140,224,0,0.85)]" />
            <span className="text-[11px] font-semibold tracking-[0.16em] text-slate-200 uppercase">
              {COMPANY_CONFIG.commercialIdentity}
            </span>
          </div>

          <p className="mt-2.5 font-display text-sm font-semibold italic text-walco-green-400">
            {COMPANY_CONFIG.slogan}
          </p>

          <p className="mt-2 max-w-sm text-xs leading-relaxed text-slate-300">
            Atendimento elétrico rápido, serviços avulsos agendados, emergências e soluções
            completas em projetos, instalações, laudos e energia solar & BESS.
          </p>

          {location && (
            <div className="mt-2.5 inline-flex items-center gap-1.5 text-xs text-slate-400">
              <MapPin className="h-3.5 w-3.5 text-walco-green-400" />
              <span>{location}</span>
            </div>
          )}
        </header>

        {/* Primary Action Buttons (Opening Pop-up Modals directly on Bio) */}
        <section className="mt-6 space-y-3" aria-label="Solicitações e orçamentos">
          {/* 1. Emergency Immediate */}
          <button
            type="button"
            onClick={() => setQuickModalMode('emergencial')}
            className="group relative flex w-full flex-col rounded-2xl border border-amber-400/35 bg-amber-500/[0.09] p-4 text-left shadow-lg backdrop-blur-md transition-all hover:border-amber-400/70 hover:bg-amber-500/[0.14] active:scale-[0.99]"
          >
            <div className="flex w-full items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
                <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
                {QUICK_TRIAGE_CONTENT.emergencyBadge}
              </span>
              <Zap className="h-4 w-4 shrink-0 text-amber-400" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {QUICK_TRIAGE_CONTENT.emergencyDescription}
            </p>
            <div className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-amber-400 px-4 py-2.5 text-xs font-bold text-walco-navy-950 transition-colors group-hover:bg-amber-300">
              <span>{QUICK_TRIAGE_CONTENT.emergencyButtonLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>

          {/* 2. Scheduled Standalone Services */}
          <button
            type="button"
            onClick={() => setQuickModalMode('agendado')}
            className="group relative flex w-full flex-col rounded-2xl border border-walco-green-400/30 bg-white/[0.05] p-4 text-left shadow-lg backdrop-blur-md transition-all hover:border-walco-green-400/65 hover:bg-white/[0.08] active:scale-[0.99]"
          >
            <div className="flex w-full items-center justify-between gap-3">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
                <span className="h-2 w-2 rounded-full bg-walco-green-400" />
                {QUICK_TRIAGE_CONTENT.scheduledBadge}
              </span>
              <CalendarClock className="h-4 w-4 shrink-0 text-walco-green-400" />
            </div>
            <p className="mt-1.5 text-xs leading-relaxed text-slate-200">
              {QUICK_TRIAGE_CONTENT.scheduledDescription}
            </p>
            <div className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-green-500 px-4 py-2.5 text-xs font-bold text-walco-navy-950 transition-colors group-hover:bg-walco-green-400">
              <span>{QUICK_TRIAGE_CONTENT.scheduledButtonLabel}</span>
              <ArrowRight className="h-4 w-4" />
            </div>
          </button>
        </section>

        {/* Focused Summary of Core Services (Tappable to open Project Quote pre-selected) */}
        <section className="mt-7" aria-labelledby="bio-services-heading">
          <div className="mb-3 flex items-center justify-between">
            <div className="flex items-center gap-2">
              <span className="h-[2px] w-5 rounded-full bg-walco-green-400" />
              <h2
                id="bio-services-heading"
                className="text-xs font-bold tracking-[0.18em] text-slate-200 uppercase"
              >
                Serviços Prestados
              </h2>
            </div>
            <span className="text-[11px] text-slate-400">Toque para orçar</span>
          </div>

          <div className="grid grid-cols-1 gap-2.5">
            {WALCO_SERVICES.map((svc) => {
              const Icon = SERVICE_ICONS[svc.icon];
              return (
                <button
                  key={svc.id}
                  type="button"
                  onClick={() => setQuoteModalService(svc.title)}
                  className="group flex items-center justify-between gap-3 rounded-xl border border-white/12 bg-white/[0.03] px-3.5 py-3 text-left transition-colors hover:border-walco-green-400/45 hover:bg-white/[0.07]"
                >
                  <div className="flex items-center gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-walco-navy-900 text-walco-green-400 ring-1 ring-white/10">
                      <Icon className="h-4 w-4" />
                    </div>
                    <div>
                      <div className="text-xs font-bold text-white sm:text-sm">
                        {svc.shortTitle}
                      </div>
                      <div className="mt-0.5 text-[11px] text-slate-400">
                        {svc.highlights.join(' • ')}
                      </div>
                    </div>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-slate-400 transition-transform group-hover:translate-x-0.5 group-hover:text-walco-green-400" />
                </button>
              );
            })}
          </div>
        </section>

        {/* Secondary Links (Official Site + Optional Direct Channels) */}
        <section className="mt-6 space-y-2.5" aria-label="Links institucionais">
          <a
            href="/"
            className="flex w-full items-center justify-between rounded-xl border border-white/15 bg-white/[0.04] px-4 py-3 text-xs font-semibold text-white transition-colors hover:border-white/35 hover:bg-white/[0.08]"
          >
            <span className="inline-flex items-center gap-2.5">
              <Globe className="h-4 w-4 text-walco-green-400" />
              <span>Acessar Site Institucional Completo</span>
            </span>
            <ArrowUpRight className="h-4 w-4 text-slate-400" />
          </a>

          {(instagramUrl || linkedinUrl) && (
            <div className="flex items-center justify-center gap-3 pt-1">
              {instagramUrl && (
                <a
                  href={instagramUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-white/12 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white"
                >
                  Instagram
                </a>
              )}
              {linkedinUrl && (
                <a
                  href={linkedinUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="rounded-lg border border-white/12 bg-white/[0.03] px-3.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:text-white"
                >
                  LinkedIn
                </a>
              )}
            </div>
          )}
        </section>

        {/* Footer */}
        <footer className="mt-8 border-t border-white/10 pt-5 text-center text-[11px] text-slate-400">
          <div className="inline-flex items-center gap-1.5 text-slate-300">
            <ShieldCheck className="h-3.5 w-3.5 text-walco-green-400" />
            <span>Qualidade • Tecnologia • Segurança</span>
          </div>
          <p className="mt-1.5">
            © {year} {COMPANY_CONFIG.commercialIdentity}
          </p>
        </footer>
      </main>

      {/* Pop-up Modals */}
      <QuickServiceModal
        isOpen={quickModalMode !== null}
        initialMode={quickModalMode ?? 'agendado'}
        origin="bio"
        onClose={() => setQuickModalMode(null)}
      />

      <ProjectQuoteModal
        isOpen={quoteModalService !== null}
        initialService={quoteModalService ?? ''}
        origin="bio"
        onClose={() => setQuoteModalService(null)}
      />
    </div>
  );
}

export default BioApp;
