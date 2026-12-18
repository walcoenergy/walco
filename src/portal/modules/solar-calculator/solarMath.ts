import {
  CUSTOM_CITY_KEY,
  DAYS_IN_MONTH,
  SEASONAL_MONTHS,
  SOLAR_CITIES,
  SOLAR_ORIENTATIONS,
  type SeasonalMonthConfig,
  type SolarOrientation,
} from './solarCities';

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
  cityKey?: string;
  orientation?: SolarOrientation;
  tiltDegrees?: number;
  shadingLossPercent?: number;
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
  orientationFactor: number;
  tiltFactor: number;
  shadingLossPercent: number;
  dataSourceLabel: string;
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

export function getOrientationFactor(orientation?: SolarOrientation): number {
  if (!orientation) return 1.0;
  return SOLAR_ORIENTATIONS.find((o) => o.key === orientation)?.factor ?? 1.0;
}

export function getTiltFactor(tiltDegrees?: number, latitude?: number): number {
  if (tiltDegrees === undefined || tiltDegrees === null || !Number.isFinite(tiltDegrees)) {
    return 1.0;
  }
  const safeTilt = Math.max(0, Math.min(60, tiltDegrees));
  const optimalTilt = Math.min(28, Math.max(10, Math.abs(latitude ?? -16)));
  const diff = Math.abs(safeTilt - optimalTilt);
  const soilingPenalty = safeTilt < 5 ? 0.015 : 0;
  return Math.max(0.9, Math.min(1.01, 1 - diff * diff * 0.000095 - soilingPenalty));
}

export function calculateSolarEstimate(input: SolarCalculationInput): SolarCalculationResult {
  const {
    dcPowerKwp,
    acPowerKw,
    hsp,
    prPercent,
    tariffBrl,
    cityKey,
    orientation = 'norte',
    tiltDegrees,
    shadingLossPercent = 0,
  } = input;

  const safeTariff = Number.isFinite(tariffBrl) && tariffBrl >= 0 ? tariffBrl : 0;
  const safeShading = Number.isFinite(shadingLossPercent)
    ? Math.max(0, Math.min(50, shadingLossPercent))
    : 0;
  const cityObj =
    cityKey && cityKey !== CUSTOM_CITY_KEY
      ? SOLAR_CITIES.find((c) => c.key === cityKey) ?? null
      : null;

  const orientationFactor = getOrientationFactor(orientation);
  const tiltFactor = getTiltFactor(tiltDegrees, cityObj?.lat);
  const dataSourceLabel = cityObj
    ? 'Atlas Solar Brasileiro 2ª Ed. (INPE / CRESESB — 12 meses)'
    : 'HSP Manual + Curva Sazonal';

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
      orientationFactor,
      tiltFactor,
      shadingLossPercent: safeShading,
      dataSourceLabel,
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

  const overloadPercent = (dcPowerKwp / acPowerKw - 1) * 100;
  const clippingLossPercent = getClippingLossPercent(overloadPercent);
  const overloadStatus = getOverloadStatus(overloadPercent);
  const highOverloadAlert = overloadPercent > 55;

  const shadingFactor = Math.max(0.5, 1 - safeShading / 100);
  const effectivePrRatio =
    (prPercent / 100) *
    (1 - clippingLossPercent / 100) *
    orientationFactor *
    tiltFactor *
    shadingFactor;
  const netPrPercent = effectivePrRatio * 100;

  let monthlySeries: MonthlyGenerationPoint[];
  let dailyKwh: number;
  let monthlyKwh: number;
  let annualKwh: number;

  if (cityObj) {
    const hspRatio = cityObj.hsp > 0 ? hsp / cityObj.hsp : 1;
    const rawMonthly = SEASONAL_MONTHS.map((_m, idx) => {
      const monthHsp = cityObj.monthlyHsp[idx] * hspRatio;
      const days = DAYS_IN_MONTH[idx];
      return dcPowerKwp * monthHsp * days * effectivePrRatio;
    });

    annualKwh = rawMonthly.reduce((acc, v) => acc + v, 0);
    monthlyKwh = annualKwh / 12;
    dailyKwh = annualKwh / 365;

    monthlySeries = SEASONAL_MONTHS.map((m, idx) => {
      const generationKwh = rawMonthly[idx];
      const factor = monthlyKwh > 0 ? generationKwh / monthlyKwh : 1;
      const deltaPercent = Math.round((factor - 1) * 100);
      const season: SeasonalMonthConfig['season'] =
        deltaPercent >= 6 ? 'seco' : deltaPercent <= -6 ? 'chuvoso' : 'transicao';
      return {
        monthIndex: m.monthIndex,
        shortLabel: m.shortLabel,
        fullLabel: m.fullLabel,
        factor,
        deltaPercent,
        season,
        generationKwh,
        savingsBrl: generationKwh * safeTariff,
      };
    });
  } else {
    dailyKwh = dcPowerKwp * hsp * effectivePrRatio;
    monthlyKwh = dailyKwh * 30;
    annualKwh = dailyKwh * 365;

    monthlySeries = SEASONAL_MONTHS.map((m) => {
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
  }

  const monthlySavingsBrl = monthlyKwh * safeTariff;
  const annualSavingsBrl = annualKwh * safeTariff;

  const regulatoryClass: RegulatoryClass =
    acPowerKw <= 75 ? 'microgeracao' : 'minigeracao';
  const regulatoryLabel =
    regulatoryClass === 'microgeracao'
      ? 'Microgeração Distribuída'
      : 'Minigeração Distribuída';

  return {
    isValid: true,
    overloadPercent,
    overloadStatus,
    overloadStatusLabel: OVERLOAD_STATUS_META[overloadStatus].label,
    clippingLossPercent,
    highOverloadAlert,
    orientationFactor,
    tiltFactor,
    shadingLossPercent: safeShading,
    dataSourceLabel,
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
  brand?: {
    brandName: string;
    legalName: string;
    slogan?: string;
  };
  payback?: {
    investmentBrl: number;
    simplePaybackLabel: string;
    totalNetSavings25yBrl: number;
    roi25yPercent: number;
  };
}

export function formatWhatsappProposalSummary({
  projectName,
  clientName,
  cityLabel,
  input,
  result,
  equipment,
  brand,
  payback,
}: WhatsappProposalParams): string {
  const equipmentLine = formatEquipmentSummary(equipment);
  const orientLabel =
    SOLAR_ORIENTATIONS.find((o) => o.key === input.orientation)?.label ?? 'Norte (0°)';
  const tiltInfo =
    input.tiltDegrees !== undefined ? ` • Inclinação: ${input.tiltDegrees}°` : '';
  const brandUpper = (brand?.brandName || 'Walco').toUpperCase();
  const legalName = brand?.legalName || 'Walco Serviços de Energia Elétrica';
  const sloganText = brand ? brand.slogan?.trim() || '' : 'Soluções em Energia';
  const footerLine = sloganText ? `_${legalName} — ${sloganText}_` : `_${legalName}_`;

  const lines = [
    `*ESTIMATIVA DE GERAÇÃO SOLAR FOTOVOLTAICA — ${brandUpper}*`,
    projectName?.trim() ? `Projeto: *${projectName.trim()}*` : '',
    clientName?.trim() ? `Cliente: ${clientName.trim()}` : '',
    `Localização: *${cityLabel}* (HSP: ${formatNumberPtBr(input.hsp, 2)} kWh/m²/dia)`,
    `Base Solarimétrica: ${result.dataSourceLabel}`,
    `Orientação: ${orientLabel}${tiltInfo}`,
    '',
    '*Dimensionamento Técnico:*',
    equipmentLine ? `• Equipamentos: ${equipmentLine}` : '',
    `• Potência Total dos Módulos (CC): *${formatNumberPtBr(input.dcPowerKwp, 2)} kWp*`,
    `• Potência Nominal do Inversor (CA): *${formatNumberPtBr(input.acPowerKw, 2)} kW*`,
    `• Overload CC/CA: *${formatNumberPtBr(result.overloadPercent, 1)}%* (${result.overloadStatusLabel})`,
    `• Perda adicional por Clipping: *${formatNumberPtBr(result.clippingLossPercent, 1)}%*`,
    `• PR Base: ${formatNumberPtBr(input.prPercent, 1)}% | Eficiência Líquida Final: *${formatNumberPtBr(result.netPrPercent, 2)}%*`,
    `• Enquadramento (Lei 14.300): *${result.regulatoryLabel}*`,
    '',
    '*Estimativa de Geração:*',
    `• Média Diária: *${formatNumberPtBr(result.dailyKwh, 1)} kWh/dia*`,
    `• Média Mensal: *${formatNumberPtBr(result.monthlyKwh, 0)} kWh/mês*`,
    `• Total Anual: *${formatNumberPtBr(result.annualKwh, 0)} kWh/ano*`,
    '',
    '*Estimativa de Economia Financeira:*',
    `• Tarifa considerada: ${formatCurrencyPtBr(input.tariffBrl)}/kWh`,
    `• Economia Mensal Estimada: *${formatCurrencyPtBr(result.monthlySavingsBrl)}/mês*`,
    `• Economia Anual Estimada: *${formatCurrencyPtBr(result.annualSavingsBrl)}/ano*`,
    ...(payback && payback.investmentBrl > 0
      ? [
          '',
          '*Estimativa de Payback (25 Anos • Lei 14.300):*',
          `• Investimento Base: ${formatCurrencyPtBr(payback.investmentBrl)}`,
          `• Payback Simples Estimado: *${payback.simplePaybackLabel}*`,
          `• Economia Acumulada (25 anos): *${formatCurrencyPtBr(payback.totalNetSavings25yBrl)}* (ROI ${Math.round(payback.roi25yPercent)}%)`,
        ]
      : []),
    '',
    footerLine,
  ].filter((line, idx, arr) => {
    if (line !== '') return true;
    return idx > 0 && arr[idx - 1] !== '';
  });

  return lines.join('\n');
}
