import { SEASONAL_MONTHS, type SeasonalMonthConfig } from './solarCities';

export type OverloadStatus = 'subdimensionado' | 'ideal' | 'limite_alto' | 'elevado';
export type RegulatoryClass = 'microgeracao' | 'minigeracao';

export interface SolarEquipmentDetails {
  modulePowerWp?: number | null;
  moduleQuantity?: number | null;
  inverterUnitKw?: number | null;
  inverterQuantity?: number | null;
}

export interface EquipmentTotalsResult {
  totalDcKwp: number | null;
  totalAcKw: number | null;
}

export function calculateEquipmentTotals(
  equipment: SolarEquipmentDetails
): EquipmentTotalsResult {
  const { modulePowerWp, moduleQuantity, inverterUnitKw, inverterQuantity } = equipment;

  const totalDcKwp =
    modulePowerWp && moduleQuantity && modulePowerWp > 0 && moduleQuantity > 0
      ? (modulePowerWp * moduleQuantity) / 1000
      : null;

  const totalAcKw =
    inverterUnitKw && inverterQuantity && inverterUnitKw > 0 && inverterQuantity > 0
      ? inverterUnitKw * inverterQuantity
      : null;

  return { totalDcKwp, totalAcKw };
}

export interface SolarCalculationInput {
  dcPowerKwp: number;
  acPowerKw: number;
  hsp: number;
  prPercent: number;
  tariffBrl: number;
}

export interface MonthlyGenerationPoint {
  monthIndex: number;
  shortLabel: string;
  fullLabel: string;
  factor: number;
  deltaPercent: number;
  season: SeasonalMonthConfig['season'];
  generationKwh: number;
  savingsBrl: number;
}

export interface SolarCalculationResult {
  isValid: boolean;
  overloadPercent: number;
  overloadStatus: OverloadStatus;
  overloadStatusLabel: string;
  clippingLossPercent: number;
  highOverloadAlert: boolean;
  netPrPercent: number;
  dailyKwh: number;
  monthlyKwh: number;
  annualKwh: number;
  monthlySavingsBrl: number;
  annualSavingsBrl: number;
  regulatoryClass: RegulatoryClass;
  regulatoryLabel: string;
  monthlySeries: MonthlyGenerationPoint[];
}

export const OVERLOAD_STATUS_META: Record<
  OverloadStatus,
  { label: string; description: string }
> = {
  subdimensionado: {
    label: 'Subdimensionado',
    description: 'Potência CC inferior à potência nominal CA do inversor.',
  },
  ideal: {
    label: 'Ideal',
    description: 'Faixa recomendada entre 0% e 40% de sobrecarga CC/CA.',
  },
  limite_alto: {
    label: 'Limite Alto',
    description: 'Sobrecarga entre 40% e 55%; atenção ao perfil térmico e clipping.',
  },
  elevado: {
    label: 'Overload Elevado (> 55%)',
    description: 'Perda elevada por saturação do inversor (clipping estimado em 5,0%).',
  },
};

export function getClippingLossPercent(overloadPercent: number): number {
  if (overloadPercent <= 25) return 0;
  if (overloadPercent <= 40) return 1.0;
  if (overloadPercent <= 55) return 2.5;
  return 5.0;
}

export function getOverloadStatus(overloadPercent: number): OverloadStatus {
  if (overloadPercent < 0) return 'subdimensionado';
  if (overloadPercent <= 40) return 'ideal';
  if (overloadPercent <= 55) return 'limite_alto';
  return 'elevado';
}

export function calculateSolarEstimate(input: SolarCalculationInput): SolarCalculationResult {
  const { dcPowerKwp, acPowerKw, hsp, prPercent, tariffBrl } = input;
  const safeTariff = Number.isFinite(tariffBrl) && tariffBrl >= 0 ? tariffBrl : 0;

  if (
    !Number.isFinite(dcPowerKwp) ||
    !Number.isFinite(acPowerKw) ||
    !Number.isFinite(hsp) ||
    !Number.isFinite(prPercent) ||
    dcPowerKwp <= 0 ||
    acPowerKw <= 0 ||
    hsp <= 0 ||
    prPercent <= 0
  ) {
    return {
      isValid: false,
      overloadPercent: 0,
      overloadStatus: 'ideal',
      overloadStatusLabel: OVERLOAD_STATUS_META.ideal.label,
      clippingLossPercent: 0,
      highOverloadAlert: false,
      netPrPercent: 0,
      dailyKwh: 0,
      monthlyKwh: 0,
      annualKwh: 0,
      monthlySavingsBrl: 0,
      annualSavingsBrl: 0,
      regulatoryClass: acPowerKw > 75 ? 'minigeracao' : 'microgeracao',
      regulatoryLabel:
        acPowerKw > 75 ? 'Minigeração Distribuída' : 'Microgeração Distribuída',
      monthlySeries: SEASONAL_MONTHS.map((m) => ({
        monthIndex: m.monthIndex,
        shortLabel: m.shortLabel,
        fullLabel: m.fullLabel,
        factor: m.factor,
        deltaPercent: Math.round((m.factor - 1) * 100),
        season: m.season,
        generationKwh: 0,
        savingsBrl: 0,
      })),
    };
  }

  const overloadPercent = ((dcPowerKwp / acPowerKw) - 1) * 100;
  const clippingLossPercent = getClippingLossPercent(overloadPercent);
  const overloadStatus = getOverloadStatus(overloadPercent);
  const highOverloadAlert = overloadPercent > 55;

  const netPrRatio = (prPercent / 100) * (1 - clippingLossPercent / 100);
  const netPrPercent = netPrRatio * 100;

  const dailyKwh = dcPowerKwp * hsp * netPrRatio;
  const monthlyKwh = dailyKwh * 30;
  const annualKwh = dailyKwh * 365;

  const monthlySavingsBrl = monthlyKwh * safeTariff;
  const annualSavingsBrl = annualKwh * safeTariff;

  const regulatoryClass: RegulatoryClass =
    acPowerKw <= 75 ? 'microgeracao' : 'minigeracao';
  const regulatoryLabel =
    regulatoryClass === 'microgeracao'
      ? 'Microgeração Distribuída'
      : 'Minigeração Distribuída';

  const monthlySeries: MonthlyGenerationPoint[] = SEASONAL_MONTHS.map((m) => {
    const generationKwh = monthlyKwh * m.factor;
    return {
      monthIndex: m.monthIndex,
      shortLabel: m.shortLabel,
      fullLabel: m.fullLabel,
      factor: m.factor,
      deltaPercent: Math.round((m.factor - 1) * 100),
      season: m.season,
      generationKwh,
      savingsBrl: generationKwh * safeTariff,
    };
  });

  return {
    isValid: true,
    overloadPercent,
    overloadStatus,
    overloadStatusLabel: OVERLOAD_STATUS_META[overloadStatus].label,
    clippingLossPercent,
    highOverloadAlert,
    netPrPercent,
    dailyKwh,
    monthlyKwh,
    annualKwh,
    monthlySavingsBrl,
    annualSavingsBrl,
    regulatoryClass,
    regulatoryLabel,
    monthlySeries,
  };
}

function formatNumberPtBr(value: number, decimals = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function formatCurrencyPtBr(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(value);
}

export function formatEquipmentSummary(equipment?: SolarEquipmentDetails): string {
  if (!equipment) return '';
  const parts: string[] = [];
  if (
    equipment.moduleQuantity &&
    equipment.modulePowerWp &&
    equipment.moduleQuantity > 0 &&
    equipment.modulePowerWp > 0
  ) {
    parts.push(`${equipment.moduleQuantity} módulos de ${equipment.modulePowerWp} Wp`);
  }
  if (
    equipment.inverterQuantity &&
    equipment.inverterUnitKw &&
    equipment.inverterQuantity > 0 &&
    equipment.inverterUnitKw > 0
  ) {
    parts.push(`${equipment.inverterQuantity} inversor(es) de ${equipment.inverterUnitKw} kW`);
  }
  return parts.join(' | ');
}

export interface WhatsappProposalParams {
  projectName?: string;
  clientName?: string;
  cityLabel: string;
  input: SolarCalculationInput;
  result: SolarCalculationResult;
  equipment?: SolarEquipmentDetails;
}

export function formatWhatsappProposalSummary({
  projectName,
  clientName,
  cityLabel,
  input,
  result,
  equipment,
}: WhatsappProposalParams): string {
  const equipmentLine = formatEquipmentSummary(equipment);
  const lines = [
    '*ESTIMATIVA DE GERAÇÃO SOLAR FOTOVOLTAICA — WALCO*',
    projectName?.trim() ? `Projeto: *${projectName.trim()}*` : '',
    clientName?.trim() ? `Cliente: ${clientName.trim()}` : '',
    `Localização: *${cityLabel}* (HSP: ${formatNumberPtBr(input.hsp, 2)} kWh/m²/dia)`,
    '',
    '*Dimensionamento Técnico:*',
    equipmentLine ? `• Equipamentos: ${equipmentLine}` : '',
    `• Potência Total dos Módulos (CC): *${formatNumberPtBr(input.dcPowerKwp, 2)} kWp*`,
    `• Potência Nominal do Inversor (CA): *${formatNumberPtBr(input.acPowerKw, 2)} kW*`,
    `• Overload CC/CA: *${formatNumberPtBr(result.overloadPercent, 1)}%* (${result.overloadStatusLabel})`,
    `• Perda adicional por Clipping: *${formatNumberPtBr(result.clippingLossPercent, 1)}%*`,
    `• PR Base: ${formatNumberPtBr(input.prPercent, 1)}% | PR Líquido Final: *${formatNumberPtBr(result.netPrPercent, 2)}%*`,
    `• Enquadramento (Lei 14.300): *${result.regulatoryLabel}*`,
    '',
    '*Estimativa de Geração:*',
    `• Média Diária: *${formatNumberPtBr(result.dailyKwh, 1)} kWh/dia*`,
    `• Média Mensal: *${formatNumberPtBr(result.monthlyKwh, 0)} kWh/mês*`,
    `• Total Anual: *${formatNumberPtBr(result.annualKwh, 0)} kWh/ano*`,
    '',
    '*Economia Financeira Estimada:*',
    `• Tarifa considerada: ${formatCurrencyPtBr(input.tariffBrl)}/kWh`,
    `• Economia Mensal Média: *${formatCurrencyPtBr(result.monthlySavingsBrl)}/mês*`,
    `• Economia Anual Estimada: *${formatCurrencyPtBr(result.annualSavingsBrl)}/ano*`,
    '',
    '_Walco Serviços de Energia Elétrica — Soluções em Energia_',
  ].filter((line, idx, arr) => {
    if (line !== '') return true;
    return idx > 0 && arr[idx - 1] !== '';
  });

  return lines.join('\n');
}
