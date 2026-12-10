import { supabase } from '../../lib/supabase';
import type {
  RegulatoryClass,
  SolarCalculationInput,
  SolarCalculationResult,
  SolarEquipmentDetails,
} from './solarMath';

export interface SolarSimulationRecord {
  id: string;
  user_id: string;
  project_name: string;
  client_name: string | null;
  city_key: string;
  city_label: string;
  is_custom_hsp: boolean;
  hsp: number;
  dc_power_kwp: number;
  ac_power_kw: number;
  module_power_wp: number | null;
  module_quantity: number | null;
  inverter_unit_kw: number | null;
  inverter_quantity: number | null;
  pr_percent: number;
  tariff_brl: number;
  overload_percent: number;
  clipping_loss_percent: number;
  net_pr_percent: number;
  daily_kwh: number;
  monthly_kwh: number;
  annual_kwh: number;
  monthly_savings_brl: number;
  annual_savings_brl: number;
  regulatory_class: RegulatoryClass;
  created_at: string;
}

const PREVIEW_STORAGE_KEY = 'walco_solar_simulations_preview_v1';

function readPreviewStorage(): SolarSimulationRecord[] {
  try {
    const raw = window.localStorage.getItem(PREVIEW_STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SolarSimulationRecord[]) : [];
  } catch {
    return [];
  }
}

function writePreviewStorage(items: SolarSimulationRecord[]): void {
  try {
    window.localStorage.setItem(PREVIEW_STORAGE_KEY, JSON.stringify(items.slice(0, 30)));
  } catch {
    // Ignora caso localStorage esteja restrito
  }
}

export async function listSolarSimulations(
  previewMode: boolean
): Promise<{ data: SolarSimulationRecord[]; error: string | null }> {
  if (previewMode || !supabase) {
    return { data: readPreviewStorage(), error: null };
  }

  const { data, error } = await supabase
    .from('solar_simulations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30);

  if (error) {
    return { data: [], error: error.message };
  }

  return { data: (data ?? []) as SolarSimulationRecord[], error: null };
}

export interface SaveSolarSimulationParams {
  previewMode: boolean;
  userId: string;
  projectName: string;
  clientName?: string;
  cityKey: string;
  cityLabel: string;
  isCustomHsp: boolean;
  input: SolarCalculationInput;
  equipment?: SolarEquipmentDetails;
  result: SolarCalculationResult;
}

export async function saveSolarSimulation(
  params: SaveSolarSimulationParams
): Promise<{ item: SolarSimulationRecord | null; error: string | null }> {
  const eq = params.equipment;
  const rowPayload = {
    user_id: params.userId,
    project_name: params.projectName.trim(),
    client_name: params.clientName?.trim() || null,
    city_key: params.cityKey,
    city_label: params.cityLabel,
    is_custom_hsp: params.isCustomHsp,
    hsp: Number(params.input.hsp.toFixed(2)),
    dc_power_kwp: Number(params.input.dcPowerKwp.toFixed(2)),
    ac_power_kw: Number(params.input.acPowerKw.toFixed(2)),
    module_power_wp:
      eq?.modulePowerWp && eq.modulePowerWp > 0 ? Number(eq.modulePowerWp.toFixed(2)) : null,
    module_quantity:
      eq?.moduleQuantity && eq.moduleQuantity > 0 ? Math.round(eq.moduleQuantity) : null,
    inverter_unit_kw:
      eq?.inverterUnitKw && eq.inverterUnitKw > 0 ? Number(eq.inverterUnitKw.toFixed(2)) : null,
    inverter_quantity:
      eq?.inverterQuantity && eq.inverterQuantity > 0 ? Math.round(eq.inverterQuantity) : null,
    pr_percent: Number(params.input.prPercent.toFixed(2)),
    tariff_brl: Number(params.input.tariffBrl.toFixed(4)),
    overload_percent: Number(params.result.overloadPercent.toFixed(2)),
    clipping_loss_percent: Number(params.result.clippingLossPercent.toFixed(2)),
    net_pr_percent: Number(params.result.netPrPercent.toFixed(2)),
    daily_kwh: Number(params.result.dailyKwh.toFixed(2)),
    monthly_kwh: Number(params.result.monthlyKwh.toFixed(2)),
    annual_kwh: Number(params.result.annualKwh.toFixed(2)),
    monthly_savings_brl: Number(params.result.monthlySavingsBrl.toFixed(2)),
    annual_savings_brl: Number(params.result.annualSavingsBrl.toFixed(2)),
    regulatory_class: params.result.regulatoryClass,
  };

  if (params.previewMode || !supabase) {
    const created: SolarSimulationRecord = {
      ...rowPayload,
      id: `preview-${Date.now()}`,
      created_at: new Date().toISOString(),
    };
    const next = [created, ...readPreviewStorage()];
    writePreviewStorage(next);
    return { item: created, error: null };
  }

  const { data, error } = await supabase
    .from('solar_simulations')
    .insert(rowPayload)
    .select('*')
    .single<SolarSimulationRecord>();

  if (error) {
    return { item: null, error: error.message };
  }

  return { item: data, error: null };
}

export async function deleteSolarSimulation(
  previewMode: boolean,
  id: string
): Promise<{ error: string | null }> {
  if (previewMode || !supabase) {
    const next = readPreviewStorage().filter((item) => item.id !== id);
    writePreviewStorage(next);
    return { error: null };
  }

  const { error } = await supabase.from('solar_simulations').delete().eq('id', id);
  return { error: error?.message ?? null };
}
