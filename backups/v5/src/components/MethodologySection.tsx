import { METHODOLOGY_STEPS } from '../data/services';

export function MethodologySection() {
  return (
    <section
      id="metodologia"
      className="walco-grid-bg relative overflow-hidden bg-walco-navy-900 py-10 text-white sm:py-11"
    >
      {/* Subtle diagonal accent on top-right */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-walco-green-500/10 blur-3xl"
      />

      <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="max-w-2xl">
          <div className="flex items-center gap-3">
            <span className="h-[3px] w-8 rounded-full bg-walco-green-400" />
            <span className="text-xs font-bold tracking-[0.2em] text-walco-green-400 uppercase">
              Metodologia Walco
            </span>
          </div>
          <h2 className="mt-3 text-3xl font-bold tracking-tight text-white sm:text-4xl">
            Precisão técnica em cada fase do seu projeto
          </h2>
          <p className="mt-3 text-base leading-relaxed text-slate-300">
            Cada entrega combina engenharia aplicada, segurança normativa e acompanhamento
            transparente — da análise inicial ao comissionamento final.
          </p>
        </div>

        <div className="mt-9 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
          {METHODOLOGY_STEPS.map((item) => (
            <div
              key={item.step}
              className="relative flex flex-col rounded-2xl border border-white/12 bg-white/[0.04] p-7 backdrop-blur-sm transition-colors hover:border-walco-green-400/40 hover:bg-white/[0.07]"
            >
              <span className="font-display text-3xl font-extrabold text-walco-green-400">
                {item.step}
              </span>
              <h3 className="mt-4 text-lg font-bold text-white">{item.title}</h3>
              <p className="mt-3 text-sm leading-relaxed text-slate-300">{item.description}</p>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
