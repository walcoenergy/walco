import { Clock, Mail, MapPin, Phone, ShieldCheck } from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';

const APPLICABLE_STANDARDS = [
  'ABNT NBR 5410 (Baixa Tensão)',
  'ABNT NBR 14039 (Média Tensão)',
  'ABNT NBR 5419 (SPDA / Aterramento)',
  'ABNT NBR 16690 (Solar Fotovoltaica)',
  'NR-10 (Segurança em Instalações Elétricas)',
];

export function AboutSection() {
  const { phoneDisplay, whatsappDigits, email, registration } = COMPANY_CONFIG.contact;
  const { primaryCities } = COMPANY_CONFIG.serviceArea;

  return (
    <section id="sobre" className="border-b border-slate-200/80 bg-white py-11 sm:py-14">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 items-start gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left column: Institutional positioning & normative rigor */}
          <div className="lg:col-span-7">
            <div className="flex items-center gap-3">
              <span className="h-[3px] w-8 rounded-full bg-walco-green-500" />
              <span className="text-xs font-bold tracking-[0.2em] text-walco-green-600 uppercase">
                Sobre a {COMPANY_CONFIG.brandName}
              </span>
            </div>

            <h2 className="mt-3 text-3xl font-bold tracking-tight text-walco-navy-900 sm:text-4xl">
              Atuação técnica em energia elétrica para Goiânia, Região Metropolitana e todo o estado
              de Goiás
            </h2>

            <p className="mt-4 text-base leading-relaxed text-walco-graphite-600">
              A <strong className="font-semibold text-walco-navy-900">{COMPANY_CONFIG.commercialIdentity}</strong>{' '}
              atua com foco em segurança normativa, precisão técnica e clareza em cada entrega.
              Unimos capacidade executiva para projetos de alta exigência — projetos elétricos,
              execução de instalações industriais e corporativas, laudos técnicos e energia solar
              com armazenamento em baterias (BESS) — à agilidade no atendimento direto ao cliente
              para serviços elétricos avulsos e emergenciais.
            </p>

            <p className="mt-3.5 text-base leading-relaxed text-walco-graphite-600">
              Operamos com atendimento{' '}
              <strong className="font-semibold text-walco-navy-900">diretamente no local (in loco)</strong>,
              levando equipe técnica equipada até residências, estabelecimentos comerciais, galpões
              e plantas industriais.
            </p>

            {/* Normative reference badges */}
            <div className="mt-7">
              <div className="flex items-center gap-2 text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
                <ShieldCheck className="h-4 w-4 text-walco-green-600" />
                <span>Referências Normativas Aplicadas</span>
              </div>
              <div className="mt-3 flex flex-wrap gap-2">
                {APPLICABLE_STANDARDS.map((std) => (
                  <span
                    key={std}
                    className="rounded-lg border border-slate-200 bg-walco-surface px-3 py-1.5 text-xs font-semibold text-walco-navy-900"
                  >
                    {std}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right column: Service Area & Direct Channels (Local SEO / GBP Alignment) */}
          <div className="lg:col-span-5">
            <div className="overflow-hidden rounded-2xl border border-slate-200/90 bg-walco-surface shadow-lg shadow-walco-navy-900/5">
              <div className="h-1 w-full bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500" />
              <div className="p-6 sm:p-7">
                <span className="text-[11px] font-bold tracking-[0.18em] text-walco-green-600 uppercase">
                  Cobertura & Atendimento
                </span>
                <h3 className="mt-1 text-xl font-bold text-walco-navy-900">
                  Área de Atendimento Técnico
                </h3>
                <p className="mt-1.5 text-xs leading-relaxed text-walco-graphite-600">
                  Atendimento presencial no imóvel ou empreendimento do cliente, sem necessidade de
                  deslocamento até um escritório físico.
                </p>

                <dl className="mt-5 space-y-4 border-t border-slate-200/80 pt-5 text-sm">
                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                    <div>
                      <dt className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                        Atendimento Rápido, Avulsos & Emergências
                      </dt>
                      <dd className="mt-0.5 text-sm text-walco-graphite-700">
                        {primaryCities.join(', ')} e Região Metropolitana.
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-walco-navy-600" />
                    <div>
                      <dt className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                        Projetos, Execuções, Laudos & Solar / BESS
                      </dt>
                      <dd className="mt-0.5 text-sm text-walco-graphite-700">
                        Atendimento em {COMPANY_CONFIG.serviceArea.stateScope.toLowerCase()}.
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                    <div>
                      <dt className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                        Horário de Atendimento
                      </dt>
                      <dd className="mt-0.5 text-sm text-walco-graphite-700">
                        Seg a Sex: 08h às 18h • Sábado: 08h às 12h
                      </dd>
                      <dd className="text-xs font-medium text-walco-green-700">
                        Plantão emergencial sob consulta e disponibilidade
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3 border-t border-slate-200/80 pt-4">
                    <Phone className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                    <div>
                      <dt className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                        Telefone / WhatsApp
                      </dt>
                      <dd className="mt-0.5">
                        <a
                          href={`tel:+${whatsappDigits}`}
                          className="font-semibold text-walco-navy-900 transition-colors hover:text-walco-green-600"
                        >
                          {phoneDisplay}
                        </a>
                      </dd>
                    </div>
                  </div>

                  <div className="flex items-start gap-3">
                    <Mail className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                    <div>
                      <dt className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                        E-mail Comercial
                      </dt>
                      <dd className="mt-0.5">
                        <a
                          href={`mailto:${email}`}
                          className="font-semibold text-walco-navy-900 transition-colors hover:text-walco-green-600"
                        >
                          {email}
                        </a>
                      </dd>
                    </div>
                  </div>

                  {registration && (
                    <div className="flex items-start gap-3 border-t border-slate-200/80 pt-3">
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-walco-navy-600" />
                      <div>
                        <dt className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                          Registro / CNPJ
                        </dt>
                        <dd className="mt-0.5 text-sm text-walco-graphite-700">{registration}</dd>
                      </div>
                    </div>
                  )}
                </dl>
              </div>
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
