import { useEffect, useState, type FormEvent } from 'react';
import { CheckCircle2, Loader2, MailCheck, MessageSquare, Send } from 'lucide-react';
import { WALCO_SERVICES } from '../data/services';
import { submitServiceRequest } from '../services/leadDispatcher';
import type { LeadDispatchResult, RequestOrigin } from '../types/serviceRequest';

interface ProjectQuoteFormProps {
  origin?: RequestOrigin;
  selectedService?: string;
  compact?: boolean;
  onSuccessDone?: () => void;
}

interface QuoteFormState {
  name: string;
  company: string;
  email: string;
  phone: string;
  service: string;
  message: string;
}

export function ProjectQuoteForm({
  origin = 'site',
  selectedService = '',
  compact = false,
  onSuccessDone,
}: ProjectQuoteFormProps) {
  const [form, setForm] = useState<QuoteFormState>({
    name: '',
    company: '',
    email: '',
    phone: '',
    service: selectedService || WALCO_SERVICES[0].title,
    message: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<LeadDispatchResult | null>(null);

  useEffect(() => {
    if (selectedService) {
      setForm((prev) => ({ ...prev, service: selectedService }));
      setResult(null);
    }
  }, [selectedService]);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const dispatchResult = await submitServiceRequest({
        origin,
        flowType: 'projeto',
        customer: {
          name: form.name.trim(),
          company: form.company.trim() || undefined,
          email: form.email.trim(),
          phone: form.phone.trim() || undefined,
        },
        details: {
          serviceTitle: form.service,
          notes: form.message.trim(),
        },
      });
      setResult(dispatchResult);
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    return (
      <div className="py-6 text-center">
        <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-walco-green-500/15 text-walco-green-600">
          <CheckCircle2 className="h-8 w-8" />
        </div>

        <div className="mt-4 inline-flex items-center gap-2 rounded-full border border-slate-200 bg-walco-surface px-3.5 py-1 text-xs font-bold tracking-wider text-walco-navy-900">
          <span>PROTOCOLO:</span>
          <span className="text-walco-green-700">{result.payload.protocol}</span>
        </div>

        <h3 className="mt-4 text-xl font-bold text-walco-navy-900 sm:text-2xl">
          Solicitação registrada
        </h3>

        <p className="mx-auto mt-2.5 max-w-md text-sm leading-relaxed text-walco-graphite-600">
          Obrigado, <strong className="text-walco-navy-900">{result.payload.customer.name}</strong>.
          Sua solicitação referente a{' '}
          <strong className="text-walco-navy-900">{result.payload.details.serviceTitle}</strong> foi
          preparada com sucesso.
        </p>

        {result.emailDispatched && (
          <p className="mt-3 inline-flex items-center gap-1.5 text-xs font-medium text-walco-green-700">
            <MailCheck className="h-4 w-4" />
            <span>Notificação enviada automaticamente por e-mail.</span>
          </p>
        )}

        <div className="mt-6 flex flex-col items-center justify-center gap-3 sm:flex-row">
          {result.whatsappUrl && (
            <a
              href={result.whatsappUrl}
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
              setResult(null);
              setForm((prev) => ({ ...prev, message: '' }));
              onSuccessDone?.();
            }}
            className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface"
          >
            {onSuccessDone ? 'Concluir e fechar' : 'Nova solicitação'}
          </button>
        </div>
      </div>
    );
  }

  const inputSpacing = compact ? 'py-2.5 px-3.5' : 'py-3 px-4';

  return (
    <form onSubmit={handleSubmit} className={compact ? 'space-y-4' : 'space-y-5'}>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`walco-name-${origin}`}
            className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
          >
            Nome completo *
          </label>
          <input
            id={`walco-name-${origin}`}
            type="text"
            required
            value={form.name}
            onChange={(e) => setForm({ ...form, name: e.target.value })}
            placeholder="Seu nome"
            className={`mt-1.5 w-full rounded-lg border border-slate-300 bg-white ${inputSpacing} text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none`}
          />
        </div>

        <div>
          <label
            htmlFor={`walco-company-${origin}`}
            className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
          >
            Empresa / Empreendimento
          </label>
          <input
            id={`walco-company-${origin}`}
            type="text"
            value={form.company}
            onChange={(e) => setForm({ ...form, company: e.target.value })}
            placeholder="Nome da empresa (opcional)"
            className={`mt-1.5 w-full rounded-lg border border-slate-300 bg-white ${inputSpacing} text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none`}
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label
            htmlFor={`walco-email-${origin}`}
            className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
          >
            E-mail *
          </label>
          <input
            id={`walco-email-${origin}`}
            type="email"
            required
            value={form.email}
            onChange={(e) => setForm({ ...form, email: e.target.value })}
            placeholder="seu@email.com"
            className={`mt-1.5 w-full rounded-lg border border-slate-300 bg-white ${inputSpacing} text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none`}
          />
        </div>

        <div>
          <label
            htmlFor={`walco-phone-${origin}`}
            className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
          >
            Telefone / WhatsApp *
          </label>
          <input
            id={`walco-phone-${origin}`}
            type="tel"
            required
            value={form.phone}
            onChange={(e) => setForm({ ...form, phone: e.target.value })}
            placeholder="(DDD) 9XXXX-XXXX"
            className={`mt-1.5 w-full rounded-lg border border-slate-300 bg-white ${inputSpacing} text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none`}
          />
        </div>
      </div>

      <div>
        <label
          htmlFor={`walco-service-${origin}`}
          className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
        >
          Serviço de interesse *
        </label>
        <select
          id={`walco-service-${origin}`}
          value={form.service}
          onChange={(e) => setForm({ ...form, service: e.target.value })}
          className={`mt-1.5 w-full rounded-lg border border-slate-300 bg-white ${inputSpacing} text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none`}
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
          htmlFor={`walco-message-${origin}`}
          className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
        >
          Descrição técnica da demanda *
        </label>
        <textarea
          id={`walco-message-${origin}`}
          rows={compact ? 3 : 4}
          required
          value={form.message}
          onChange={(e) => setForm({ ...form, message: e.target.value })}
          placeholder="Descreva brevemente o tipo de instalação, escopo ou objetivo energético..."
          className={`mt-1.5 w-full resize-none rounded-lg border border-slate-300 bg-white ${inputSpacing} text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none`}
        />
      </div>

      <button
        type="submit"
        disabled={submitting}
        className="inline-flex w-full items-center justify-center gap-2.5 rounded-lg bg-walco-navy-900 px-6 py-3.5 text-sm font-bold text-white shadow-sm transition-all hover:bg-walco-navy-800 hover:shadow-md focus:outline-none focus:ring-2 focus:ring-walco-green-500 focus:ring-offset-2 disabled:opacity-70"
      >
        {submitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
            <span>Processando solicitação...</span>
          </>
        ) : (
          <>
            <span>Enviar Solicitação de Orçamento</span>
            <Send className="h-4 w-4 text-walco-green-400" />
          </>
        )}
      </button>
    </form>
  );
}
