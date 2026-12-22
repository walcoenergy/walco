export type GridType = 'mono_220' | 'bi_220' | 'tri_220' | 'tri_380';

export type ConduitMaterial = 'pvc_rigido' | 'copex' | 'zincado' | 'galvanizado';

export type CableInsulationType = 'hepr_90' | 'pvc_70';

export type CableInstallMethod = 'B1' | 'D' | 'E_F';

export type NeutralSizingMode = 'auto_nbr' | 'full' | 'none';

export type CatalogCategory =
  | 'cabo_ca'
  | 'cabo_cc'
  | 'disjuntor_ca'
  | 'dps'
  | 'quadro'
  | 'eletroduto'
  | 'string_box'
  | 'conector'
  | 'mao_de_obra'
  | 'rateio'
  | 'parametro'
  | 'insumo_geral';

export type CostFinancialRegime = 'mo_only' | 'insumos_mo' | 'turnkey';

export type KitPricingMode = 'fechado' | 'itemizado';

export type ClientPresentationMode = 'faturamento_direto' | 'tres_blocos' | 'turnkey';

export type ProposalDocumentType =
  | 'orcamento_fornecedor'
  | 'datasheet'
  | 'fatura'
  | 'levantamento'
  | 'outro';

export interface CatalogItem {
  id: string;
  category: CatalogCategory;
  item_key: string;
  name: string;
  unit: string;
  spec: Record<string, unknown>;
  price_brl: number;
  supplier: string;
  price_reviewed_at: string | null;
  ai_suggested_price_brl?: number | null;
  ai_suggested_source?: string | null;
  ai_suggested_url?: string | null;
  ai_suggested_brand?: string | null;
  ai_suggested_at?: string | null;
  ai_confidence?: string | null;
  ai_notes?: string | null;
  last_ai_updated_at?: string | null;
  is_active: boolean;
  sort_order: number;
  updated_by?: string | null;
  created_at?: string;
  updated_at?: string;
}

export interface CostLine {
  id: string;
  description: string;
  unit: string;
  quantity: number;
  unitPriceBrl: number;
  originalUnitPriceBrl?: number;
  catalogKey?: string;
  source: 'auto' | 'manual';
  priceMissing?: boolean;
  note?: string;
}

export interface CostInverter {
  id: string;
  label: string;
  quantity: number;
  acPowerKw: number;
  maxAcCurrentA: number | null;
  recommendedCableMm2: number | null;
  recommendedBreakerA: number | null;
  mpptCount: number;
}

export interface CostElectricalConfig {
  grid: GridType;
  inverters: CostInverter[];
  inverterToQdcM: number;
  qdcToConnectionM: number;
  conduitMaterial: ConduitMaterial;
  cableInsulation?: CableInsulationType;
  installMethod?: CableInstallMethod;
  neutralMode?: NeutralSizingMode;
  maxSingleCableMm2?: number;
  includeGeneralBreaker: boolean | null; // null = auto (> 1 unidade)
  includeDcStringBox: boolean;
  voltageDropMaxPct: number;
  cableWastePct: number;
  conduitAccessoriesPct: number;
}

export interface ProposalCostSheet {
  version: 1;
  kit: {
    supplier: string;
    description: string;
    priceBrl: number;
    pricingMode?: KitPricingMode;
    includeKwpDivision?: boolean;
    customKwp?: number | null;
    moduleWp: number;
    moduleQuantity: number;
    items: CostLine[];
  };
  electrical: CostElectricalConfig;
  insumos: CostLine[];
  labor: {
    direct: CostLine[];
    indirect: CostLine[];
  };
  financial: {
    contingencyPct: number;
    bdiPct: number;
    taxPct: number;
    regime: CostFinancialRegime;
  };
  clientPresentation: ClientPresentationMode;
  sizingWarnings: string[];
  updatedAt: string;
}

export interface ProposalDocumentRecord {
  id: string;
  proposal_id: string;
  uploaded_by: string | null;
  doc_type: ProposalDocumentType;
  file_name: string;
  storage_path: string;
  mime_type: string;
  size_bytes: number;
  created_at: string;
}

export interface CircuitSizingSummary {
  label: string;
  quantity: number;
  lengthM: number;
  currentA: number;
  ib: number;
  breakerA: number;
  breakerPoles: number;
  phaseMm2: number;
  parallelPerPhase?: number;
  neutralMm2?: number;
  peMm2: number;
  voltageDropPct: number;
  conduitSize: string;
  conduitRuns: number;
  warnings: string[];
}

export interface CostSheetTotals {
  kitTotal: number;
  insumosTotal: number;
  laborDirect: number;
  laborIndirect: number;
  laborSubtotal: number;
  materialDirect: number;
  markupBase: number;
  contingency: number;
  salePrice: number;
  taxBrl: number;
  bdiBrl: number;
  grandTotal: number;
  perKwp: number;
  warnings: string[];
  blocks: {
    kit: number;
    infra: number;
    services: number;
  };
}
