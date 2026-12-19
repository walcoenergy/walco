import type { SolarOrientation } from '../solar-calculator/solarCities';
import type { PaybackConfig } from '../solar-calculator/solarPaybackMath';
import type { ProposalCostSheet } from './costEngineering/costTypes';

export type ProposalCategory =
  | 'servicos_eletricos'
  | 'solar_bess'
  | 'projetos_laudos'
  | 'adequacao_rsd'
  | 'infraestrutura';

export type KanbanStageColor =
  | 'sky'
  | 'indigo'
  | 'violet'
  | 'blue'
  | 'emerald'
  | 'teal'
  | 'cyan'
  | 'amber'
  | 'orange'
  | 'lime'
  | 'rose'
  | 'slate';

export type ProposalStatus = string;

export interface KanbanStageRecord {
  slug: string;
  title: string;
  color_token: KanbanStageColor;
  sort_order: number;
  is_loss_stage: boolean;
  is_active: boolean;
}

export interface ProposalChecklistItem {
  id: string;
  text: string;
  done: boolean;
  createdAt: string;
}

export interface ProposalActivityNote {
  id: string;
  authorId: string;
  authorName: string;
  text: string;
  createdAt: string;
  kind?: 'note' | 'stage_change';
}

export interface ProposalAssigneeOption {
  id: string;
  full_name: string;
  email: string;
  role: 'admin' | 'operador' | 'cliente';
}

export type ProposalPricingMode = 'grouped' | 'itemized';

export type ProposalCoverTheme =
  | 'bess-solar'
  | 'solar-usina'
  | 'solar-residencial'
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

export interface IssuerCompanySnapshot {
  id: string | null;
  brandName: string;
  legalName: string;
  slogan: string;
  cnpj: string;
  address: string;
  location: string;
  phoneDisplay: string;
  whatsappDigits: string;
  email: string;
  websiteUrl: string;
  logoLightUrl: string;
  logoDarkUrl: string;
  primaryColor: string;
  accentColor: string;
  proposalPrefix: string;
  defaultSignerName?: string;
  defaultSignerRole?: string;
  defaultSignerRegistration?: string;
}

export interface IssuerCompanyRecord {
  id: string;
  slug: string;
  brand_name: string;
  legal_name: string;
  slogan: string;
  cnpj: string;
  address: string;
  location: string;
  phone_display: string;
  whatsapp_digits: string;
  email: string;
  website_url: string;
  logo_light_url: string;
  logo_dark_url: string;
  primary_color: string;
  accent_color: string;
  proposal_prefix: string;
  next_proposal_seq?: number;
  default_signer_name?: string;
  default_signer_role?: string;
  default_signer_registration?: string;
  is_default: boolean;
  is_active: boolean;
  sort_order: number;
  created_at: string;
  updated_at: string;
}

export interface ProposalDraft {
  id?: string;
  proposalNumber: string;
  issuerCompanyId?: string | null;
  issuerSnapshot?: IssuerCompanySnapshot | null;
  title: string;
  subtitle: string;
  category: ProposalCategory;
  status: ProposalStatus;
  assignedTo?: string | null;
  clientUserId?: string | null;
  lossReason?: string | null;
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
  paybackConfig?: Partial<PaybackConfig>;
  /** Planilha interna de custos — NUNCA gravada em commercial_proposals.payload (vive em proposal_cost_sheets). */
  costSheet?: ProposalCostSheet | null;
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
  issuer_company_id: string | null;
  assigned_to: string | null;
  client_user_id?: string | null;
  stage_order: number;
  loss_reason: string | null;
  checklist: ProposalChecklistItem[];
  activity_notes: ProposalActivityNote[];
}
