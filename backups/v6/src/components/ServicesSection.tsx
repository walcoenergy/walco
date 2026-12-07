import { Zap, Wrench, FileCheck2, BatteryCharging, ArrowRight } from 'lucide-react';
import { WALCO_SERVICES, type WalcoService } from '../data/services';

const SERVICE_ICONS: Record<WalcoService['icon'], typeof Zap> = {
  zap: Zap,
  wrench: Wrench,
  'file-check': FileCheck2,
  'sun-battery': BatteryCharging,
};

interface ServicesSectionProps {
  onSelectService: (serviceTitle: string) => void;
}

export function ServicesSection({ onSelectService }: ServicesSectionProps) {
  const handleRequestQuote = (serviceTitle: string) => {
    onSelectService(serviceTitle);
    const contactEl = document.getElementById('contato');
    if (contactEl) {
      contactEl.scrollIntoView({ behavior: 'smooth' });
    }
  };

  return (
    <section id="solucoes" className="bg-white py-10 sm:py-11">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        {/* Section header */}
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <span className="h-[3px] w-8 rounded-full bg-walco-green-500" />
            <span className="text-xs font-bold tracking-[0.2em] text-walco-green-600 uppercase">
              Nossos Serviços
            </span>
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-walco-navy-900 sm:text-4xl">
            Soluções completas em energia elétrica para sistemas de alta exigência
          </h2>
          <p className="mt-3 text-base leading-relaxed text-walco-graphite-600">
            Atuamos de ponta a ponta em projetos elétricos, execução de instalações e serviços,
            laudos técnicos, energia solar fotovoltaica e armazenamento de energia com baterias
            (BESS).
          </p>
        </div>

        {/* 4-card symmetrical industrial grid */}
        <div className="mt-8 grid grid-cols-1 gap-6 md:grid-cols-2 xl:grid-cols-4">
          {WALCO_SERVICES.map((service) => {
            const Icon = SERVICE_ICONS[service.icon];
            return (
              <article
                key={service.id}
                className="group relative flex flex-col justify-between rounded-2xl border border-slate-200/90 bg-white p-6 transition-all duration-300 hover:-translate-y-1 hover:border-walco-navy-600/30 hover:shadow-xl hover:shadow-walco-navy-900/6"
              >
                {/* Top green hover bar */}
                <div className="absolute inset-x-6 top-0 h-[3px] origin-left scale-x-0 rounded-b-full bg-gradient-to-r from-walco-navy-600 to-walco-green-500 transition-transform duration-300 group-hover:scale-x-100" />

                <div>
                  <div className="flex items-center justify-between">
                    <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-walco-surface text-walco-navy-900 ring-1 ring-slate-200/80 transition-colors group-hover:bg-walco-navy-900 group-hover:text-walco-green-400">
                      <Icon className="h-5 w-5" strokeWidth={1.9} />
                    </div>
                    <span className="font-display text-xs font-bold tracking-widest text-slate-400">
                      {service.number}
                    </span>
                  </div>

                  <h3 className="mt-5 text-base font-bold leading-snug text-walco-navy-900">
                    {service.title}
                  </h3>

                  <p className="mt-3 text-sm leading-relaxed text-walco-graphite-600">
                    {service.description}
                  </p>

                  <ul className="mt-5 space-y-2 border-t border-slate-100 pt-4">
                    {service.highlights.map((tag) => (
                      <li
                        key={tag}
                        className="flex items-center gap-2 text-xs font-medium text-walco-graphite-900"
                      >
                        <span className="h-1.5 w-1.5 rounded-full bg-walco-green-500" />
                        <span>{tag}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="mt-6 pt-2">
                  <button
                    type="button"
                    onClick={() => handleRequestQuote(service.title)}
                    className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wide text-walco-navy-800 uppercase transition-colors hover:text-walco-green-600"
                  >
                    <span>Solicitar orçamento</span>
                    <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
}
