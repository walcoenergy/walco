import type { SolarOrientation } from '../solar-calculator/solarCities';

export type ProposalCategory =
  | 'servicos_eletricos'
  | 'solar_bess'
  | 'projetos_laudos'
  | 'adequacao_rsd'
  | 'infraestrutura';

export type ProposalStatus = 'rascunho' | 'enviada' | 'aprovada' | 'revisao' | 'cancelada';

export type ProposalPricingMode = 'grouped' | 'itemized';

export type ProposalCoverTheme =
  | 'bess-solar'
  | 'solar-usina'
  | 'solar-telhado'
  | 'rsd-emergencia'
  | 'rsd-controlbox'
  | 'rsd-arranjo'
  | 'hero-engenharia'
  | 'engenharia-qgbt'
  | 'servicos-instalacao'
  | 'engenharia-projeto'
  | 'projetos-termografia'
  | 'projetos-memorial'
  | 'engenharia-infra'
  | 'infra-subestacao'
  | 'infra-eletrocalhas';

export type ProposalDiscountType = 'brl' | 'percent';

export type ProposalTemplateKey =
  | 'servicos_eletricos'
  | 'adequacao_rsd'
  | 'solar_bess'
  | 'projetos_laudos'
  | 'infraestrutura';

export interface ProposalClientInfo {
  name: string;
  contactName: string;
  document: string;
  phone: string;
  email: string;
  address: string;
}

export interface ProposalScopeItem {
  id: string;
  description: string;
  unit: string;
  quantity: string;
  included: boolean;
  unitPriceBrl: number;
  notes: string;
}

export interface ProposalExecutionInfo {
  estimatedTerm: string;
  expectedStart: string;
  siteLocation: string;
  conditions: string;
}

export interface ProposalInvestmentItem {
  id: string;
  description: string;
  quantity: string;
  valueBrl: number;
}

export interface ProposalPaymentInfo {
  condition: string;
  billingInfo: string;
  showFinancingNote: boolean;
}

export interface ProposalResponsibilitiesInfo {
  walco: string;
  client: string;
  exclusions: string;
}

export interface ProposalIssuerInfo {
  name: string;
  roleTitle: string;
  registration: string;
  companyRegistration: string;
  companyAddress: string;
}

export interface ProposalVisualOptions {
  includeCover: boolean;
  coverTheme: ProposalCoverTheme;
  includeMethodology: boolean;
  includeSolarAttachment: boolean;
  showAmountInWords: boolean;
}

export interface ProposalSolarAttachment {
  simulationId: string;
  projectName: string;
  cityKey?: string;
  cityLabel: string;
  hsp: number;
  orientation?: SolarOrientation;
  tiltDegrees?: number;
  dataSourceLabel?: string;
  dcPowerKwp: number;
  acPowerKw: number;
  modulePowerWp: number | null;
  moduleQuantity: number | null;
  inverterUnitKw: number | null;
  inverterQuantity: number | null;
  prPercent: number;
  tariffBrl: number;
  dailyKwh: number;
  monthlyKwh: number;
  annualKwh: number;
  monthlySavingsBrl: number;
  annualSavingsBrl: number;
  regulatoryClass: 'microgeracao' | 'minigeracao';
}

export interface ProposalDraft {
  id?: string;
  proposalNumber: string;
  title: string;
  subtitle: string;
  category: ProposalCategory;
  status: ProposalStatus;
  issueDate: string;
  validUntil: string;
  client: ProposalClientInfo;
  presentationText: string;
  scopeItems: ProposalScopeItem[];
  execution: ProposalExecutionInfo;
  pricingMode: ProposalPricingMode;
  investmentItems: ProposalInvestmentItem[];
  discountType: ProposalDiscountType;
  discountValue: number;
  payment: ProposalPaymentInfo;
  warrantyText: string;
  responsibilities: ProposalResponsibilitiesInfo;
  generalNotesText: string;
  issuer: ProposalIssuerInfo;
  closingMessage: string;
  options: ProposalVisualOptions;
  solarAttachment: ProposalSolarAttachment | null;
}

export interface ProposalPricedRow {
  description: string;
  quantity: string;
  unitPriceBrl?: number;
  valueBrl: number;
  note?: string;
}

export interface ProposalTotals {
  subtotalBrl: number;
  discountBrl: number;
  totalBrl: number;
  itemCount: number;
  pricedRows: ProposalPricedRow[];
}

export interface SavedCommercialProposal {
  id: string;
  user_id: string;
  proposal_number: string;
  title: string;
  category: ProposalCategory;
  status: ProposalStatus;
  client_name: string;
  client_contact: string | null;
  client_document: string | null;
  client_phone: string | null;
  client_email: string | null;
  client_address: string | null;
  issue_date: string;
  valid_until: string | null;
  pricing_mode: ProposalPricingMode;
  subtotal_brl: number;
  discount_brl: number;
  total_brl: number;
  payload: ProposalDraft;
  created_at: string;
  updated_at: string;
}
