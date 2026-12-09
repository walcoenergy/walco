import { useEffect, useState, type FormEvent } from 'react';
import {
  AlertTriangle,
  CalendarClock,
  CheckCircle2,
  Loader2,
  MailCheck,
  MessageSquare,
  Send,
  X,
  Zap,
} from 'lucide-react';
import { COMPANY_CONFIG } from '../config/company';
import {
  EMERGENCY_SITUATIONS,
  SCHEDULED_QUICK_SERVICES,
  SCHEDULE_PERIODS,
  type QuickAttendanceMode,
} from '../data/quickServices';
import { submitServiceRequest } from '../services/leadDispatcher';
import type { LeadDispatchResult, RequestOrigin } from '../types/serviceRequest';

interface QuickServiceModalProps {
  isOpen: boolean;
  initialMode: QuickAttendanceMode;
  origin?: RequestOrigin;
  onClose: () => void;
}

interface ModalFormState {
  name: string;
  phone: string;
  locationRef: string;
  scheduledItem: string;
  preferredDate: string;
  preferredPeriod: string;
  emergencyItem: string;
  notes: string;
}

export function QuickServiceModal({
  isOpen,
  initialMode,
  origin = 'site',
  onClose,
}: QuickServiceModalProps) {
  const [mode, setMode] = useState<QuickAttendanceMode>(initialMode);
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<LeadDispatchResult | null>(null);
  const [form, setForm] = useState<ModalFormState>({
    name: '',
    phone: '',
    locationRef: '',
    scheduledItem: SCHEDULED_QUICK_SERVICES[0],
    preferredDate: '',
    preferredPeriod: SCHEDULE_PERIODS[0],
    emergencyItem: EMERGENCY_SITUATIONS[0],
    notes: '',
  });

  useEffect(() => {
    if (isOpen) {
      setMode(initialMode);
      setResult(null);
    }
  }, [isOpen, initialMode]);

  useEffect(() => {
    if (!isOpen) return;

    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const isEmergency = mode === 'emergencial';

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const dispatchResult = await submitServiceRequest({
        origin,
        flowType: isEmergency ? 'emergencial' : 'agendado',
        customer: {
          name: form.name.trim(),
          phone: form.phone.trim(),
          locationRef: form.locationRef.trim(),
        },
        details: {
          serviceTitle: isEmergency ? form.emergencyItem : form.scheduledItem,
          preferredDate: isEmergency ? undefined : form.preferredDate,
          preferredPeriod: isEmergency ? undefined : form.preferredPeriod,
          notes: form.notes.trim(),
        },
      });
      setResult(dispatchResult);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-[70] flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-modal-title"
    >
      {/* Backdrop */}
      <div
        className="fixed inset-0 bg-walco-navy-950/80 backdrop-blur-sm transition-opacity"
        onClick={onClose}
        aria-hidden="true"
      />

      {/* Modal card */}
      <div className="relative z-10 max-h-[92vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl">
        {/* Dynamic top bar */}
        <div
          className={`h-1.5 w-full ${
            isEmergency
              ? 'bg-gradient-to-r from-amber-500 via-amber-400 to-walco-navy-900'
              : 'bg-gradient-to-r from-walco-navy-900 via-walco-navy-600 to-walco-green-500'
          }`}
        />

        <div className="p-6 sm:p-7">
          {/* Header */}
          <div className="flex items-start justify-between gap-4">
            <div>
              <span className="text-[11px] font-bold tracking-[0.18em] text-walco-graphite-600 uppercase">
                {COMPANY_CONFIG.commercialIdentity}
              </span>
              <h2
                id="quick-modal-title"
                className="mt-1 text-xl font-bold text-walco-navy-900 sm:text-2xl"
              >
                Solicitar Atendimento Rápido
              </h2>
            </div>

            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-200 p-2 text-slate-500 transition-colors hover:bg-slate-100 hover:text-walco-navy-900"
              aria-label="Fechar janela"
            >
              <X className="h-5 w-5" />
            </button>
          </div>

          {/* Mode selector tabs */}
          {!result && (
            <div className="mt-5">
              <p className="mb-2 text-xs font-semibold tracking-wide text-walco-graphite-600 uppercase">
                Defina o tipo de atendimento:
              </p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setMode('agendado')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    !isEmergency
                      ? 'border-walco-navy-900 bg-walco-navy-900 text-white shadow-sm'
                      : 'border-slate-200 bg-walco-surface text-walco-graphite-900 hover:border-slate-300'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      !isEmergency
                        ? 'bg-walco-green-500 text-walco-navy-950'
                        : 'bg-white text-walco-navy-900'
                    }`}
                  >
                    <CalendarClock className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold leading-tight">Agendamento Comum</div>
                    <div
                      className={`mt-0.5 text-[11px] ${
                        !isEmergency ? 'text-slate-300' : 'text-walco-graphite-600'
                      }`}
                    >
                      Serviços avulsos • Dia e turno
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => setMode('emergencial')}
                  className={`flex items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                    isEmergency
                      ? 'border-amber-500 bg-walco-navy-950 text-white shadow-sm ring-1 ring-amber-400/50'
                      : 'border-slate-200 bg-walco-surface text-walco-graphite-900 hover:border-amber-400/60'
                  }`}
                >
                  <div
                    className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${
                      isEmergency
                        ? 'bg-amber-400 text-walco-navy-950'
                        : 'bg-white text-amber-600'
                    }`}
                  >
                    <Zap className="h-5 w-5" />
                  </div>
                  <div>
                    <div className="text-sm font-bold leading-tight">Emergencial</div>
                    <div
                      className={`mt-0.5 text-[11px] ${
                        isEmergency ? 'text-amber-300' : 'text-walco-graphite-600'
                      }`}
                    >
                      Atendimento imediato • Urgente
                    </div>
                  </div>
                </button>
              </div>
            </div>
          )}

          {result ? (
            <div className="py-6 text-center">
              <div
                className={`mx-auto flex h-14 w-14 items-center justify-center rounded-full ${
                  isEmergency
                    ? 'bg-amber-500/15 text-amber-600'
                    : 'bg-walco-green-500/15 text-walco-green-600'
                }`}
              >
                <CheckCircle2 className="h-8 w-8" />
              </div>

              <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
                <span
                  className={`inline-block rounded-full px-3 py-1 text-[11px] font-bold tracking-wider uppercase ${
                    isEmergency
                      ? 'bg-amber-500/15 text-amber-700'
                      : 'bg-walco-green-500/15 text-walco-green-700'
                  }`}
                >
                  {isEmergency ? 'Chamado Emergencial Imediato' : 'Agendamento de Serviço Avulso'}
                </span>
                <span className="inline-block rounded-full border border-slate-200 bg-walco-surface px-3 py-1 text-[11px] font-bold tracking-wider text-walco-navy-900">
                  {result.payload.protocol}
                </span>
              </div>

              <h3 className="mt-3 text-xl font-bold text-walco-navy-900">
                Solicitação preparada com sucesso
              </h3>

              <p className="mx-auto mt-2 max-w-md text-sm leading-relaxed text-walco-graphite-600">
                {isEmergency ? (
                  <>
                    Recebemos os dados de urgência para{' '}
                    <strong className="text-walco-navy-900">
                      {result.payload.details.serviceTitle}
                    </strong>{' '}
                    em{' '}
                    <strong className="text-walco-navy-900">
                      {result.payload.customer.locationRef}
                    </strong>
                    .
                  </>
                ) : (
                  <>
                    Seu pedido de agendamento para{' '}
                    <strong className="text-walco-navy-900">
                      {result.payload.details.serviceTitle}
                    </strong>{' '}
                    foi registrado.
                  </>
                )}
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
                    className={`inline-flex items-center gap-2 rounded-lg px-5 py-3 text-sm font-bold text-walco-navy-950 transition-colors ${
                      isEmergency
                        ? 'bg-amber-400 hover:bg-amber-300'
                        : 'bg-walco-green-500 hover:bg-walco-green-400'
                    }`}
                  >
                    <MessageSquare className="h-4 w-4" />
                    <span>
                      {isEmergency ? 'Acionar via WhatsApp Agora' : 'Confirmar via WhatsApp'}
                    </span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={onClose}
                  className="rounded-lg border border-slate-300 px-5 py-3 text-sm font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface"
                >
                  Concluir e fechar
                </button>
              </div>
            </div>
          ) : (
            <form onSubmit={handleSubmit} className="mt-5 space-y-4">
              {/* Contextual notice bar */}
              {isEmergency ? (
                <div className="flex items-start gap-2.5 rounded-xl border border-amber-300/80 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                  <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                  <p>
                    <strong>Atendimento imediato:</strong> indicado para falta de energia, disjuntor
                    queimado ou falhas elétricas urgentes que não podem aguardar agendamento.
                  </p>
                </div>
              ) : (
                <div className="flex items-start gap-2.5 rounded-xl border border-slate-200 bg-walco-surface px-3.5 py-2.5 text-xs text-walco-graphite-600">
                  <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                  <p>
                    <strong>Serviço com agendamento prévio:</strong> escolha o serviço desejado e o
                    melhor dia/período para atendimento programado.
                  </p>
                </div>
              )}

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="qm-name"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    Seu nome *
                  </label>
                  <input
                    id="qm-name"
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Nome completo"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                  />
                </div>

                <div>
                  <label
                    htmlFor="qm-phone"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    Telefone / WhatsApp *
                  </label>
                  <input
                    id="qm-phone"
                    type="tel"
                    required
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="(DDD) 9XXXX-XXXX"
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                  />
                </div>
              </div>

              <div>
                <label
                  htmlFor="qm-location"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Bairro / Região do atendimento *
                </label>
                <input
                  id="qm-location"
                  type="text"
                  required
                  value={form.locationRef}
                  onChange={(e) => setForm({ ...form, locationRef: e.target.value })}
                  placeholder="Informe o bairro ou ponto de referência"
                  className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                />
              </div>

              {isEmergency ? (
                <div>
                  <label
                    htmlFor="qm-emergency-item"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    Qual é a emergência elétrica? *
                  </label>
                  <select
                    id="qm-emergency-item"
                    value={form.emergencyItem}
                    onChange={(e) => setForm({ ...form, emergencyItem: e.target.value })}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                  >
                    {EMERGENCY_SITUATIONS.map((item) => (
                      <option key={item} value={item}>
                        {item}
                      </option>
                    ))}
                  </select>
                </div>
              ) : (
                <>
                  <div>
                    <label
                      htmlFor="qm-scheduled-item"
                      className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                    >
                      Qual serviço avulso você precisa? *
                    </label>
                    <select
                      id="qm-scheduled-item"
                      value={form.scheduledItem}
                      onChange={(e) => setForm({ ...form, scheduledItem: e.target.value })}
                      className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                    >
                      {SCHEDULED_QUICK_SERVICES.map((item) => (
                        <option key={item} value={item}>
                          {item}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                    <div>
                      <label
                        htmlFor="qm-date"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        Data preferencial *
                      </label>
                      <input
                        id="qm-date"
                        type="date"
                        required
                        value={form.preferredDate}
                        onChange={(e) => setForm({ ...form, preferredDate: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      />
                    </div>

                    <div>
                      <label
                        htmlFor="qm-period"
                        className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                      >
                        Período *
                      </label>
                      <select
                        id="qm-period"
                        value={form.preferredPeriod}
                        onChange={(e) => setForm({ ...form, preferredPeriod: e.target.value })}
                        className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                      >
                        {SCHEDULE_PERIODS.map((period) => (
                          <option key={period} value={period}>
                            {period}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>
                </>
              )}

              <div>
                <label
                  htmlFor="qm-notes"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  {isEmergency ? 'Relato rápido do problema *' : 'Detalhes adicionais (opcional)'}
                </label>
                <textarea
                  id="qm-notes"
                  rows={2}
                  required={isEmergency}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  placeholder={
                    isEmergency
                      ? 'Ex.: Disjuntor principal desarmou e metade da residência ficou sem energia...'
                      : 'Ex.: Instalação de 2 tomadas 20A na cozinha e troca de luminária...'
                  }
                  className="mt-1.5 w-full resize-none rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-walco-graphite-900 placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex w-full items-center justify-center gap-2 rounded-lg px-6 py-3.5 text-sm font-bold shadow-sm transition-all focus:outline-none focus:ring-2 focus:ring-offset-2 disabled:opacity-70 ${
                  isEmergency
                    ? 'bg-amber-400 text-walco-navy-950 hover:bg-amber-300 focus:ring-amber-400'
                    : 'bg-walco-navy-900 text-white hover:bg-walco-navy-800 focus:ring-walco-green-500'
                }`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    <span>Processando...</span>
                  </>
                ) : (
                  <>
                    <span>
                      {isEmergency ? 'Solicitar Atendimento Imediato' : 'Confirmar Agendamento'}
                    </span>
                    <Send
                      className={`h-4 w-4 ${
                        isEmergency ? 'text-walco-navy-950' : 'text-walco-green-400'
                      }`}
                    />
                  </>
                )}
              </button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}
