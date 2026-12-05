import { Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { COMPANY_CONFIG, hasDirectContactInfo } from '../config/company';
import { ProjectQuoteForm } from './ProjectQuoteForm';

interface ContactSectionProps {
  selectedService: string;
}

export function ContactSection({ selectedService }: ContactSectionProps) {
  const directContactAvailable = hasDirectContactInfo();
  const { phoneDisplay, email, location, businessHours, registration } = COMPANY_CONFIG.contact;

  return (
    <section id="contato" className="bg-white py-10 sm:py-11">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12 lg:gap-16">
          {/* Left institutional panel */}
          <div className="flex flex-col justify-between lg:col-span-5">
            <div>
              <div className="flex items-center gap-3">
                <span className="h-[3px] w-8 rounded-full bg-walco-green-500" />
                <span className="text-xs font-bold tracking-[0.2em] text-walco-green-600 uppercase">
                  Atendimento Técnico
                </span>
              </div>

              <h2 className="mt-3 text-3xl font-bold tracking-tight text-walco-navy-900 sm:text-4xl">
                Solicite uma avaliação para o seu projeto
              </h2>

              <p className="mt-4 text-base leading-relaxed text-walco-graphite-600">
                Envie as informações da sua demanda elétrica ou energética. Nossa equipe analisa o
                escopo técnico para apresentar a solução mais segura e eficiente.
              </p>

              {/* Institutional identity card */}
              <div className="mt-8 rounded-2xl border border-slate-200 bg-walco-surface p-6">
                <img
                  src="/brand/walco-logo-light.png"
                  alt={COMPANY_CONFIG.brandName}
                  className="h-9 w-auto object-contain"
                />
                <p className="mt-3 font-display text-sm font-semibold italic text-walco-green-600">
                  {COMPANY_CONFIG.slogan}
                </p>

                {directContactAvailable ? (
                  <dl className="mt-6 space-y-3.5 border-t border-slate-200/80 pt-5 text-sm text-walco-graphite-900">
                    {phoneDisplay && (
                      <div className="flex items-center gap-3">
                        <Phone className="h-4 w-4 shrink-0 text-walco-green-600" />
                        <span>{phoneDisplay}</span>
                      </div>
                    )}
                    {email && (
                      <div className="flex items-center gap-3">
                        <Mail className="h-4 w-4 shrink-0 text-walco-green-600" />
                        <a
                          href={`mailto:${email}`}
                          className="transition-colors hover:text-walco-navy-600"
                        >
                          {email}
                        </a>
                      </div>
                    )}
                    {location && (
                      <div className="flex items-center gap-3">
                        <MapPin className="h-4 w-4 shrink-0 text-walco-green-600" />
                        <span>{location}</span>
                      </div>
                    )}
                    {businessHours && (
                      <div className="flex items-center gap-3">
                        <Clock className="h-4 w-4 shrink-0 text-walco-green-600" />
                        <span>{businessHours}</span>
                      </div>
                    )}
                    {registration && (
                      <div className="flex items-center gap-3 text-xs text-walco-graphite-600">
                        <ShieldCheck className="h-4 w-4 shrink-0 text-walco-navy-800" />
                        <span>{registration}</span>
                      </div>
                    )}
                  </dl>
                ) : (
                  <div className="mt-6 space-y-3 border-t border-slate-200/80 pt-5 text-sm text-walco-graphite-600">
                    <div className="flex items-start gap-3">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                      <p>
                        Atendimento corporativo, industrial e técnico mediante solicitação pelo
                        formulário ao lado.
                      </p>
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Right quote request form */}
          <div className="lg:col-span-7">
            <div className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-xl shadow-walco-navy-900/5 sm:p-9">
              <ProjectQuoteForm origin="site" selectedService={selectedService} />
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
