import { ArrowRight, CalendarClock, CheckCircle2, Zap } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';
import type { QuickAttendanceMode } from '../data/quickServices';

const HERO_CAPABILITIES = [
  'Projetos Elétricos',
  'Execução de Instalações e Serviços',
  'Laudos Técnicos',
  'Energia Solar & Sistemas BESS',
];

interface HeroProps {
  onOpenQuickModal: (mode: QuickAttendanceMode) => void;
}

export function Hero({ onOpenQuickModal }: HeroProps) {
  return (
    <section
      id="inicio"
      className="relative overflow-hidden bg-walco-navy-950 pt-24 pb-20 sm:pt-28 sm:pb-24 lg:pt-30 lg:pb-24"
    >
      {/* Background photorealistic 16:9 engineering image */}
      <div className="absolute inset-0">
        <img
          src="/images/hero-engenharia.jpg"
          alt="Infraestrutura elétrica moderna e usina de energia solar fotovoltaica"
          className="h-full w-full object-cover object-center opacity-72"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-walco-navy-950 via-walco-navy-950/88 to-walco-navy-950/35" />
        <div className="absolute inset-0 bg-gradient-to-t from-walco-navy-950 via-transparent to-walco-navy-950/35" />
      </div>

      {/* Subtle signature diagonal energy-green & navy architectural band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 hidden h-24 w-64 lg:block"
      >
        <div className="walco-diagonal-accent absolute inset-0 bg-walco-navy-900/90" />
        <div className="walco-diagonal-accent absolute bottom-0 right-0 h-2.5 w-56 bg-gradient-to-r from-walco-green-600 to-walco-green-400" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-10">
          {/* Left column: Preserved V1 Institutional Authority */}
          <div className="lg:col-span-7">
            {/* Eyebrow institutional badge */}
            <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 backdrop-blur-sm">
              <span className="h-2 w-2 rounded-full bg-walco-green-400 shadow-[0_0_10px_rgba(140,224,0,0.8)]" />
              <span className="text-xs font-semibold tracking-[0.18em] text-slate-200 uppercase">
                {COMPANY_CONFIG.commercialIdentity}
              </span>
            </div>

            {/* Main H1 Headline */}
            <h1 className="mt-6 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[2.75rem] lg:leading-[1.14]">
              {COMPANY_CONFIG.heroHeadline}
            </h1>

            {/* Slogan + Technical summary */}
            <div className="mt-5 flex items-center gap-3">
              <span className="h-px w-10 bg-walco-green-400" />
              <p className="font-display text-base font-semibold italic tracking-wide text-walco-green-400 sm:text-lg">
                {COMPANY_CONFIG.slogan}
              </p>
            </div>

            <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300">
              A <strong className="font-semibold text-white">{COMPANY_CONFIG.brandName}</strong> atua
              com rigor técnico em projetos elétricos, execução de instalações e serviços elétricos,
              laudos técnicos, energia solar fotovoltaica e sistemas de armazenamento com baterias
              (BESS).
            </p>

            {/* Primary & Secondary CTAs for core engineering projects */}
            <div className="mt-8 flex flex-col gap-3.5 sm:flex-row sm:items-center">
              <a
                href="#contato"
                className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-walco-green-500 px-6 py-3.5 text-sm font-bold text-walco-navy-950 shadow-lg shadow-walco-green-500/20 transition-all hover:bg-walco-green-400 focus:outline-none focus:ring-2 focus:ring-walco-green-400 focus:ring-offset-2 focus:ring-offset-walco-navy-950"
              >
                <span>Orçamento de Projetos & Soluções</span>
                <ArrowRight className="h-4 w-4" />
              </a>
              <a
                href="#solucoes"
                className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:border-white/50 hover:bg-white/10"
              >
                <span>Explorar Soluções</span>
              </a>
            </div>
          </div>

          {/* Right column: V3 Crystal Glass Quick Triage Panel (More Transparent) */}
          <div className="lg:col-span-5">
            <div className="rounded-2xl border border-white/20 bg-walco-navy-950/35 p-5 shadow-[0_24px_54px_rgba(0,0,0,0.42),inset_0_1px_0_rgba(255,255,255,0.18)] backdrop-blur-[10px] sm:p-6">
              <div className="flex items-center justify-between border-b border-white/12 pb-3.5">
                <div>
                  <span className="text-[11px] font-bold tracking-[0.18em] text-walco-green-400 uppercase">
                    Atendimento Rápido
                  </span>
                  <h2 className="mt-0.5 text-lg font-bold text-white">
                    Serviços Avulsos & Emergenciais
                  </h2>
                </div>
              </div>

              <div className="mt-4 space-y-3.5">
                {/* Block 1: Emergency Immediate Service */}
                <div className="rounded-xl border border-amber-400/30 bg-amber-500/[0.05] p-4 transition-colors hover:border-amber-400/55 hover:bg-amber-500/[0.09]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-amber-300 uppercase">
                      <span className="h-2 w-2 rounded-full bg-amber-400 shadow-[0_0_8px_rgba(251,191,36,0.9)]" />
                      Emergencial • Atendimento Imediato
                    </span>
                    <Zap className="h-4 w-4 shrink-0 text-amber-400" />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-100 sm:text-[13px]">
                    Imóvel sem energia, disjuntor queimado ou desarmando, curto-circuito e falhas
                    urgentes que não podem esperar agendamento.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenQuickModal('emergencial')}
                    className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-lg bg-amber-400 px-4 py-2.5 text-xs font-bold text-walco-navy-950 transition-all hover:bg-amber-300 sm:text-sm"
                  >
                    <span>Acionar Emergência Agora</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>

                {/* Block 2: Scheduled Standalone Services */}
                <div className="rounded-xl border border-white/15 bg-white/[0.03] p-4 transition-colors hover:border-walco-green-400/45 hover:bg-white/[0.06]">
                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
                      <span className="h-2 w-2 rounded-full bg-walco-green-400" />
                      Serviços Avulsos • Com Agendamento
                    </span>
                    <CalendarClock className="h-4 w-4 shrink-0 text-walco-green-400" />
                  </div>
                  <p className="mt-2 text-xs leading-relaxed text-slate-200 sm:text-[13px]">
                    Instalação ou conserto de tomadas, troca de resistência de chuveiro, bebedouro,
                    purificador, troca de luminárias e reparos programados.
                  </p>
                  <button
                    type="button"
                    onClick={() => onOpenQuickModal('agendado')}
                    className="mt-3.5 inline-flex w-full items-center justify-center gap-2 rounded-lg border border-walco-green-400/55 bg-walco-green-500/15 px-4 py-2.5 text-xs font-bold text-white transition-all hover:border-walco-green-400 hover:bg-walco-green-500 hover:text-walco-navy-950 sm:text-sm"
                  >
                    <span>Agendar Serviço Avulso</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Full-width bottom capability strip */}
        <div className="mt-10 grid grid-cols-1 gap-3 border-t border-white/12 pt-6 sm:grid-cols-2 lg:grid-cols-4">
          {HERO_CAPABILITIES.map((cap) => (
            <div key={cap} className="flex items-center gap-2.5 text-xs font-medium text-slate-200 sm:text-sm">
              <CheckCircle2 className="h-4 w-4 shrink-0 text-walco-green-400" />
              <span>{cap}</span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
