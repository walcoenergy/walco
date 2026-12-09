import { Clock, ExternalLink, Mail, MapPin, Phone } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';
import { WALCO_SERVICES } from '../data/services';

export function Footer() {
  const year = new Date().getFullYear();
  const { phoneDisplay, whatsappDigits, email, location, businessHours } = COMPANY_CONFIG.contact;
  const { googleBusinessUrl, instagramUrl, linkedinUrl } = COMPANY_CONFIG.social;
  const hasSocialLinks = Boolean(googleBusinessUrl || instagramUrl || linkedinUrl);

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
          <div className="md:col-span-4">
            <a href="#inicio" aria-label={`${COMPANY_CONFIG.commercialIdentity} — Voltar ao topo`}>
              <img
                src="/brand/walco-logo-dark.png"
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

            {hasSocialLinks && (
              <div className="mt-5 flex flex-wrap gap-2">
                {googleBusinessUrl && (
                  <a
                    href={googleBusinessUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-walco-green-400/50 hover:text-walco-green-400"
                  >
                    <span>Google Meu Negócio</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {instagramUrl && (
                  <a
                    href={instagramUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-walco-green-400/50 hover:text-walco-green-400"
                  >
                    <span>Instagram</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
                {linkedinUrl && (
                  <a
                    href={linkedinUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:border-walco-green-400/50 hover:text-walco-green-400"
                  >
                    <span>LinkedIn</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>
            )}
          </div>

          {/* Navigation column */}
          <div className="md:col-span-2">
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">Navegação</h3>
            <ul className="mt-4 space-y-2.5 text-sm">
              {[
                { href: '#inicio', label: 'Início' },
                { href: '#solucoes', label: 'Soluções' },
                { href: '#tecnologia', label: 'Solar & BESS' },
                { href: '#metodologia', label: 'Metodologia' },
                { href: '#sobre', label: 'Sobre' },
                { href: '#duvidas', label: 'Dúvidas Frequentes' },
                { href: '#contato', label: 'Contato' },
                { href: '/app/', label: 'Área Restrita' },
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
          <div className="md:col-span-3">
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

          {/* Service Area & Direct Contact (NAP alignment for Local SEO & Google Business Profile) */}
          <div className="md:col-span-3">
            <h3 className="text-xs font-bold tracking-[0.18em] text-white uppercase">
              Atendimento & Cobertura
            </h3>
            <ul className="mt-4 space-y-3 text-sm text-slate-400">
              {location && (
                <li className="flex items-start gap-2.5">
                  <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-400" />
                  <span>{location}</span>
                </li>
              )}
              {businessHours && (
                <li className="flex items-start gap-2.5">
                  <Clock className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-400" />
                  <span>{businessHours}</span>
                </li>
              )}
              {phoneDisplay && (
                <li className="flex items-center gap-2.5">
                  <Phone className="h-4 w-4 shrink-0 text-walco-green-400" />
                  <a
                    href={`tel:+${whatsappDigits}`}
                    className="font-medium text-slate-200 transition-colors hover:text-walco-green-400"
                  >
                    {phoneDisplay}
                  </a>
                </li>
              )}
              {email && (
                <li className="flex items-center gap-2.5">
                  <Mail className="h-4 w-4 shrink-0 text-walco-green-400" />
                  <a
                    href={`mailto:${email}`}
                    className="font-medium text-slate-200 transition-colors hover:text-walco-green-400"
                  >
                    {email}
                  </a>
                </li>
              )}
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
