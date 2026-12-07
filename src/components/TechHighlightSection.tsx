import { BatteryCharging, Check, FileCheck2, ShieldCheck, SunMedium } from 'lucide-react';

interface TechHighlightSectionProps {
  onSelectService: (serviceTitle: string) => void;
}

export function TechHighlightSection({ onSelectService }: TechHighlightSectionProps) {
  const jumpToContact = (service: string) => {
    onSelectService(service);
    document.getElementById('contato')?.scrollIntoView({ behavior: 'smooth' });
  };

  return (
    <section id="tecnologia" className="border-y border-slate-200/80 bg-walco-surface py-10 sm:py-11">
      <div className="mx-auto max-w-7xl space-y-12 px-4 sm:px-6 lg:space-y-14 lg:px-8">
        {/* Highlight 1: Energia Solar Fotovoltaica & BESS */}
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="lg:col-span-6">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-walco-navy-950 shadow-xl shadow-walco-navy-900/10">
              <img
                src="/images/bess-solar.jpg"
                alt="Sistema de armazenamento de energia com baterias BESS integrado à usina solar fotovoltaica"
                loading="lazy"
                decoding="async"
                className="aspect-video w-full object-cover"
              />
              <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />
            </div>
          </div>

          <div className="lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-walco-green-500/12 px-3.5 py-1 text-xs font-bold tracking-wider text-walco-green-700 uppercase">
              <BatteryCharging className="h-3.5 w-3.5" />
              <span>Tecnologia Energética</span>
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-walco-navy-900 sm:text-3xl">
              Energia Solar Fotovoltaica e Armazenamento com Baterias (BESS)
            </h2>
            <p className="mt-4 text-base leading-relaxed text-walco-graphite-600">
              Unimos geração solar fotovoltaica de alto desempenho a sistemas modernos de
              armazenamento com baterias (BESS) para reduzir custos de demanda, ampliar a
              previsibilidade energética e elevar a estabilidade operacional de indústrias e
              empreendimentos.
            </p>

            <ul className="mt-6 space-y-3">
              {[
                'Integração técnica entre geração fotovoltaica, rede elétrica e bancos BESS.',
                'Dimensionamento orientado ao perfil de carga e horário de ponta do cliente.',
                'Monitoramento inteligente, segurança normativa e escalabilidade modular.',
              ].map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-walco-graphite-900">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-walco-navy-900 text-walco-green-400">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() =>
                  jumpToContact('Energia Solar Fotovoltaica e Armazenamento com Baterias (BESS)')
                }
                className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-walco-navy-800"
              >
                <BatteryCharging className="h-4 w-4 text-walco-green-400" />
                <span>Consultar Solar & BESS</span>
              </button>
              <button
                type="button"
                onClick={() => jumpToContact('Projetos Elétricos')}
                className="inline-flex items-center gap-2 rounded-lg border border-walco-navy-900/20 bg-white px-5 py-3 text-sm font-semibold text-walco-navy-900 transition-colors hover:border-walco-navy-900 hover:bg-slate-50"
              >
                <SunMedium className="h-4 w-4 text-walco-green-600" />
                <span>Solicitar Projeto Elétrico</span>
              </button>
            </div>
          </div>
        </div>

        {/* Highlight 2: Projetos, Execução Especializada & Laudos Técnicos */}
        <div className="grid grid-cols-1 items-center gap-10 lg:grid-cols-12 lg:gap-14">
          <div className="order-2 lg:order-1 lg:col-span-6">
            <div className="inline-flex items-center gap-2 rounded-full bg-walco-navy-900/8 px-3.5 py-1 text-xs font-bold tracking-wider text-walco-navy-800 uppercase">
              <ShieldCheck className="h-3.5 w-3.5 text-walco-green-600" />
              <span>Padrão Industrial</span>
            </div>
            <h2 className="mt-4 text-2xl font-bold tracking-tight text-walco-navy-900 sm:text-3xl">
              Projetos Elétricos, Execução Especializada e Laudos Técnicos
            </h2>
            <p className="mt-4 text-base leading-relaxed text-walco-graphite-600">
              Executamos instalações elétricas industriais e corporativas com rigor técnico:
              projetos executivos, montagem de painéis, proteção, aterramento, inspeções e laudos
              técnicos completos para operação segura e contínua.
            </p>

            <ul className="mt-6 space-y-3">
              {[
                'Projetos elétricos dimensionados em conformidade com normas ABNT / NBR.',
                'Execução de instalações e serviços com acabamento limpo e comissionamento.',
                'Laudos técnicos e inspeções detalhadas com foco em segurança elétrica.',
              ].map((point) => (
                <li key={point} className="flex items-start gap-3 text-sm text-walco-graphite-900">
                  <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-walco-navy-900 text-walco-green-400">
                    <Check className="h-3 w-3" strokeWidth={3} />
                  </span>
                  <span>{point}</span>
                </li>
              ))}
            </ul>

            <div className="mt-8 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => jumpToContact('Execução de Instalações e Serviços Elétricos')}
                className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-walco-navy-800"
              >
                <span>Falar com a Equipe Técnica</span>
              </button>
              <button
                type="button"
                onClick={() => jumpToContact('Laudos Técnicos')}
                className="inline-flex items-center gap-2 rounded-lg border border-walco-navy-900/20 bg-white px-5 py-3 text-sm font-semibold text-walco-navy-900 transition-colors hover:border-walco-navy-900 hover:bg-slate-50"
              >
                <FileCheck2 className="h-4 w-4 text-walco-green-600" />
                <span>Solicitar Laudo Técnico</span>
              </button>
            </div>
          </div>

          <div className="order-1 lg:order-2 lg:col-span-6">
            <div className="relative overflow-hidden rounded-2xl border border-slate-200 bg-walco-navy-950 shadow-xl shadow-walco-navy-900/10">
              <img
                src="/images/engenharia-infra.jpg"
                alt="Sala elétrica moderna com painéis industriais e acabamento técnico de alta precisão"
                loading="lazy"
                decoding="async"
                className="aspect-video w-full object-cover"
              />
              <div className="absolute bottom-0 left-0 right-0 h-1.5 bg-gradient-to-r from-walco-green-500 via-walco-navy-600 to-walco-navy-900" />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
