import { supabase } from '../../lib/supabase';

export interface SolarPricingConfig {
  moduleWp: number;
  moduleName: string;
  modulePriceBrl: number;
  inverterPricePerKwBrl: number;
  structurePricePerModuleBrl: number;
  bosProtectionPricePerKwpBrl: number;
  laborPricePerModuleBrl: number;
  engineeringFixedBrl: number;
  marginAndTaxPercent: number;
}

export const DEFAULT_SOLAR_PRICING_CONFIG: SolarPricingConfig = {
  moduleWp: 585,
  moduleName: 'Módulo Fotovoltaico N-Type Monocristalino',
  modulePriceBrl: 620,
  inverterPricePerKwBrl: 650,
  structurePricePerModuleBrl: 145,
  bosProtectionPricePerKwpBrl: 260,
  laborPricePerModuleBrl: 180,
  engineeringFixedBrl: 1500,
  marginAndTaxPercent: 18,
};

const PRICING_STORAGE_KEY = 'walco_solar_pricing_config_v1';
const SPEC_PREFIX = 'walco_pricing_rule:';

type PricingRuleField = Exclude<keyof SolarPricingConfig, 'moduleName' | 'moduleWp'>;

interface CatalogRuleDef {
  field: PricingRuleField;
  specTag: string;
  itemType: 'modulo' | 'inversor' | 'equipamento' | 'servico';
  unit: string;
  defaultLabel: string;
}

const CATALOG_RULE_DEFS: CatalogRuleDef[] = [
  {
    field: 'modulePriceBrl',
    specTag: `${SPEC_PREFIX}modulePriceBrl`,
    itemType: 'modulo',
    unit: 'un',
    defaultLabel: DEFAULT_SOLAR_PRICING_CONFIG.moduleName,
  },
  {
    field: 'inverterPricePerKwBrl',
    specTag: `${SPEC_PREFIX}inverterPricePerKwBrl`,
    itemType: 'inversor',
    unit: 'kW',
    defaultLabel: 'Inversor Solar On-Grid (Referência por kW)',
  },
  {
    field: 'structurePricePerModuleBrl',
    specTag: `${SPEC_PREFIX}structurePricePerModuleBrl`,
    itemType: 'equipamento',
    unit: 'mod',
    defaultLabel: 'Estrutura de Fixação (Alumínio / Inox por módulo)',
  },
  {
    field: 'bosProtectionPricePerKwpBrl',
    specTag: `${SPEC_PREFIX}bosProtectionPricePerKwpBrl`,
    itemType: 'equipamento',
    unit: 'kWp',
    defaultLabel: 'String Box, DPS, Disjuntores e Cabeamento Solar',
  },
  {
    field: 'laborPricePerModuleBrl',
    specTag: `${SPEC_PREFIX}laborPricePerModuleBrl`,
    itemType: 'servico',
    unit: 'mod',
    defaultLabel: 'Mão de Obra Especializada de Instalação (por módulo)',
  },
  {
    field: 'engineeringFixedBrl',
    specTag: `${SPEC_PREFIX}engineeringFixedBrl`,
    itemType: 'servico',
    unit: 'serv',
    defaultLabel: 'Engenharia, Projeto Elétrico, ART e Homologação',
  },
  {
    field: 'marginAndTaxPercent',
    specTag: `${SPEC_PREFIX}marginAndTaxPercent`,
    itemType: 'servico',
    unit: '%',
    defaultLabel: 'Margem Comercial e Tributação Padrão (%)',
  },
];

function sanitizeConfig(raw: Partial<SolarPricingConfig> | null | undefined): SolarPricingConfig {
  const numOr = (val: unknown, fallback: number, min = 0) => {
    const n = Number(val);
    return Number.isFinite(n) && n >= min ? n : fallback;
  };
  return {
    moduleWp: numOr(raw?.moduleWp, DEFAULT_SOLAR_PRICING_CONFIG.moduleWp, 250),
    moduleName:
      typeof raw?.moduleName === 'string' && raw.moduleName.trim()
        ? raw.moduleName.trim()
        : DEFAULT_SOLAR_PRICING_CONFIG.moduleName,
    modulePriceBrl: numOr(raw?.modulePriceBrl, DEFAULT_SOLAR_PRICING_CONFIG.modulePriceBrl),
    inverterPricePerKwBrl: numOr(
      raw?.inverterPricePerKwBrl,
      DEFAULT_SOLAR_PRICING_CONFIG.inverterPricePerKwBrl
    ),
    structurePricePerModuleBrl: numOr(
      raw?.structurePricePerModuleBrl,
      DEFAULT_SOLAR_PRICING_CONFIG.structurePricePerModuleBrl
    ),
    bosProtectionPricePerKwpBrl: numOr(
      raw?.bosProtectionPricePerKwpBrl,
      DEFAULT_SOLAR_PRICING_CONFIG.bosProtectionPricePerKwpBrl
    ),
    laborPricePerModuleBrl: numOr(
      raw?.laborPricePerModuleBrl,
      DEFAULT_SOLAR_PRICING_CONFIG.laborPricePerModuleBrl
    ),
    engineeringFixedBrl: numOr(
      raw?.engineeringFixedBrl,
      DEFAULT_SOLAR_PRICING_CONFIG.engineeringFixedBrl
    ),
    marginAndTaxPercent: Math.min(
      80,
      numOr(raw?.marginAndTaxPercent, DEFAULT_SOLAR_PRICING_CONFIG.marginAndTaxPercent)
    ),
  };
}

export function readLocalSolarPricingConfig(): SolarPricingConfig {
  if (typeof window === 'undefined') return DEFAULT_SOLAR_PRICING_CONFIG;
  try {
    const raw = window.localStorage.getItem(PRICING_STORAGE_KEY);
    if (!raw) return DEFAULT_SOLAR_PRICING_CONFIG;
    return sanitizeConfig(JSON.parse(raw) as Partial<SolarPricingConfig>);
  } catch {
    return DEFAULT_SOLAR_PRICING_CONFIG;
  }
}

export function writeLocalSolarPricingConfig(config: SolarPricingConfig): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(PRICING_STORAGE_KEY, JSON.stringify(sanitizeConfig(config)));
  } catch {
    // Ignora falha de localStorage
  }
}

export async function loadSolarPricingConfig(): Promise<{
  config: SolarPricingConfig;
  source: 'supabase' | 'local';
  error: string | null;
}> {
  const localFallback = readLocalSolarPricingConfig();
  if (!supabase) {
    return { config: localFallback, source: 'local', error: null };
  }

  const { data, error } = await supabase
    .from('proposal_catalog_items')
    .select('specs, name, power_rating, default_price_brl')
    .like('specs', `${SPEC_PREFIX}%`)
    .eq('is_active', true);

  if (error) {
    return { config: localFallback, source: 'local', error: error.message };
  }

  if (!data || data.length === 0) {
    return { config: localFallback, source: 'local', error: null };
  }

  const merged: Partial<SolarPricingConfig> = { ...localFallback };
  for (const row of data) {
    const def = CATALOG_RULE_DEFS.find((d) => d.specTag === row.specs);
    if (!def) continue;
    const price = Number(row.default_price_brl);
    if (Number.isFinite(price) && price >= 0) {
      merged[def.field] = price;
    }
    if (def.field === 'modulePriceBrl') {
      if (row.name && String(row.name).trim()) {
        merged.moduleName = String(row.name).trim();
      }
      const wp = Number(row.power_rating);
      if (Number.isFinite(wp) && wp >= 250) {
        merged.moduleWp = wp;
      }
    }
  }

  const sanitized = sanitizeConfig(merged);
  writeLocalSolarPricingConfig(sanitized);
  return { config: sanitized, source: 'supabase', error: null };
}

export async function saveSolarPricingConfig(
  userId: string | undefined,
  rawConfig: SolarPricingConfig
): Promise<{ config: SolarPricingConfig; savedRemote: boolean; error: string | null }> {
  const config = sanitizeConfig(rawConfig);
  writeLocalSolarPricingConfig(config);

  if (!supabase || !userId) {
    return { config, savedRemote: false, error: null };
  }

  const { error: deleteErr } = await supabase
    .from('proposal_catalog_items')
    .delete()
    .like('specs', `${SPEC_PREFIX}%`);

  if (deleteErr) {
    return { config, savedRemote: false, error: deleteErr.message };
  }

  const rows = CATALOG_RULE_DEFS.map((def) => ({
    user_id: userId,
    item_type: def.itemType,
    name: def.field === 'modulePriceBrl' ? config.moduleName : def.defaultLabel,
    brand: 'Walco Padrão',
    unit: def.unit,
    power_rating: def.field === 'modulePriceBrl' ? config.moduleWp : null,
    default_price_brl: Number(config[def.field].toFixed(2)),
    specs: def.specTag,
    is_active: true,
  }));

  const { error: insertErr } = await supabase.from('proposal_catalog_items').insert(rows);
  if (insertErr) {
    return { config, savedRemote: false, error: insertErr.message };
  }

  return { config, savedRemote: true, error: null };
}
