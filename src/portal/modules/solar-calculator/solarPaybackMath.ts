export interface PaybackConfig {
  horizonYears?: number;
  startYear?: number;
  tariffEscalationPercent: number;
  panelDegradationPercent: number;
  simultaneousConsumptionPercent: number;
  fioBSharePercent: number;
  annualMaintenancePercent: number;
  discountRatePercent: number;
}

export const DEFAULT_PAYBACK_CONFIG: Required<PaybackConfig> = {
  horizonYears: 25,
  startYear: 2026,
  tariffEscalationPercent: 6.0,
  panelDegradationPercent: 0.5,
  simultaneousConsumptionPercent: 30,
  fioBSharePercent: 28,
  annualMaintenancePercent: 0.0,
  discountRatePercent: 10.0,
};

export interface PaybackCalculationInput {
  investmentBrl: number;
  year1AnnualKwh: number;
  tariffBrl: number;
  config?: Partial<PaybackConfig>;
}

export interface PaybackYearlyRow {
  yearIndex: number;
  calendarYear: number;
  generationKwh: number;
  tariffBrl: number;
  fioBPhasePercent: number;
  grossSavingsBrl: number;
  fioBCostBrl: number;
  maintenanceBrl: number;
  netCashFlowBrl: number;
  cumulativeCashFlowBrl: number;
  discountedCashFlowBrl: number;
  discountedCumulativeBrl: number;
  isPaybackYear: boolean;
}

export interface PaybackCalculationResult {
  isValid: boolean;
  investmentBrl: number;
  config: Required<PaybackConfig>;
  simplePaybackYears: number | null;
  simplePaybackLabel: string;
  discountedPaybackYears: number | null;
  discountedPaybackLabel: string;
  totalNetSavings25yBrl: number;
  netProfit25yBrl: number;
  roi25yPercent: number;
  npvBrl: number;
  irrPercent: number | null;
  year1NetSavingsBrl: number;
  yearlySeries: PaybackYearlyRow[];
}

/**
 * Escalonamento legal da TUSD Fio B sobre a energia injetada (Art. 27 da Lei 14.300/2022).
 */
export function getLei14300FioBPhasePercent(calendarYear: number): number {
  if (calendarYear <= 2023) return 15;
  if (calendarYear === 2024) return 30;
  if (calendarYear === 2025) return 45;
  if (calendarYear === 2026) return 60;
  if (calendarYear === 2027) return 75;
  return 90;
}

export function formatPaybackYearsLabel(years: number | null, horizonYears = 25): string {
  if (years === null || !Number.isFinite(years) || years < 0) {
    return `> ${horizonYears} anos`;
  }
  const totalMonths = Math.max(1, Math.round(years * 12));
  const wholeYears = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;

  if (wholeYears === 0) {
    return `${remMonths} ${remMonths === 1 ? 'mês' : 'meses'}`;
  }
  const yearLabel = `${wholeYears} ${wholeYears === 1 ? 'ano' : 'anos'}`;
  if (remMonths === 0) return yearLabel;
  const monthLabel = `${remMonths} ${remMonths === 1 ? 'mês' : 'meses'}`;
  return `${yearLabel} e ${monthLabel}`;
}

function computeIrrPercent(investmentBrl: number, cashFlows: number[]): number | null {
  const totalSum = cashFlows.reduce((acc, v) => acc + v, 0);
  if (investmentBrl <= 0 || totalSum <= investmentBrl) {
    return null;
  }

  const npvAt = (rate: number): number => {
    let npv = -investmentBrl;
    for (let i = 0; i < cashFlows.length; i++) {
      npv += cashFlows[i] / Math.pow(1 + rate, i + 1);
    }
    return npv;
  };

  let low = -0.5;
  let high = 5.0;
  const fLow = npvAt(low);
  const fHigh = npvAt(high);

  if (!Number.isFinite(fLow) || !Number.isFinite(fHigh) || fLow * fHigh > 0) {
    return null;
  }

  for (let iter = 0; iter < 60; iter++) {
    const mid = (low + high) / 2;
    const fMid = npvAt(mid);
    if (fMid > 0) {
      low = mid;
    } else {
      high = mid;
    }
  }

  const irr = ((low + high) / 2) * 100;
  return Number.isFinite(irr) ? irr : null;
}

function clampFinite(value: unknown, fallback: number, min: number, max: number): number {
  const num = Number(value);
  const safe = Number.isFinite(num) ? num : fallback;
  return Math.max(min, Math.min(max, safe));
}

/**
 * Calcula a estimativa financeira em 25 anos (Payback Simples, Descontado, ROI, TIR e VPL)
 * aplicando reajuste anual de tarifa, degradação dos módulos, O&M opcional e Fio B (Lei 14.300).
 */
export function calculateSolarPayback(input: PaybackCalculationInput): PaybackCalculationResult {
  const dynamicStartYear = Math.max(2025, new Date().getFullYear());
  const rawCfg = input.config ?? {};
  const rawStartYear = Number(rawCfg.startYear);

  const config: Required<PaybackConfig> = {
    horizonYears: Math.round(
      clampFinite(rawCfg.horizonYears, DEFAULT_PAYBACK_CONFIG.horizonYears, 1, 30)
    ),
    startYear: Math.max(
      2025,
      Math.round(Number.isFinite(rawStartYear) ? rawStartYear : dynamicStartYear)
    ),
    tariffEscalationPercent: clampFinite(
      rawCfg.tariffEscalationPercent,
      DEFAULT_PAYBACK_CONFIG.tariffEscalationPercent,
      0,
      30
    ),
    panelDegradationPercent: clampFinite(
      rawCfg.panelDegradationPercent,
      DEFAULT_PAYBACK_CONFIG.panelDegradationPercent,
      0,
      5
    ),
    simultaneousConsumptionPercent: clampFinite(
      rawCfg.simultaneousConsumptionPercent,
      DEFAULT_PAYBACK_CONFIG.simultaneousConsumptionPercent,
      0,
      100
    ),
    fioBSharePercent: clampFinite(
      rawCfg.fioBSharePercent,
      DEFAULT_PAYBACK_CONFIG.fioBSharePercent,
      0,
      100
    ),
    annualMaintenancePercent: clampFinite(
      rawCfg.annualMaintenancePercent,
      DEFAULT_PAYBACK_CONFIG.annualMaintenancePercent,
      0,
      10
    ),
    discountRatePercent: clampFinite(
      rawCfg.discountRatePercent,
      DEFAULT_PAYBACK_CONFIG.discountRatePercent,
      0,
      40
    ),
  };

  const investmentBrl = Number(input.investmentBrl) || 0;
  const year1AnnualKwh = Number(input.year1AnnualKwh) || 0;
  const tariffBrl = Number(input.tariffBrl) || 0;

  if (investmentBrl <= 0 || year1AnnualKwh <= 0 || tariffBrl <= 0) {
    return {
      isValid: false,
      investmentBrl: Math.max(0, investmentBrl),
      config,
      simplePaybackYears: null,
      simplePaybackLabel: formatPaybackYearsLabel(null, config.horizonYears),
      discountedPaybackYears: null,
      discountedPaybackLabel: formatPaybackYearsLabel(null, config.horizonYears),
      totalNetSavings25yBrl: 0,
      netProfit25yBrl: 0,
      roi25yPercent: 0,
      npvBrl: 0,
      irrPercent: null,
      year1NetSavingsBrl: 0,
      yearlySeries: [],
    };
  }

  const injectedFraction = Math.max(0, Math.min(1, 1 - config.simultaneousConsumptionPercent / 100));
  const yearlySeries: PaybackYearlyRow[] = [];
  const netFlows: number[] = [];

  let cumSimple = -investmentBrl;
  let cumDiscounted = -investmentBrl;
  let simplePaybackYears: number | null = null;
  let discountedPaybackYears: number | null = null;
  let totalNetSavings = 0;
  let totalDiscountedSavings = 0;

  for (let t = 1; t <= config.horizonYears; t++) {
    const calendarYear = config.startYear + (t - 1);
    const generationKwh =
      year1AnnualKwh * Math.pow(1 - config.panelDegradationPercent / 100, t - 1);
    const tariffYear = tariffBrl * Math.pow(1 + config.tariffEscalationPercent / 100, t - 1);
    const grossSavingsBrl = generationKwh * tariffYear;
    const fioBPhasePercent = getLei14300FioBPhasePercent(calendarYear);
    const fioBCostBrl =
      grossSavingsBrl * injectedFraction * (config.fioBSharePercent / 100) * (fioBPhasePercent / 100);
    const maintenanceBrl =
      config.annualMaintenancePercent > 0
        ? investmentBrl *
          (config.annualMaintenancePercent / 100) *
          Math.pow(1 + config.tariffEscalationPercent / 100, t - 1)
        : 0;
    const netCashFlowBrl = Math.max(0, grossSavingsBrl - fioBCostBrl - maintenanceBrl);

    const prevSimple = cumSimple;
    cumSimple += netCashFlowBrl;
    let isPaybackYear = false;
    if (simplePaybackYears === null && cumSimple >= 0 && netCashFlowBrl > 0) {
      simplePaybackYears = t - 1 + Math.abs(prevSimple) / netCashFlowBrl;
      isPaybackYear = true;
    }

    const discountedCashFlowBrl =
      netCashFlowBrl / Math.pow(1 + config.discountRatePercent / 100, t);
    const prevDisc = cumDiscounted;
    cumDiscounted += discountedCashFlowBrl;
    if (discountedPaybackYears === null && cumDiscounted >= 0 && discountedCashFlowBrl > 0) {
      discountedPaybackYears = t - 1 + Math.abs(prevDisc) / discountedCashFlowBrl;
    }

    totalNetSavings += netCashFlowBrl;
    totalDiscountedSavings += discountedCashFlowBrl;
    netFlows.push(netCashFlowBrl);

    yearlySeries.push({
      yearIndex: t,
      calendarYear,
      generationKwh,
      tariffBrl: tariffYear,
      fioBPhasePercent,
      grossSavingsBrl,
      fioBCostBrl,
      maintenanceBrl,
      netCashFlowBrl,
      cumulativeCashFlowBrl: cumSimple,
      discountedCashFlowBrl,
      discountedCumulativeBrl: cumDiscounted,
      isPaybackYear,
    });
  }

  const netProfit25yBrl = totalNetSavings - investmentBrl;
  const roi25yPercent = (netProfit25yBrl / investmentBrl) * 100;
  const npvBrl = totalDiscountedSavings - investmentBrl;
  const irrPercent = computeIrrPercent(investmentBrl, netFlows);

  return {
    isValid: true,
    investmentBrl,
    config,
    simplePaybackYears,
    simplePaybackLabel: formatPaybackYearsLabel(simplePaybackYears, config.horizonYears),
    discountedPaybackYears,
    discountedPaybackLabel: formatPaybackYearsLabel(discountedPaybackYears, config.horizonYears),
    totalNetSavings25yBrl: totalNetSavings,
    netProfit25yBrl,
    roi25yPercent,
    npvBrl,
    irrPercent,
    year1NetSavingsBrl: yearlySeries[0]?.netCashFlowBrl ?? 0,
    yearlySeries,
  };
}
