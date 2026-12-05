import { COMPANY_CONFIG } from '../config/company';
import type {
  LeadDispatchResult,
  RequestFlowType,
  RequestOrigin,
  ServiceRequestCustomer,
  ServiceRequestDetails,
  ServiceRequestPayload,
} from '../types/serviceRequest';

const LOCAL_STORAGE_KEY = 'walco_service_requests_v1';

const FLOW_LABELS: Record<RequestFlowType, string> = {
  emergencial: 'ATENDIMENTO EMERGENCIAL IMEDIATO',
  agendado: 'AGENDAMENTO DE SERVIÇO AVULSO',
  projeto: 'ORÇAMENTO DE PROJETO & SOLUÇÕES',
};

/**
 * Gera um protocolo único legível para rastreamento no atendimento e futuro Mini ERP.
 * Formato: WLC-AAAAMMDD-XXXX
 */
export function generateWalcoProtocol(now = new Date()): string {
  const yyyy = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  for (let i = 0; i < 4; i++) {
    suffix += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `WLC-${yyyy}${mm}${dd}-${suffix}`;
}

/**
 * Constrói o link oficial do WhatsApp com mensagem estruturada e protocolo.
 */
export function buildWhatsappDispatchUrl(payload: ServiceRequestPayload): string {
  const { whatsappDigits } = COMPANY_CONFIG.contact;
  if (!whatsappDigits) return '';

  const header = `*[${FLOW_LABELS[payload.flowType]} — ${COMPANY_CONFIG.brandName.toUpperCase()}]*`;
  const lines = [
    header,
    `Protocolo: *${payload.protocol}*`,
    `Canal: ${payload.origin === 'bio' ? 'Link da Bio' : 'Site Oficial'}`,
    `Nome: ${payload.customer.name}`,
    payload.customer.company ? `Empresa: ${payload.customer.company}` : '',
    payload.customer.phone ? `Telefone: ${payload.customer.phone}` : '',
    payload.customer.email ? `E-mail: ${payload.customer.email}` : '',
    payload.customer.locationRef ? `Local / Bairro: ${payload.customer.locationRef}` : '',
    `Serviço / Ocorrência: ${payload.details.serviceTitle}`,
    payload.details.preferredDate ? `Data preferencial: ${payload.details.preferredDate}` : '',
    payload.details.preferredPeriod ? `Período: ${payload.details.preferredPeriod}` : '',
    payload.details.notes ? `Detalhes: ${payload.details.notes}` : '',
  ].filter(Boolean);

  return `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(lines.join('\n'))}`;
}

function persistLocalLeadHistory(payload: ServiceRequestPayload): void {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    const existing: ServiceRequestPayload[] = raw ? JSON.parse(raw) : [];
    const next = [payload, ...existing].slice(0, 25);
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Ignora silenciosamente caso o navegador restrinja localStorage
  }
}

async function dispatchEmailNotification(payload: ServiceRequestPayload): Promise<boolean> {
  const { emailEndpointUrl, notificationEmail } = COMPANY_CONFIG.integrations;
  const fallbackEmail = COMPANY_CONFIG.contact.email;
  const targetEmail = notificationEmail || fallbackEmail;

  const subjectPrefix =
    payload.flowType === 'emergencial'
      ? '[EMERGÊNCIA IMEDIATA]'
      : payload.flowType === 'agendado'
        ? '[AGENDAMENTO AVULSO]'
        : '[ORÇAMENTO TÉCNICO]';

  if (emailEndpointUrl) {
    const res = await fetch(emailEndpointUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        subject: `${subjectPrefix} ${payload.protocol} — ${payload.customer.name}`,
        ...payload,
      }),
    });
    return res.ok;
  }

  if (targetEmail) {
    const res = await fetch(`https://formsubmit.co/ajax/${encodeURIComponent(targetEmail)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({
        _subject: `${subjectPrefix} ${payload.protocol} — ${payload.customer.name}`,
        _template: 'table',
        _captcha: 'false',
        Protocolo: payload.protocol,
        Modalidade: FLOW_LABELS[payload.flowType],
        Origem: payload.origin === 'bio' ? 'Link da Bio (/bio)' : 'Site Institucional (/)',
        Cliente: payload.customer.name,
        Empresa: payload.customer.company || '—',
        Telefone: payload.customer.phone || '—',
        Email: payload.customer.email || '—',
        Local_Bairro: payload.customer.locationRef || '—',
        Servico: payload.details.serviceTitle,
        Data_Preferencial: payload.details.preferredDate || '—',
        Periodo: payload.details.preferredPeriod || '—',
        Detalhes: payload.details.notes || '—',
        Criado_Em: payload.createdAt,
      }),
    });
    return res.ok;
  }

  return false;
}

async function dispatchErpWebhook(payload: ServiceRequestPayload): Promise<boolean> {
  const { erpWebhookUrl } = COMPANY_CONFIG.integrations;
  if (!erpWebhookUrl) return false;

  const res = await fetch(erpWebhookUrl, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
    body: JSON.stringify(payload),
  });
  return res.ok;
}

export interface CreateServiceRequestInput {
  origin: RequestOrigin;
  flowType: RequestFlowType;
  customer: ServiceRequestCustomer;
  details: ServiceRequestDetails;
}

/**
 * Ponto único de submissão para todos os formulários do Site e do Link da Bio.
 * Executa em paralelo o disparo de E-mail + Webhook Mini ERP e prepara/aciona o WhatsApp.
 */
export async function submitServiceRequest(
  input: CreateServiceRequestInput
): Promise<LeadDispatchResult> {
  const now = new Date();
  const payload: ServiceRequestPayload = {
    protocol: generateWalcoProtocol(now),
    origin: input.origin,
    flowType: input.flowType,
    status: 'solicitado',
    createdAt: now.toISOString(),
    customer: input.customer,
    details: input.details,
  };

  persistLocalLeadHistory(payload);

  const whatsappUrl = buildWhatsappDispatchUrl(payload);

  // Abre o WhatsApp simultaneamente ao clique de envio caso configurado
  if (whatsappUrl && COMPANY_CONFIG.integrations.autoOpenWhatsappOnSubmit) {
    try {
      window.open(whatsappUrl, '_blank', 'noopener,noreferrer');
    } catch {
      // Mantém o botão na tela de sucesso caso o bloqueador de pop-ups intercepte
    }
  }

  const [emailOutcome, erpOutcome] = await Promise.allSettled([
    dispatchEmailNotification(payload),
    dispatchErpWebhook(payload),
  ]);

  return {
    payload,
    whatsappUrl,
    emailDispatched: emailOutcome.status === 'fulfilled' && emailOutcome.value,
    erpDispatched: erpOutcome.status === 'fulfilled' && erpOutcome.value,
  };
}
