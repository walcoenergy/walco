import { ChevronDown, ArrowRight } from 'lucide-react';
import { WALCO_FAQ_ITEMS } from '../data/faq';

export function FaqSection() {
  return (
    <section id="duvidas" className="border-b border-slate-200/80 bg-walco-surface py-11 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-12">
          {/* Left header column */}
          <div className="lg:col-span-4">
            <div className="flex items-center gap-3">
              <span className="h-[3px] w-8 rounded-full bg-walco-green-500" />
              <span className="text-xs font-bold tracking-[0.2em] text-walco-green-600 uppercase">
                Dúvidas Frequentes
              </span>
            </div>
            <h2 className="mt-3 text-3xl font-bold tracking-tight text-walco-navy-900 sm:text-3xl">
              Perguntas frequentes sobre nossos serviços elétricos em Goiânia e Goiás
            </h2>
            <p className="mt-3 text-sm leading-relaxed text-walco-graphite-600 sm:text-base">
              Reunimos as principais dúvidas sobre regiões atendidas, horários, serviços avulsos,
              plantão emergencial, projetos, laudos e sistemas solar com BESS.
            </p>
            <div className="mt-6">
              <a
                href="#contato"
                className="inline-flex items-center gap-2 rounded-lg bg-walco-navy-900 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-walco-navy-800"
              >
                <span>Falar com a Walco</span>
                <ArrowRight className="h-4 w-4 text-walco-green-400" />
              </a>
            </div>
          </div>

          {/* Right accordion list using native <details> for zero hydration drift & full bot indexability */}
          <div className="space-y-3 lg:col-span-8">
            {WALCO_FAQ_ITEMS.map((item, idx) => (
              <details
                key={item.id}
                open={idx === 0}
                className="group rounded-2xl border border-slate-200/90 bg-white transition-colors open:border-walco-navy-600/35 open:shadow-md open:shadow-walco-navy-900/5"
              >
                <summary className="flex cursor-pointer list-none items-center justify-between gap-4 px-5 py-4 text-left font-semibold text-walco-navy-900 marker:content-none sm:px-6 sm:py-5">
                  <span className="text-sm font-bold leading-snug sm:text-base">
                    {item.question}
                  </span>
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-walco-surface text-walco-navy-900 transition-transform duration-200 group-open:rotate-180 group-open:bg-walco-navy-900 group-open:text-walco-green-400">
                    <ChevronDown className="h-4 w-4" />
                  </span>
                </summary>
                <div className="border-t border-slate-100 px-5 pt-3 pb-5 text-sm leading-relaxed text-walco-graphite-600 sm:px-6">
                  {item.answer}
                </div>
              </details>
            ))}
          </div>
        </div>
      </div>
    </section>
  );
}
