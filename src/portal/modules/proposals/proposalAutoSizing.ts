import {
  SOLAR_CITIES,
  type SolarOrientation,
} from '../solar-calculator/solarCities';
import {
  calculateSolarEstimate,
  getOrientationFactor,
  getTiltFactor,
  type SolarCalculationResult,
} from '../solar-calculator/solarMath';
import type { SolarPricingConfig } from './proposalPricingService';
import type {
  ProposalInvestmentItem,
  ProposalScopeItem,
  ProposalSolarAttachment,
} from './proposalTypes';

export type ConnectionPhase = 'monofasico' | 'bifasico' | 'trifasico';

export const CONNECTION_PHASE_LABELS: Record<ConnectionPhase, string> = {
  monofasico: 'Monofásico (mín. 30 kWh)',
  bifasico: 'Bifásico (mín. 50 kWh)',
  trifasico: 'Trifásico (mín. 100 kWh)',
};

export const AVAILABILITY_KWH: Record<ConnectionPhase, number> = {
  monofasico: 30,
  bifasico: 50,
  trifasico: 100,
};

export const STANDARD_INVERTER_POWERS_KW = [
  3, 4, 5, 6, 8, 10, 12, 15, 20, 25, 30, 36, 40, 50, 60, 75,
];

export interface InverterSelectionResult {
  unitKw: number;
  quantity: number;
  totalAcKw: number;
}

/**
 * Seleciona inversor(es) comerciais buscando sobrecarga ideal CC/CA entre 15% e 35% (máx. 45%).
 */
export function selectOptimalInverters(dcPowerKwp: number): InverterSelectionResult {
  if (!Number.isFinite(dcPowerKwp) || dcPowerKwp <= 0) {
    return { unitKw: 5, quantity: 1, totalAcKw: 5 };
  }

  // Para sistemas até ~105 kWp: 1 inversor padrão com overload ideal
  if (dcPowerKwp <= 105) {
    const targetAcIdeal = dcPowerKwp / 1.24; // ~24% de overload como centro ótimo
    let bestKw = STANDARD_INVERTER_POWERS_KW[STANDARD_INVERTER_POWERS_KW.length - 1];
    let bestScore = Number.POSITIVE_INFINITY;

    for (const kw of STANDARD_INVERTER_POWERS_KW) {
      const ratio = dcPowerKwp / kw;
      if (ratio > 1.45) continue; // Evita clipping excessivo
      const dist = Math.abs(kw - targetAcIdeal);
      if (dist < bestScore) {
        bestScore = dist;
        bestKw = kw;
      }
    }

    return { unitKw: bestKw, quantity: 1, totalAcKw: bestKw };
  }

  // Sistemas de minigeração > 105 kWp: combina múltiplos inversores de 50, 60 ou 75 kW
  const candidates = [50, 60, 75];
  let best: InverterSelectionResult = { unitKw: 75, quantity: 2, totalAcKw: 150 };
  let bestDiff = Number.POSITIVE_INFINITY;

  for (const unitKw of candidates) {
    const qty = Math.max(2, Math.ceil(dcPowerKwp / (unitKw * 1.35)));
    const totalAcKw = unitKw * qty;
    const ratio = dcPowerKwp / totalAcKw;
    const targetDiff = Math.abs(ratio - 1.24);
    if (ratio <= 1.45 && targetDiff < bestDiff) {
      bestDiff = targetDiff;
      best = { unitKw, quantity: qty, totalAcKw };
    }
  }

  return best;
}

export interface AutoSolarBudgetInput {
  monthlyConsumptionKwh: number;
  connectionPhase: ConnectionPhase;
  subtractAvailabilityCost: boolean;
  cityKey: string;
  customHsp?: number;
  orientation: SolarOrientation;
  tiltDegrees: number;
  prPercent: number;
  tariffBrl: number;
  pricing: SolarPricingConfig;
}

export interface AutoSolarBudgetResult {
  isValid: boolean;
  cityLabel: string;
  effectiveHsp: number;
  netTargetMonthlyKwh: number;
  moduleWp: number;
  moduleQuantity: number;
  dcPowerKwp: number;
  inverterUnitKw: number;
  inverterQuantity: number;
  acPowerKw: number;
  solarResult: SolarCalculationResult;
  modulesBrl: number;
  inverterBrl: number;
  structureBrl: number;
  bosBrl: number;
  kitTotalBrl: number;
  infraTotalBrl: number;
  engineeringAndLaborBrl: number;
  subtotalBeforeMarginBrl: number;
  marginAndTaxBrl: number;
  totalBrl: number;
  estimatedPaybackYears: number | null;
  buildAutoScopeItems: () => ProposalScopeItem[];
  buildAutoInvestmentItems: () => ProposalInvestmentItem[];
  buildAutoSolarAttachment: (projectName: string, simulationId: string) => ProposalSolarAttachment;
}

function roundMoney(v: number): number {
  return Math.round(v * 100) / 100;
}

function makeAutoId(prefix: string, idx: number): string {
  return `${prefix}-auto-${Date.now().toString(36)}-${idx}`;
}

export function calculateAutoSolarBudget(input: AutoSolarBudgetInput): AutoSolarBudgetResult {
  const cityObj = SOLAR_CITIES.find((c) => c.key === input.cityKey) ?? null;
  const effectiveHsp = cityObj ? cityObj.hsp : Math.max(1, input.customHsp ?? 5.15);
  const cityLabel = cityObj
    ? cityObj.label
    : `Personalizado (${effectiveHsp.toFixed(2).replace('.', ',')} HSP)`;

  const consumption = Math.max(0, Number(input.monthlyConsumptionKwh) || 0);
  const availability = input.subtractAvailabilityCost
    ? AVAILABILITY_KWH[input.connectionPhase]
    : 0;
  const netTargetMonthlyKwh = Math.max(
    0,
    consumption > availability + 40 ? consumption - availability : consumption
  );

  const orientFactor = getOrientationFactor(input.orientation);
  const tiltFactor = getTiltFactor(input.tiltDegrees, cityObj?.lat);
  const safePr = Math.max(55, Math.min(90, Number(input.prPercent) || 79));
  const effectiveYieldRatio = (safePr / 100) * orientFactor * tiltFactor;

  const moduleWp = Math.max(250, Number(input.pricing.moduleWp) || 585);

  if (consumption <= 0 || effectiveHsp <= 0) {
    const emptySolar = calculateSolarEstimate({
      dcPowerKwp: 0,
      acPowerKw: 0,
      hsp: effectiveHsp,
      prPercent: safePr,
      tariffBrl: input.tariffBrl,
      cityKey: input.cityKey,
      orientation: input.orientation,
      tiltDegrees: input.tiltDegrees,
    });
    return {
      isValid: false,
      cityLabel,
      effectiveHsp,
      netTargetMonthlyKwh: 0,
      moduleWp,
      moduleQuantity: 0,
      dcPowerKwp: 0,
      inverterUnitKw: 0,
      inverterQuantity: 0,
      acPowerKw: 0,
      solarResult: emptySolar,
      modulesBrl: 0,
      inverterBrl: 0,
      structureBrl: 0,
      bosBrl: 0,
      kitTotalBrl: 0,
      infraTotalBrl: 0,
      engineeringAndLaborBrl: 0,
      subtotalBeforeMarginBrl: 0,
      marginAndTaxBrl: 0,
      totalBrl: 0,
      estimatedPaybackYears: null,
      buildAutoScopeItems: () => [],
      buildAutoInvestmentItems: () => [],
      buildAutoSolarAttachment: (projectName, simulationId) => ({
        simulationId,
        projectName,
        cityKey: input.cityKey,
        cityLabel,
        hsp: effectiveHsp,
        orientation: input.orientation,
        tiltDegrees: input.tiltDegrees,
        dataSourceLabel: emptySolar.dataSourceLabel,
        dcPowerKwp: 0,
        acPowerKw: 0,
        modulePowerWp: moduleWp,
        moduleQuantity: 0,
        inverterUnitKw: 0,
        inverterQuantity: 0,
        prPercent: safePr,
        tariffBrl: input.tariffBrl,
        dailyKwh: 0,
        monthlyKwh: 0,
        annualKwh: 0,
        monthlySavingsBrl: 0,
        annualSavingsBrl: 0,
        regulatoryClass: 'microgeracao',
      }),
    };
  }

  // Potência CC necessária (kWp) considerando média real de 30,4167 dias/mês
  const targetKwp = netTargetMonthlyKwh / (effectiveHsp * 30.4167 * effectiveYieldRatio);
  const moduleQuantity = Math.max(2, Math.ceil((targetKwp * 1000) / moduleWp));
  const dcPowerKwp = roundMoney((moduleQuantity * moduleWp) / 1000);

  const inverterSel = selectOptimalInverters(dcPowerKwp);
  const solarResult = calculateSolarEstimate({
    dcPowerKwp,
    acPowerKw: inverterSel.totalAcKw,
    hsp: effectiveHsp,
    prPercent: safePr,
    tariffBrl: input.tariffBrl,
    cityKey: input.cityKey,
    orientation: input.orientation,
    tiltDegrees: input.tiltDegrees,
  });

  // Precificação estruturada conforme tabela pré-configurada
  const p = input.pricing;
  const multiplier = 1 + Math.max(0, p.marginAndTaxPercent) / 100;

  const modulesBrl = roundMoney(moduleQuantity * p.modulePriceBrl);
  const inverterBrl = roundMoney(inverterSel.totalAcKw * p.inverterPricePerKwBrl);
  const structureBrl = roundMoney(moduleQuantity * p.structurePricePerModuleBrl);
  const bosBrl = roundMoney(dcPowerKwp * p.bosProtectionPricePerKwpBrl);
  const laborBrl = roundMoney(moduleQuantity * p.laborPricePerModuleBrl);
  const engineeringBrl = roundMoney(p.engineeringFixedBrl);

  const kitRaw = modulesBrl + inverterBrl + structureBrl;
  const infraRaw = bosBrl;
  const engLaborRaw = laborBrl + engineeringBrl;

  const subtotalBeforeMarginBrl = roundMoney(kitRaw + infraRaw + engLaborRaw);
  const totalBrl = roundMoney(subtotalBeforeMarginBrl * multiplier);
  const marginAndTaxBrl = roundMoney(totalBrl - subtotalBeforeMarginBrl);

  const kitTotalBrl = roundMoney(kitRaw * multiplier);
  const infraTotalBrl = roundMoney(infraRaw * multiplier);
  const engineeringAndLaborBrl = roundMoney(totalBrl - kitTotalBrl - infraTotalBrl);

  const estimatedPaybackYears =
    solarResult.annualSavingsBrl > 0
      ? Math.round((totalBrl / solarResult.annualSavingsBrl) * 10) / 10
      : null;

  const buildAutoScopeItems = (): ProposalScopeItem[] => [
    {
      id: makeAutoId('sc', 1),
      description: `${p.moduleName} (${moduleWp} Wp)`,
      unit: 'un',
      quantity: String(moduleQuantity),
      included: false,
      unitPriceBrl: roundMoney(p.modulePriceBrl * multiplier),
      notes: `Potência total CC instalada de ${dcPowerKwp.toFixed(2).replace('.', ',')} kWp`,
    },
    {
      id: makeAutoId('sc', 2),
      description: `Inversor Solar On-Grid ${inverterSel.unitKw} kW (${
        input.connectionPhase === 'trifasico'
          ? 'Trifásico'
          : input.connectionPhase === 'bifasico'
            ? 'Bifásico'
            : 'Monofásico'
      })`,
      unit: 'un',
      quantity: String(inverterSel.quantity),
      included: false,
      unitPriceBrl: roundMoney(inverterSel.unitKw * p.inverterPricePerKwBrl * multiplier),
      notes: `Potência nominal CA ${inverterSel.totalAcKw} kW • Overload ${solarResult.overloadPercent.toFixed(1).replace('.', ',')}% (${solarResult.overloadStatusLabel})`,
    },
    {
      id: makeAutoId('sc', 3),
      description: 'Estrutura de Fixação em Alumínio Anodizado e Aço Inox',
      unit: 'cj',
      quantity: '1',
      included: true,
      unitPriceBrl: roundMoney(structureBrl * multiplier),
      notes: `Dimensionada para ${moduleQuantity} módulos conforme cobertura local`,
    },
    {
      id: makeAutoId('sc', 4),
      description: 'String Box CC/CA com DPS, Disjuntores e Cabeamento Solar 6 mm²',
      unit: 'cj',
      quantity: '1',
      included: true,
      unitPriceBrl: infraTotalBrl,
      notes: 'Proteção contra surtos, aterramento e seccionamento CC/CA',
    },
    {
      id: makeAutoId('sc', 5),
      description: 'Projeto Elétrico, ART de Projeto/Execução e Homologação na Concessionária',
      unit: 'serv',
      quantity: '1',
      included: true,
      unitPriceBrl: roundMoney(engineeringBrl * multiplier),
      notes: `Enquadramento ${solarResult.regulatoryLabel} (Lei 14.300)`,
    },
    {
      id: makeAutoId('sc', 6),
      description: 'Instalação Completa (NR-10 / NR-35), Comissionamento e Monitoramento Web/App',
      unit: 'serv',
      quantity: '1',
      included: true,
      unitPriceBrl: roundMoney(laborBrl * multiplier),
      notes: 'Entrega técnica testada e configurada com o cliente',
    },
  ];

  const buildAutoInvestmentItems = (): ProposalInvestmentItem[] => [
    {
      id: makeAutoId('inv', 1),
      description: `Kit Gerador Fotovoltaico (${moduleQuantity} módulos ${moduleWp} Wp + ${inverterSel.quantity} inversor(es) ${inverterSel.unitKw} kW + Estrutura)`,
      quantity: '1',
      valueBrl: kitTotalBrl,
    },
    {
      id: makeAutoId('inv', 2),
      description: 'Materiais Elétricos de Proteção, String Box e Cabeamento CC/CA',
      quantity: '1',
      valueBrl: infraTotalBrl,
    },
    {
      id: makeAutoId('inv', 3),
      description: 'Engenharia, ART, Homologação, Mão de Obra Especializada e Impostos',
      quantity: '1',
      valueBrl: engineeringAndLaborBrl,
    },
  ];

  const buildAutoSolarAttachment = (
    projectName: string,
    simulationId: string
  ): ProposalSolarAttachment => ({
    simulationId,
    projectName,
    cityKey: input.cityKey,
    cityLabel,
    hsp: effectiveHsp,
    orientation: input.orientation,
    tiltDegrees: input.tiltDegrees,
    dataSourceLabel: solarResult.dataSourceLabel,
    dcPowerKwp,
    acPowerKw: inverterSel.totalAcKw,
    modulePowerWp: moduleWp,
    moduleQuantity,
    inverterUnitKw: inverterSel.unitKw,
    inverterQuantity: inverterSel.quantity,
    prPercent: safePr,
    tariffBrl: input.tariffBrl,
    dailyKwh: solarResult.dailyKwh,
    monthlyKwh: solarResult.monthlyKwh,
    annualKwh: solarResult.annualKwh,
    monthlySavingsBrl: solarResult.monthlySavingsBrl,
    annualSavingsBrl: solarResult.annualSavingsBrl,
    regulatoryClass: solarResult.regulatoryClass,
  });

  return {
    isValid: true,
    cityLabel,
    effectiveHsp,
    netTargetMonthlyKwh,
    moduleWp,
    moduleQuantity,
    dcPowerKwp,
    inverterUnitKw: inverterSel.unitKw,
    inverterQuantity: inverterSel.quantity,
    acPowerKw: inverterSel.totalAcKw,
    solarResult,
    modulesBrl,
    inverterBrl,
    structureBrl,
    bosBrl,
    kitTotalBrl,
    infraTotalBrl,
    engineeringAndLaborBrl,
    subtotalBeforeMarginBrl,
    marginAndTaxBrl,
    totalBrl,
    estimatedPaybackYears,
    buildAutoScopeItems,
    buildAutoInvestmentItems,
    buildAutoSolarAttachment,
  };
}
