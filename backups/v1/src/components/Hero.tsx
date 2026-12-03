import { ArrowRight, CheckCircle2 } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';

const HERO_CAPABILITIES = [
  'Projetos Elétricos',
  'Execução de Instalações e Serviços',
  'Laudos Técnicos',
  'Energia Solar & Sistemas BESS',
];

export function Hero() {
  return (
    <section
      id="inicio"
      className="relative overflow-hidden bg-walco-navy-950 pt-24 pb-20 sm:pt-28 sm:pb-24 lg:pt-32 lg:pb-24"
    >
      {/* Background photorealistic 16:9 engineering image */}
      <div className="absolute inset-0">
        <img
          src="/images/hero-engenharia.jpg"
          alt="Infraestrutura elétrica moderna e usina de energia solar fotovoltaica"
          className="h-full w-full object-cover object-center opacity-70"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-walco-navy-950 via-walco-navy-950/90 to-walco-navy-950/40" />
        <div className="absolute inset-0 bg-gradient-to-t from-walco-navy-950 via-transparent to-walco-navy-950/35" />
      </div>

      {/* Subtle signature diagonal energy-green & navy architectural band */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute right-0 bottom-0 hidden h-28 w-72 lg:block"
      >
        <div className="walco-diagonal-accent absolute inset-0 bg-walco-navy-900/90" />
        <div className="walco-diagonal-accent absolute bottom-0 right-0 h-3 w-64 bg-gradient-to-r from-walco-green-600 to-walco-green-400" />
      </div>

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-3xl">
          {/* Eyebrow institutional badge */}
          <div className="inline-flex items-center gap-3 rounded-full border border-white/15 bg-white/5 px-4 py-1.5 backdrop-blur-sm">
            <span className="h-2 w-2 rounded-full bg-walco-green-400 shadow-[0_0_10px_rgba(140,224,0,0.8)]" />
            <span className="text-xs font-semibold tracking-[0.18em] text-slate-200 uppercase">
              {COMPANY_CONFIG.commercialIdentity}
            </span>
          </div>

          {/* Main H1 Headline */}
          <h1 className="mt-7 text-3xl font-bold tracking-tight text-white sm:text-4xl lg:text-[3.1rem] lg:leading-[1.12]">
            {COMPANY_CONFIG.heroHeadline}
          </h1>

          {/* Slogan + Technical summary */}
          <div className="mt-6 flex items-center gap-3">
            <span className="h-px w-10 bg-walco-green-400" />
            <p className="font-display text-base font-semibold italic tracking-wide text-walco-green-400 sm:text-lg">
              {COMPANY_CONFIG.slogan}
            </p>
          </div>

          <p className="mt-4 max-w-2xl text-base leading-relaxed text-slate-300 sm:text-lg">
            A <strong className="font-semibold text-white">{COMPANY_CONFIG.brandName}</strong> atua com
            rigor técnico em projetos elétricos, execução de instalações e serviços elétricos,
            laudos técnicos, energia solar fotovoltaica e sistemas de armazenamento com baterias
            (BESS).
          </p>

          {/* Primary & Secondary CTAs */}
          <div className="mt-9 flex flex-col gap-3.5 sm:flex-row sm:items-center">
            <a
              href="#contato"
              className="inline-flex items-center justify-center gap-2.5 rounded-lg bg-walco-green-500 px-6 py-3.5 text-sm font-bold text-walco-navy-950 shadow-lg shadow-walco-green-500/20 transition-all hover:bg-walco-green-400 focus:outline-none focus:ring-2 focus:ring-walco-green-400 focus:ring-offset-2 focus:ring-offset-walco-navy-950"
            >
              <span>Solicitar Orçamento Técnico</span>
              <ArrowRight className="h-4 w-4" />
            </a>
            <a
              href="#solucoes"
              className="inline-flex items-center justify-center gap-2 rounded-lg border border-white/25 bg-white/5 px-6 py-3.5 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:border-white/50 hover:bg-white/10"
            >
              <span>Explorar Soluções</span>
            </a>
          </div>

          {/* Capability strip */}
          <div className="mt-12 grid grid-cols-1 gap-3 border-t border-white/12 pt-7 sm:grid-cols-2 lg:grid-cols-4">
            {HERO_CAPABILITIES.map((cap) => (
              <div key={cap} className="flex items-center gap-2.5 text-xs font-medium text-slate-200 sm:text-sm">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-walco-green-400" />
                <span>{cap}</span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
