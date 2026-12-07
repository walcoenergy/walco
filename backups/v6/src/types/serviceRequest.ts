export type RequestOrigin = 'site' | 'bio';

export type RequestFlowType = 'emergencial' | 'agendado' | 'projeto';

/**
 * Ciclo de vida padronizado para o futuro Mini ERP / SaaS de Ordens de Serviço da Walco.
 */
export type ServiceOrderStatus =
  | 'solicitado'
  | 'em_triagem'
  | 'orcamento_enviado'
  | 'aprovado'
  | 'em_execucao'
  | 'concluido'
  | 'cancelado';

export interface ServiceRequestCustomer {
  name: string;
  company?: string;
  phone?: string;
  email?: string;
  locationRef?: string;
}

export interface ServiceRequestDetails {
  serviceTitle: string;
  preferredDate?: string;
  preferredPeriod?: string;
  notes: string;
}

export interface ServiceRequestPayload {
  protocol: string;
  origin: RequestOrigin;
  flowType: RequestFlowType;
  status: ServiceOrderStatus;
  createdAt: string;
  customer: ServiceRequestCustomer;
  details: ServiceRequestDetails;
}

export interface LeadDispatchResult {
  payload: ServiceRequestPayload;
  whatsappUrl: string;
  emailDispatched: boolean;
  erpDispatched: boolean;
}
