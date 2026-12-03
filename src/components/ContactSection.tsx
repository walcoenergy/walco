import { useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  Mail,
  MapPin,
  Phone,
  Send,
  ShieldCheck,
  Clock,
  MessageSquare,
} from 'lucide-react';
import { COMPANY_CONFIG, hasDirectContactInfo } from '../config/company';
import { WALCO_SERVICES } from '../data/services';

interface ContactSectionProps {
  selectedService: string;
}

interface QuoteFormState {
  name: string;
  company: string;
  email: string;
  phone: string;
  service: string;
  message: string;
}

export function ContactSection({ selectedService }: ContactSectionProps) {
  const [form, setForm] = useState<QuoteFormState>({
    name: '',
    company: '',
    email: '',
    phone: '',
    service: selectedService || WALCO_SERVICES[0].title,
    message: '',
  });
  const [submitted, setSubmitted] = useState(false);

  useEffect(() => {
    if (selectedService) {
      setForm((prev) => ({ ...prev, service: selectedService }));
      setSubmitted(false);
    }
  }, [selectedService]);

  const directContactAvailable = hasDirectContactInfo();
  const { phoneDisplay, email, location, businessHours, whatsappDigits, registration } =
    COMPANY_CONFIG.contact;

  const handleSubmit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitted(true);
  };

  const buildWhatsappUrl = () => {
    if (!whatsappDigits) return '';
    const text = [
      `Olá, ${COMPANY_CONFIG.brandName}!`,
      `Nome: ${form.name}`,
      form.company ? `Empresa: ${form.company}` : '',
      `Serviço de interesse: ${form.service}`,
      `E-mail: ${form.email}`,
      form.phone ? `Telefone: ${form.phone}` : '',
      `Detalhes: ${form.message}`,
    ]
      .filter(Boolean)
      .join('\n');
    return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(text)}`;
  };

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
                  src="./brand/walco-logo-light.png"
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
              {submitted ? (
                <div className="py-8 text-center">
                  <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-walco-green-500/15 text-walco-green-600">
                    <CheckCircle2 className="h-8 w-8" />
                  </div>
                  <h3 className="mt-5 text-2xl font-bold text-walco-navy-900">
                    Solicitação registrada
                  </h3>
                  <p className="mx-auto mt-3 max-w-md text-sm leading-relaxed text-walco-graphite-600">
                    Obrigado, <strong className="text-walco-navy-900">{form.name}</strong>. Sua
                    solicitação referente a{' '}
                    <strong className="text-walco-navy-900">{form.service}</strong> foi preparada
                    com sucesso.
                  </p>

                  <div className="mt-7 flex flex-col items-center justify-center gap-3 sm:flex-row">
                    {whatsappDigits && (
                      <a
                        href={buildWhatsappUrl()}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-2 rounded-lg bg-walco-green-500 px-5 py-3 text-sm font-bold text-walco-navy-950 transition-colors hover:bg-walco-green-400"
                      >
                        <MessageSquare className="h-4 w-4" />
                        <span>Enviar via WhatsApp</span>
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        setSubmitted(false);
                        setForm((prev) => ({ ...prev, message: '' }));
                      }}
                      className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface"
                    >
                      Nova solicitação
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} className="space-y-5">
                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="walco-name"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        Nome completo *
                      </label>
                      <input
                        id="walco-name"
                        type="text"
                        required
                        value={form.name}
                        onChange={(e) => setForm({ ...form, name: e.target.value })}
                        placeholder="Seu nome"
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="walco-company"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        Empresa / Empreendimento
                      </label>
                      <input
                        id="walco-company"
                        type="text"
                        value={form.company}
                        onChange={(e) => setForm({ ...form, company: e.target.value })}
                        placeholder="Nome da empresa (opcional)"
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="walco-email"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        E-mail *
                      </label>
                      <input
                        id="walco-email"
                        type="email"
                        required
                        value={form.email}
                        onChange={(e) => setForm({ ...form, email: e.target.value })}
                        placeholder="seu@email.com"
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="walco-phone"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        Telefone / WhatsApp
                      </label>
                      <input
                        id="walco-phone"
                        type="tel"
                        value={form.phone}
                        onChange={(e) => setForm({ ...form, phone: e.target.value })}
                        placeholder="DDD + número"
                        className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label
                      htmlFor="walco-service"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Área de atuação *
                    </label>
                    <select
                      id="walco-service"
                      value={form.service}
                      onChange={(e) => setForm({ ...form, service: e.target.value })}
                      className="mt-2 w-full rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                    >
                      {WALCO_SERVICES.map((svc) => (
                        <option key={svc.id} value={svc.title}>
                          {svc.number} — {svc.title}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div>
                    <label
                      htmlFor="walco-message"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Descrição técnica da demanda *
                    </label>
                    <textarea
                      id="walco-message"
                      rows={4}
                      required
                      value={form.message}
                      onChange={(e) => setForm({ ...form, message: e.target.value })}
                      placeholder="Descreva brevemente o tipo de instalação, escopo ou objetivo energético..."
                      className="mt-2 w-full resize-none rounded-lg border border-slate-300 bg-white px-4 py-3 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                    />
                  </div>

                  <button
                    type="submit"
                    className="inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-walco-navy-900 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-walco-navy-800 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-walco-green-500 focus:ring-offset-2"
                  >
                    <span>Enviar Solicitação Técnica</span>
                    <Send className="h-4 w-4 text-walco-green-400" />
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </div>
    </section>
  );
}
