import { ShieldCheck, Handshake, Lightbulb } from 'lucide-react';
import { INSTITUTIONAL_PILLARS } from '../data/services';

const ICONS = {
  shield: ShieldCheck,
  handshake: Handshake,
  lightbulb: Lightbulb,
};

export function PillarsBar() {
  return (
    <section
      aria-label="Pilares institucionais"
      className="relative z-10 -mt-10 px-4 sm:px-6 lg:px-8"
    >
      <div className="mx-auto max-w-7xl">
        <div className="grid grid-cols-1 divide-y divide-slate-200/80 overflow-hidden rounded-2xl border border-slate-200/90 bg-white shadow-xl shadow-walco-navy-900/8 md:grid-cols-3 md:divide-x md:divide-y-0">
          {INSTITUTIONAL_PILLARS.map((pillar) => {
            const Icon = ICONS[pillar.icon];
            return (
              <div key={pillar.title} className="group flex flex-col p-7 transition-colors hover:bg-walco-surface/60 sm:p-8">
                <div className="flex items-center gap-4">
                  <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-walco-navy-900 text-walco-green-400 shadow-sm transition-transform duration-200 group-hover:scale-105">
                    <Icon className="h-6 w-6" strokeWidth={1.9} />
                  </div>
                  <h2 className="text-base font-bold text-walco-navy-900 sm:text-lg">
                    {pillar.title}
                  </h2>
                </div>
                <p className="mt-4 text-sm leading-relaxed text-walco-graphite-600">
                  {pillar.description}
                </p>
              </div>
            );
          })}
        </div>
      </div>
    </section>
  );
}
