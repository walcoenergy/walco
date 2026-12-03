import { COMPANY_CONFIG } from '../config/company';
import { WALCO_SERVICES } from '../data/services';

export function Footer() {
  const year = new Date().getFullYear();

  return (
    <footer className="relative overflow-hidden bg-walco-navy-950 text-slate-300">
      {/* Top gradient hairline */}
      <div className="h-1 w-full bg-gradient-to-r from-walco-navy-800 via-walco-navy-600 to-walco-green-500" />

      {/* Subtle signature diagonal corner accent */}
      <div
        aria-hidden="true"
        className="walco-diagonal-accent pointer-events-none absolute right-0 bottom-0 h-16 w-48 bg-gradient-to-r from-walco-green-600/20 to-walco-green-400/30"
      />

      <div className="relative mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 lg:py-11">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-12">
          {/* Brand column */}
          <div className="md:col-span-5">
            <a href="#inicio" aria-label={`${COMPANY_CONFIG.commercialIdentity} — Voltar ao topo`}>
              <img
                src="./brand/walco-logo-dark.png"
                alt={COMPANY_CONFIG.commercialIdentity}
                className="h-11 w-auto object-contain"
              />
            </a>
            <p className="mt-4 font-display text-sm font-semibold italic text-walco-green-400">
              {COMPANY_CONFIG.slogan}
            </p>
            <p className="mt-3 max-w-sm text-sm leading-relaxed text-slate-400">
              Projetos elétricos, execução de instalações e serviços elétricos, laudos técnicos,
              energia solar fotovoltaica e sistemas de armazenamento com baterias (BESS).
            </p>
          </div>

          {/* Navigation column */}
          <div className="md:col-span-3">
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">Navegação</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { href: '#inicio', label: 'Início' },
                { href: '#solucoes', label: 'Soluções' },
                { href: '#tecnologia', label: 'Solar & BESS' },
                { href: '#metodologia', label: 'Metodologia' },
                { href: '#contato', label: 'Contato' },
                // { href: '#sobre', label: 'Sobre' }, // Oculto temporariamente
              ].map((link) => (
                <li key={link.href}>
                  <a href={link.href} className="transition-colors hover:text-walco-green-400">
                    {link.label}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          {/* Services column */}
          <div className="md:col-span-4">
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">
              Nossos Serviços
            </h3>
            <ul className="mt-4 grid grid-cols-1 gap-2.5 text-sm text-slate-400">
              {WALCO_SERVICES.map((svc) => (
                <li key={svc.id} className="flex items-start gap-2">
                  <span className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full bg-walco-green-500" />
                  <span>{svc.title}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-7 text-xs text-slate-400 sm:flex-row sm:items-center">
          <p>
            © {year} {COMPANY_CONFIG.commercialIdentity}. Todos os direitos reservados.
          </p>
          <p className="text-slate-500">Qualidade • Tecnologia • Segurança</p>
        </div>
      </div>
    </footer>
  );
}
