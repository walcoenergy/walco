import type {
  CableInstallMethod,
  CableInsulationType,
  CatalogItem,
  CircuitSizingSummary,
  ConduitMaterial,
  CostElectricalConfig,
  CostLine,
  GridType,
  NeutralSizingMode,
} from './costTypes';

export const STANDARD_BREAKERS_A = [
  10, 16, 20, 25, 32, 40, 50, 63, 70, 80, 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 500,
  630,
] as const;

export const CABLE_SECTIONS_MM2 = [
  2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240,
] as const;

export const CABLE_INSULATION_LABELS: Record<CableInsulationType, string> = {
  hepr_90: 'HEPR/XLPE 90°C (0,6/1kV — Padrão Solar)',
  pvc_70: 'PVC 70°C (750V — Predial)',
};

export const INSTALL_METHOD_LABELS: Record<CableInstallMethod, string> = {
  B1: 'B1 — Eletroduto aparente / parede',
  D: 'D — Eletroduto enterrado',
  E_F: 'E/F — Eletrocalha / Leito aberto',
};

export const NEUTRAL_MODE_LABELS: Record<NeutralSizingMode, string> = {
  auto_nbr: 'Reduzido > 25 mm² (NBR 5410)',
  full: 'Integral (100% da fase)',
  none: 'Sem Neutro (3F + PE)',
};

// ABNT NBR 5410 — Tabelas 36, 37, 38 e 39 (Cobre, 2 e 3 condutores carregados)
const AMPACITY_TABLES: Record<
  CableInsulationType,
  Record<CableInstallMethod, { 2: Record<number, number>; 3: Record<number, number>; tempFactor: number }>
> = {
  hepr_90: {
    // Tabela 37 — Método B1 (EPR/XLPE/HEPR 90°C, 40°C ambiente = 0,91 da Tabela 40)
    B1: {
      tempFactor: 0.91,
      2: {
        2.5: 31, 4: 42, 6: 54, 10: 75, 16: 100, 25: 133, 35: 164,
        50: 198, 70: 253, 95: 306, 120: 354, 150: 407, 185: 464, 240: 546,
      },
      3: {
        2.5: 28, 4: 37, 6: 48, 10: 66, 16: 88, 25: 117, 35: 144,
        50: 175, 70: 222, 95: 269, 120: 312, 150: 358, 185: 409, 240: 482,
      },
    },
    // Tabela 37 — Método D (Eletroduto enterrado, solo 30°C = 0,93 da Tabela 40)
    D: {
      tempFactor: 0.93,
      2: {
        2.5: 34, 4: 44, 6: 56, 10: 73, 16: 95, 25: 121, 35: 146,
        50: 173, 70: 213, 95: 252, 120: 287, 150: 324, 185: 368, 240: 433,
      },
      3: {
        2.5: 29, 4: 37, 6: 46, 10: 61, 16: 79, 25: 101, 35: 122,
        50: 144, 70: 178, 95: 211, 120: 240, 150: 271, 185: 308, 240: 362,
      },
    },
    // Tabela 39 — Método F (Cabos unipolares em bandeja perfurada / leito, 40°C ambiente = 0,91)
    E_F: {
      tempFactor: 0.91,
      2: {
        2.5: 37, 4: 50, 6: 65, 10: 90, 16: 121, 25: 161, 35: 200,
        50: 242, 70: 310, 95: 377, 120: 437, 150: 504, 185: 575, 240: 679,
      },
      3: {
        2.5: 32, 4: 42, 6: 54, 10: 75, 16: 100, 25: 127, 35: 158,
        50: 192, 70: 246, 95: 298, 120: 346, 150: 399, 185: 456, 240: 538,
      },
    },
  },
  pvc_70: {
    // Tabela 36 — Método B1 (PVC 70°C, 40°C ambiente = 0,87 da Tabela 40)
    B1: {
      tempFactor: 0.87,
      2: {
        2.5: 24, 4: 32, 6: 41, 10: 57, 16: 76, 25: 101, 35: 125,
        50: 151, 70: 192, 95: 232, 120: 269, 150: 309, 185: 353, 240: 415,
      },
      3: {
        2.5: 21, 4: 28, 6: 36, 10: 50, 16: 68, 25: 89, 35: 110,
        50: 134, 70: 171, 95: 207, 120: 239, 150: 262, 185: 296, 240: 346,
      },
    },
    // Tabela 36 — Método D (Eletroduto enterrado, solo 30°C = 0,89 da Tabela 40)
    D: {
      tempFactor: 0.89,
      2: {
        2.5: 29, 4: 37, 6: 46, 10: 60, 16: 78, 25: 99, 35: 119,
        50: 140, 70: 173, 95: 204, 120: 231, 150: 261, 185: 292, 240: 336,
      },
      3: {
        2.5: 24, 4: 30, 6: 38, 10: 50, 16: 64, 25: 82, 35: 98,
        50: 116, 70: 143, 95: 169, 120: 192, 150: 217, 185: 243, 240: 280,
      },
    },
    // Tabela 38 — Método F (Cabos unipolares em bandeja perfurada / leito, 40°C = 0,87)
    E_F: {
      tempFactor: 0.87,
      2: {
        2.5: 30, 4: 40, 6: 51, 10: 70, 16: 94, 25: 119, 35: 148,
        50: 180, 70: 232, 95: 282, 120: 328, 150: 379, 185: 434, 240: 514,
      },
      3: {
        2.5: 25, 4: 33, 6: 43, 10: 60, 16: 80, 25: 101, 35: 126,
        50: 153, 70: 196, 95: 238, 120: 276, 150: 319, 185: 364, 240: 430,
      },
    },
  },
};

// Mantida para compatibilidade externa (referência HEPR 90°C 40°C)
export const TEMP_CORRECTION = 0.91;

// Resistividade do cobre em temperatura de operação (Ω·mm²/m)
export const RESISTIVITY_OHM_MM2_M = 0.0225;

// Diâmetro externo aproximado (mm) de cabo unipolar 0,6/1 kV
const CABLE_OUTER_DIAM_MM: Record<number, number> = {
  2.5: 6.0,
  4: 6.6,
  6: 7.2,
  10: 8.4,
  16: 9.6,
  25: 11.6,
  35: 12.9,
  50: 14.9,
  70: 16.8,
  95: 19.2,
  120: 21.2,
  150: 23.4,
  185: 26.1,
  240: 29.6,
};

// Diâmetro interno aproximado (mm) de eletrodutos comerciais
const CONDUIT_SIZES: Array<{ size: string; innerDiamMm: number }> = [
  { size: '3/4"', innerDiamMm: 19.0 },
  { size: '1"', innerDiamMm: 24.6 },
  { size: '1.1/4"', innerDiamMm: 32.0 },
  { size: '1.1/2"', innerDiamMm: 37.6 },
  { size: '2"', innerDiamMm: 48.6 },
  { size: '2.1/2"', innerDiamMm: 61.2 },
  { size: '3"', innerDiamMm: 73.0 },
  { size: '4"', innerDiamMm: 97.4 },
];

export const CONDUIT_MATERIAL_LABELS: Record<ConduitMaterial, string> = {
  pvc_rigido: 'PVC Rígido Roscável',
  copex: 'Flexível Corrugado / Copex',
  zincado: 'Zincado Leve',
  galvanizado: 'Galvanizado a Fogo',
};

export interface GridMeta {
  label: string;
  vLine: number;
  formula: 'mono' | 'tri';
  phases: number;
  neutral: number;
  loaded: 2 | 3;
  breakerPoles: 2 | 3;
  dpsPoles: 2 | 4;
}

export const GRID_INFO: Record<GridType, GridMeta> = {
  mono_220: {
    label: 'Monofásico 220V (F+N)',
    vLine: 220,
    formula: 'mono',
    phases: 1,
    neutral: 1,
    loaded: 2,
    breakerPoles: 2,
    dpsPoles: 2,
  },
  bi_220: {
    label: 'Bifásico 220V (F+F)',
    vLine: 220,
    formula: 'mono',
    phases: 2,
    neutral: 0,
    loaded: 2,
    breakerPoles: 2,
    dpsPoles: 2,
  },
  tri_220: {
    label: 'Trifásico 220V (3F+N)',
    vLine: 220,
    formula: 'tri',
    phases: 3,
    neutral: 1,
    loaded: 3,
    breakerPoles: 3,
    dpsPoles: 4,
  },
  tri_380: {
    label: 'Trifásico 380V (3F+N)',
    vLine: 380,
    formula: 'tri',
    phases: 3,
    neutral: 1,
    loaded: 3,
    breakerPoles: 3,
    dpsPoles: 4,
  },
};

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

function fmtPtBr(n: number, decimals = 2): string {
  return n.toFixed(decimals).replace('.', ',');
}

function fmtSection(s: number): string {
  return String(s).replace('.', ',');
}

export function sectionKey(s: number): string {
  return `cabo_ca:${s}`;
}

export function inverterCurrentA(
  acPowerKw: number,
  grid: GridType,
  maxAcCurrentA?: number | null
): number {
  if (typeof maxAcCurrentA === 'number' && Number.isFinite(maxAcCurrentA) && maxAcCurrentA > 0) {
    return maxAcCurrentA;
  }
  const power = Math.max(0, Number(acPowerKw) || 0);
  if (power <= 0) return 0;
  const meta = GRID_INFO[grid];
  if (meta.formula === 'tri') {
    return (power * 1000) / (Math.sqrt(3) * meta.vLine);
  }
  return (power * 1000) / meta.vLine;
}

export function nextBreakerA(ib: number): { breakerA: number; exceeded: boolean } {
  for (const std of STANDARD_BREAKERS_A) {
    if (std >= ib) {
      return { breakerA: std, exceeded: false };
    }
  }
  return { breakerA: Math.ceil(ib), exceeded: true };
}

// NBR 5410 Tabela 58
export function peSectionMm2(s: number): number {
  if (s <= 16) return s;
  if (s <= 35) return 16;
  const half = s / 2;
  for (const std of CABLE_SECTIONS_MM2) {
    if (std >= half) return std;
  }
  return 240;
}

function roundUpToStandardSection(mm2: number): number {
  for (const std of CABLE_SECTIONS_MM2) {
    if (std >= mm2) return std;
  }
  return 240;
}

function sectionStepIndex(mm2: number): number {
  const idx = CABLE_SECTIONS_MM2.indexOf(mm2 as (typeof CABLE_SECTIONS_MM2)[number]);
  return idx >= 0 ? idx : -1;
}

export interface CircuitSizingInput {
  currentA: number;
  nominalCurrentA?: number;
  hasExplicitMaxCurrent?: boolean;
  lengthM: number;
  grid: GridType;
  voltageDropMaxPct: number;
  cableInsulation?: CableInsulationType;
  installMethod?: CableInstallMethod;
  neutralMode?: NeutralSizingMode;
  maxSingleCableMm2?: number;
  preferredPhaseMm2?: number | null;
  minSectionMm2?: number;
  recommendedCableMm2?: number | null;
  recommendedBreakerA?: number | null;
}

export interface CircuitSizingResult {
  ib: number;
  breakerA: number;
  breakerPoles: 2 | 3;
  phaseMm2: number;
  parallelPerPhase: number;
  neutralMm2: number;
  peMm2: number;
  voltageDropPct: number;
  warnings: string[];
}

export function sizeCircuit(input: CircuitSizingInput): CircuitSizingResult {
  const warnings: string[] = [];
  const meta = GRID_INFO[input.grid];
  const currentA = Math.max(0, Number(input.currentA) || 0);
  const lengthM = Math.max(0, Number(input.lengthM) || 0);
  const dropMax = Math.max(0.5, Number(input.voltageDropMaxPct) || 2);
  const insulation: CableInsulationType = input.cableInsulation ?? 'hepr_90';
  const method: CableInstallMethod = input.installMethod ?? 'B1';
  const neutralMode: NeutralSizingMode = input.neutralMode ?? 'auto_nbr';
  const capMm2 = Math.max(35, Number(input.maxSingleCableMm2) || 95);
  const minSec = input.minSectionMm2 ?? (currentA >= 10 ? 4 : 2.5);

  // Dimensionamento realista da corrente de projeto para escolha do disjuntor
  let ib: number;
  if (input.hasExplicitMaxCurrent) {
    const iNom =
      input.nominalCurrentA && input.nominalCurrentA > 0 ? input.nominalCurrentA : currentA;
    ib = Math.max(currentA * 1.1, iNom * 1.15);
  } else {
    const factor = currentA <= 30 ? 1.2 : 1.15;
    ib = currentA * factor;
  }

  const { breakerA: calcBreaker, exceeded } = nextBreakerA(ib);
  let breakerA = calcBreaker;

  if (exceeded) {
    warnings.push(
      `Corrente de projeto Ib=${fmtPtBr(ib)} A excede disjuntor padrão de 630 A. Revisão de engenharia necessária.`
    );
  }

  const recBreaker = Number(input.recommendedBreakerA ?? 0);
  if (Number.isFinite(recBreaker) && recBreaker > 0) {
    if (recBreaker >= currentA * 1.05) {
      breakerA = recBreaker;
    } else {
      warnings.push(
        `Disjuntor recomendado pelo fabricante (${recBreaker} A) está abaixo da corrente de operação (${fmtPtBr(currentA)} A). Mantido ${breakerA} A pela NBR 5410.`
      );
    }
  }

  const tableSpec = AMPACITY_TABLES[insulation][method];
  const ampTable = meta.loaded === 3 ? tableSpec[3] : tableSpec[2];
  const tempFactor = tableSpec.tempFactor;
  const k = meta.formula === 'tri' ? Math.sqrt(3) : 2;

  // Queda de tensão calculada pela corrente real de operação (não pela margem do disjuntor)
  const calcDrop = (s: number, nParallel: number) =>
    ((k * RESISTIVITY_OHM_MM2_M * lengthM * currentA) / (nParallel * s * meta.vLine)) * 100;

  let chosenSection: number | null = null;
  let parallelPerPhase = 1;

  // 1) Tenta cabo único por fase até o limite configurado (padrão 95 mm²)
  for (const s of CABLE_SECTIONS_MM2) {
    if (s < minSec || s > capMm2) continue;
    const correctedAmp = ampTable[s] * tempFactor;
    if (correctedAmp >= breakerA && calcDrop(s, 1) <= dropMax) {
      chosenSection = s;
      parallelPerPhase = 1;
      break;
    }
  }

  // 2) Se exceder o limite de cabo único, calcula condutores em paralelo por fase (2x..6x)
  if (chosenSection === null) {
    const preferred = input.preferredPhaseMm2 && input.preferredPhaseMm2 > 0
      ? input.preferredPhaseMm2
      : null;

    for (let n = 2; n <= 6; n++) {
      // Em B1 e D, cada grupo trifásico paralelo vai em eletroduto próprio (FCA = 1,0);
      // em eletrocalha/leito (E/F), aplica fator de agrupamento para trifólios (Tab. 44).
      const groupFactor = method === 'E_F' ? 0.88 : 1.0;

      let sMin: number | null = null;
      for (const s of CABLE_SECTIONS_MM2) {
        if (s < 25 || s > capMm2) continue;
        const totalAmp = n * ampTable[s] * tempFactor * groupFactor;
        if (totalAmp >= breakerA && calcDrop(s, n) <= dropMax) {
          sMin = s;
          break;
        }
      }

      if (sMin !== null) {
        let picked = sMin;
        // Unifica bitola com os ramais dos inversores se estiver a até 1 degrau acima de sMin
        if (preferred && preferred >= sMin && preferred <= capMm2) {
          const idxMin = sectionStepIndex(sMin);
          const idxPref = sectionStepIndex(preferred);
          if (idxMin >= 0 && idxPref >= idxMin && idxPref - idxMin <= 1) {
            picked = preferred;
          }
        }
        chosenSection = picked;
        parallelPerPhase = n;
        break;
      }
    }
  }

  let phaseMm2 = chosenSection ?? 240;
  if (chosenSection === null) {
    parallelPerPhase = Math.max(1, Math.ceil(breakerA / (ampTable[240] * tempFactor)));
    phaseMm2 = 240;
    warnings.push(
      `Corrente de ${breakerA} A excedeu 6 condutores em paralelo até ${capMm2} mm². Estimado ${parallelPerPhase}x 240 mm² — revisão de engenharia obrigatória.`
    );
  }

  const recCable = Number(input.recommendedCableMm2 ?? 0);
  if (Number.isFinite(recCable) && recCable > 0 && parallelPerPhase === 1) {
    const minRec = roundUpToStandardSection(Math.max(2.5, recCable));
    if (minRec > phaseMm2) {
      phaseMm2 = minRec;
    }
  }

  if (phaseMm2 < 2.5) phaseMm2 = 2.5;
  const peMm2 = peSectionMm2(phaseMm2);

  // Dimensionamento do neutro (NBR 5410 item 6.2.6.2.2)
  let neutralMm2 = 0;
  if (meta.neutral > 0) {
    if (meta.formula === 'mono') {
      neutralMm2 = phaseMm2;
    } else if (neutralMode === 'none') {
      neutralMm2 = 0;
    } else if (neutralMode === 'full' || phaseMm2 <= 25) {
      neutralMm2 = phaseMm2;
    } else {
      // Neutro reduzido em circuito trifásico equilibrado, alinhado à bitola do PE (>= 25 mm²)
      neutralMm2 = Math.max(25, peMm2);
    }
  }

  const voltageDropPct = round2(calcDrop(phaseMm2, parallelPerPhase));

  return {
    ib: round2(ib),
    breakerA,
    breakerPoles: meta.breakerPoles,
    phaseMm2,
    parallelPerPhase,
    neutralMm2,
    peMm2,
    voltageDropPct,
    warnings,
  };
}

export function conduitSizeFor(cablesMm2: number[]): { size: string; runs: number } {
  if (cablesMm2.length === 0) return { size: '3/4"', runs: 1 };
  const totalCableArea = cablesMm2.reduce((acc, s) => {
    const d = CABLE_OUTER_DIAM_MM[s] ?? CABLE_OUTER_DIAM_MM[240];
    return acc + (Math.PI * d * d) / 4;
  }, 0);

  const occupancyLimit =
    cablesMm2.length === 1 ? 0.53 : cablesMm2.length === 2 ? 0.31 : 0.4;

  for (const cond of CONDUIT_SIZES) {
    const condArea = (Math.PI * cond.innerDiamMm * cond.innerDiamMm) / 4;
    if (totalCableArea <= occupancyLimit * condArea) {
      return { size: cond.size, runs: 1 };
    }
  }

  const maxCond = CONDUIT_SIZES[CONDUIT_SIZES.length - 1];
  const maxCondArea = (Math.PI * maxCond.innerDiamMm * maxCond.innerDiamMm) / 4;
  const runs = Math.max(1, Math.ceil(totalCableArea / (0.4 * maxCondArea)));
  return { size: maxCond.size, runs };
}

export function enclosureKeyFor(dinModules: number): string {
  const required = Math.ceil(dinModules * 1.2);
  if (required <= 12) return 'quadro:12';
  if (required <= 24) return 'quadro:24';
  if (required <= 36) return 'quadro:36';
  if (required <= 48) return 'quadro:48';
  return 'quadro:72';
}

function makeAutoId(prefix: string, idx: number): string {
  return `auto-${prefix}-${idx}-${Date.now().toString(36)}`;
}

export function buildElectricalInsumos(
  electrical: CostElectricalConfig,
  _kitModuleQty: number,
  catalog: CatalogItem[]
): { lines: CostLine[]; warnings: string[]; summaries: CircuitSizingSummary[] } {
  const warnings: string[] = [];
  const summaries: CircuitSizingSummary[] = [];
  const catMap = new Map<string, CatalogItem>();
  for (const item of catalog) {
    if (item.is_active) catMap.set(item.item_key, item);
  }

  const validInverters = electrical.inverters.filter(
    (inv) =>
      (Number(inv.quantity) || 0) > 0 &&
      ((Number(inv.acPowerKw) || 0) > 0 || (Number(inv.maxAcCurrentA) || 0) > 0)
  );

  if (validInverters.length === 0) {
    return {
      lines: [],
      warnings: ['Informe ao menos um inversor com potência CA (kW) ou corrente máxima (A).'],
      summaries: [],
    };
  }

  const meta = GRID_INFO[electrical.grid];
  const insulation: CableInsulationType = electrical.cableInsulation ?? 'hepr_90';
  const method: CableInstallMethod = electrical.installMethod ?? 'B1';
  const neutralMode: NeutralSizingMode = electrical.neutralMode ?? 'auto_nbr';
  const maxSingleCableMm2 = Math.max(35, Number(electrical.maxSingleCableMm2) || 95);
  const wasteFactor = 1 + Math.max(0, Number(electrical.cableWastePct) || 0) / 100;
  const invToQdc = Math.max(0, Number(electrical.inverterToQdcM) || 0);
  const qdcToConn = Math.max(0, Number(electrical.qdcToConnectionM) || 0);
  const dropMax = Math.max(0.5, Number(electrical.voltageDropMaxPct) || 2);
  const accessoriesPct = Math.max(0, Number(electrical.conduitAccessoriesPct) || 0);

  const methodTag =
    insulation === 'hepr_90'
      ? `NBR 5410 ${method} • 90°C`
      : `NBR 5410 ${method} • PVC 70°C`;

  const totalUnits = validInverters.reduce((sum, inv) => sum + Math.max(0, Math.round(inv.quantity)), 0);
  const totalCurrentA = validInverters.reduce((sum, inv) => {
    const unitI = inverterCurrentA(inv.acPowerKw, electrical.grid, inv.maxAcCurrentA);
    return sum + unitI * Math.max(0, Math.round(inv.quantity));
  }, 0);

  const cableMetersBySection = new Map<number, { meters: number; notes: Set<string> }>();
  const addCable = (mm2: number, rawMeters: number, note: string) => {
    if (mm2 <= 0 || rawMeters <= 0) return;
    const prev = cableMetersBySection.get(mm2) ?? { meters: 0, notes: new Set<string>() };
    prev.meters += rawMeters;
    prev.notes.add(note);
    cableMetersBySection.set(mm2, prev);
  };

  const breakersByKey = new Map<string, { qty: number; poles: number; amps: number; notes: Set<string> }>();
  const addBreaker = (poles: number, amps: number, qty: number, note: string) => {
    const key = `disjuntor:${poles}P:${amps}`;
    const prev = breakersByKey.get(key) ?? { qty: 0, poles, amps, notes: new Set<string>() };
    prev.qty += qty;
    prev.notes.add(note);
    breakersByKey.set(key, prev);
  };

  const conduitsByKey = new Map<string, { size: string; meters: number; notes: Set<string> }>();
  const addConduit = (size: string, rawMeters: number, note: string) => {
    const key = `eletroduto:${electrical.conduitMaterial}:${size}`;
    const prev = conduitsByKey.get(key) ?? { size, meters: 0, notes: new Set<string>() };
    prev.meters += rawMeters;
    prev.notes.add(note);
    conduitsByKey.set(key, prev);
  };

  let totalDinModules = 0;

  const pushCircuitCables = (
    sized: CircuitSizingResult,
    lengthM: number,
    units: number,
    label: string
  ) => {
    const nPar = sized.parallelPerPhase;
    // Fases
    if (sized.neutralMm2 === sized.phaseMm2 && meta.neutral > 0) {
      addCable(
        sized.phaseMm2,
        (meta.phases + meta.neutral) * nPar * lengthM * units,
        `${label} (F/N)`
      );
    } else {
      addCable(sized.phaseMm2, meta.phases * nPar * lengthM * units, `${label} (F)`);
      if (sized.neutralMm2 > 0 && meta.neutral > 0) {
        addCable(sized.neutralMm2, meta.neutral * nPar * lengthM * units, `${label} (N)`);
      }
    }
    // Terra (PE) — um por grupo paralelo conforme NBR 5410 item 6.4.3.1.5
    addCable(sized.peMm2, nPar * lengthM * units, `${label} (PE)`);
  };

  const conduitForCircuit = (sized: CircuitSizingResult): { size: string; totalRuns: number } => {
    const singleGroupCables = [
      ...Array<number>(meta.phases).fill(sized.phaseMm2),
      ...(sized.neutralMm2 > 0 ? Array<number>(meta.neutral).fill(sized.neutralMm2) : []),
      sized.peMm2,
    ];
    const oneGroup = conduitSizeFor(singleGroupCables);
    return {
      size: oneGroup.size,
      totalRuns: oneGroup.runs * sized.parallelPerPhase,
    };
  };

  if (totalUnits === 1) {
    const inv = validInverters[0];
    const lengthM = invToQdc + qdcToConn;
    const nominalI = inverterCurrentA(inv.acPowerKw, electrical.grid, null);
    const hasExplicitMax = typeof inv.maxAcCurrentA === 'number' && inv.maxAcCurrentA > 0;
    const unitI = inverterCurrentA(inv.acPowerKw, electrical.grid, inv.maxAcCurrentA);
    const sized = sizeCircuit({
      currentA: unitI,
      nominalCurrentA: nominalI,
      hasExplicitMaxCurrent: hasExplicitMax,
      lengthM,
      grid: electrical.grid,
      voltageDropMaxPct: dropMax,
      cableInsulation: insulation,
      installMethod: method,
      neutralMode,
      maxSingleCableMm2,
      recommendedCableMm2: inv.recommendedCableMm2,
      recommendedBreakerA: inv.recommendedBreakerA,
    });
    const circuitLabel = inv.label.trim() || `Inversor ${inv.acPowerKw} kW`;
    const cond = conduitForCircuit(sized);
    const note = `Ib=${fmtPtBr(sized.ib)}A • In=${sized.breakerA}A • ΔV=${fmtPtBr(sized.voltageDropPct)}% • ${methodTag}`;

    pushCircuitCables(sized, lengthM, 1, circuitLabel);
    addBreaker(sized.breakerPoles, sized.breakerA, 1, note);
    if (method !== 'E_F') {
      addConduit(cond.size, lengthM * cond.totalRuns, `${circuitLabel} (${cond.totalRuns}x ${cond.size})`);
    }
    totalDinModules += sized.breakerPoles;

    for (const w of sized.warnings) warnings.push(`[${circuitLabel}] ${w}`);
    summaries.push({
      label: circuitLabel,
      quantity: 1,
      lengthM,
      currentA: round2(unitI),
      ib: sized.ib,
      breakerA: sized.breakerA,
      breakerPoles: sized.breakerPoles,
      phaseMm2: sized.phaseMm2,
      parallelPerPhase: sized.parallelPerPhase,
      neutralMm2: sized.neutralMm2,
      peMm2: sized.peMm2,
      voltageDropPct: sized.voltageDropPct,
      conduitSize: method === 'E_F' ? 'Eletrocalha' : cond.size,
      conduitRuns: method === 'E_F' ? 1 : cond.totalRuns,
      warnings: sized.warnings,
    });
  } else {
    // Múltiplas unidades: circuito individual até o QDC + circuito geral até conexão
    const branchSections: number[] = [];

    for (const inv of validInverters) {
      const qty = Math.max(0, Math.round(inv.quantity));
      const nominalI = inverterCurrentA(inv.acPowerKw, electrical.grid, null);
      const hasExplicitMax = typeof inv.maxAcCurrentA === 'number' && inv.maxAcCurrentA > 0;
      const unitI = inverterCurrentA(inv.acPowerKw, electrical.grid, inv.maxAcCurrentA);
      const sized = sizeCircuit({
        currentA: unitI,
        nominalCurrentA: nominalI,
        hasExplicitMaxCurrent: hasExplicitMax,
        lengthM: invToQdc,
        grid: electrical.grid,
        voltageDropMaxPct: dropMax,
        cableInsulation: insulation,
        installMethod: method,
        neutralMode,
        maxSingleCableMm2,
        recommendedCableMm2: inv.recommendedCableMm2,
        recommendedBreakerA: inv.recommendedBreakerA,
      });
      branchSections.push(sized.phaseMm2);

      const circuitLabel = inv.label.trim() || `Inversor ${inv.acPowerKw} kW`;
      const cond = conduitForCircuit(sized);
      const note = `${circuitLabel}: Ib=${fmtPtBr(sized.ib)}A • In=${sized.breakerA}A • ΔV=${fmtPtBr(sized.voltageDropPct)}% • ${methodTag}`;

      pushCircuitCables(sized, invToQdc, qty, circuitLabel);
      addBreaker(sized.breakerPoles, sized.breakerA, qty, note);
      if (method !== 'E_F') {
        addConduit(
          cond.size,
          invToQdc * cond.totalRuns * qty,
          `${circuitLabel} (${cond.totalRuns}x ${cond.size})`
        );
      }
      totalDinModules += sized.breakerPoles * qty;

      for (const w of sized.warnings) warnings.push(`[${circuitLabel}] ${w}`);
      summaries.push({
        label: circuitLabel,
        quantity: qty,
        lengthM: invToQdc,
        currentA: round2(unitI),
        ib: sized.ib,
        breakerA: sized.breakerA,
        breakerPoles: sized.breakerPoles,
        phaseMm2: sized.phaseMm2,
        parallelPerPhase: sized.parallelPerPhase,
        neutralMm2: sized.neutralMm2,
        peMm2: sized.peMm2,
        voltageDropPct: sized.voltageDropPct,
        conduitSize: method === 'E_F' ? 'Eletrocalha' : cond.size,
        conduitRuns: method === 'E_F' ? 1 : cond.totalRuns,
        warnings: sized.warnings,
      });
    }

    // Se todos os ramais de inversores usam a mesma bitola, prioriza unificação no circuito geral
    const uniqueBranchSections = Array.from(new Set(branchSections));
    const preferredPhaseMm2 = uniqueBranchSections.length === 1 ? uniqueBranchSections[0] : null;

    const generalSized = sizeCircuit({
      currentA: totalCurrentA,
      lengthM: qdcToConn,
      grid: electrical.grid,
      voltageDropMaxPct: dropMax,
      cableInsulation: insulation,
      installMethod: method,
      neutralMode,
      maxSingleCableMm2,
      preferredPhaseMm2,
    });
    const generalCond = conduitForCircuit(generalSized);
    const generalNote = `Geral: Ib=${fmtPtBr(generalSized.ib)}A • In=${generalSized.breakerA}A • ΔV=${fmtPtBr(generalSized.voltageDropPct)}% • ${methodTag}`;

    pushCircuitCables(generalSized, qdcToConn, 1, 'Circuito Geral');
    if (method !== 'E_F') {
      addConduit(
        generalCond.size,
        qdcToConn * generalCond.totalRuns,
        `Circuito Geral (${generalCond.totalRuns}x ${generalCond.size})`
      );
    }

    const useGeneralBreaker = electrical.includeGeneralBreaker ?? totalUnits > 1;
    if (useGeneralBreaker) {
      addBreaker(generalSized.breakerPoles, generalSized.breakerA, 1, generalNote);
      totalDinModules += generalSized.breakerPoles;
    }

    for (const w of generalSized.warnings) warnings.push(`[Circuito Geral] ${w}`);
    summaries.push({
      label: 'Circuito Geral (QDC → Conexão)',
      quantity: 1,
      lengthM: qdcToConn,
      currentA: round2(totalCurrentA),
      ib: generalSized.ib,
      breakerA: generalSized.breakerA,
      breakerPoles: generalSized.breakerPoles,
      phaseMm2: generalSized.phaseMm2,
      parallelPerPhase: generalSized.parallelPerPhase,
      neutralMm2: generalSized.neutralMm2,
      peMm2: generalSized.peMm2,
      voltageDropPct: generalSized.voltageDropPct,
      conduitSize: method === 'E_F' ? 'Eletrocalha' : generalCond.size,
      conduitRuns: method === 'E_F' ? 1 : generalCond.totalRuns,
      warnings: generalSized.warnings,
    });
  }

  // DPS CA no QDC
  const dpsKey = 'dps:275V';
  totalDinModules += meta.dpsPoles + 2; // +2 polos de reserva

  const lines: CostLine[] = [];
  let idx = 1;

  const pushCatalogLine = (
    catalogKey: string,
    fallbackDescription: string,
    fallbackUnit: string,
    quantity: number,
    note?: string,
    fallbackPriceBrl?: number
  ): number => {
    const cat = catMap.get(catalogKey);
    const hasCatPrice = Boolean(cat && Number(cat.price_brl) > 0);
    const unitPrice = hasCatPrice
      ? Number(cat!.price_brl)
      : fallbackPriceBrl && fallbackPriceBrl > 0
        ? fallbackPriceBrl
        : 0;
    const priceMissing = unitPrice <= 0;
    if (priceMissing) {
      warnings.push(`Preço não cadastrado: ${catalogKey}`);
    }
    lines.push({
      id: makeAutoId(catalogKey.replace(/[^a-z0-9]/gi, ''), idx++),
      description: cat?.name || fallbackDescription,
      unit: cat?.unit || fallbackUnit,
      quantity,
      unitPriceBrl: unitPrice,
      catalogKey,
      source: 'auto',
      priceMissing,
      note,
    });
    return round2(quantity * unitPrice);
  };

  // 1) Cabos CA (ordenados por bitola crescente)
  const sortedSections = Array.from(cableMetersBySection.keys()).sort((a, b) => a - b);
  for (const mm2 of sortedSections) {
    const entry = cableMetersBySection.get(mm2)!;
    const totalMeters = Math.ceil(entry.meters * wasteFactor);
    const key = sectionKey(mm2);
    pushCatalogLine(
      key,
      insulation === 'hepr_90'
        ? `Cabo Flexível Cobre 0,6/1kV ${fmtSection(mm2)} mm²`
        : `Cabo Flexível Cobre PVC 70°C ${fmtSection(mm2)} mm²`,
      'm',
      totalMeters,
      `${Array.from(entry.notes).join(' + ')} • +${electrical.cableWastePct}% sobra`
    );
  }

  // 2) Disjuntores CA
  let maxBreakerAmps = 0;
  for (const [key, entry] of breakersByKey.entries()) {
    if (entry.amps > maxBreakerAmps) maxBreakerAmps = entry.amps;
    pushCatalogLine(
      key,
      `Disjuntor CA ${entry.poles}P ${entry.amps}A`,
      'un',
      entry.qty,
      Array.from(entry.notes).join(' | ')
    );
  }

  // 3) DPS CA
  pushCatalogLine(
    dpsKey,
    'DPS Classe II 275V 20kA (por polo)',
    'un',
    meta.dpsPoles,
    `Proteção contra surtos CA — ${meta.label}`
  );

  // 4) String Box CC (opcional)
  if (electrical.includeDcStringBox) {
    const totalMppts = validInverters.reduce(
      (sum, inv) =>
        sum + Math.max(1, Math.round(inv.mpptCount || 1)) * Math.max(1, Math.round(inv.quantity)),
      0
    );
    pushCatalogLine(
      'string_box:caixa',
      'Caixa String Box CC (IP65)',
      'un',
      totalUnits,
      `${totalUnits} unidade(s) — proteção lado CC`
    );
    pushCatalogLine(
      'dps_cc:1000V',
      'DPS CC 1000V por MPPT',
      'un',
      totalMppts,
      `${totalMppts} MPPT(s) protegidos`
    );
  }

  // 5) Quadro Elétrico: QGBT Metálico com barramento quando há disjuntor Caixa Moldada (> 100A)
  if (maxBreakerAmps > 100 || (totalUnits > 1 && totalCurrentA > 100)) {
    const boardRating = Math.max(maxBreakerAmps, Math.ceil(totalCurrentA * 1.15));
    if (boardRating <= 250) {
      pushCatalogLine(
        'quadro:qgbt_250',
        'Quadro Metálico / QGBT c/ Barramento de Cobre até 250A',
        'un',
        1,
        `Dimensionado para disjuntor caixa moldada (${maxBreakerAmps}A) e barramento ≥ ${boardRating}A`,
        1850
      );
    } else if (boardRating <= 400) {
      pushCatalogLine(
        'quadro:qgbt_400',
        'Quadro Metálico / QGBT c/ Barramento de Cobre até 400A',
        'un',
        1,
        `Dimensionado para disjuntor caixa moldada (${maxBreakerAmps}A) e barramento ≥ ${boardRating}A`,
        2950
      );
    } else {
      pushCatalogLine(
        'quadro:qgbt_630',
        'Quadro Metálico / QGBT c/ Barramento de Cobre até 630A',
        'un',
        1,
        `Dimensionado para disjuntor caixa moldada (${maxBreakerAmps}A) e barramento ≥ ${boardRating}A`,
        4400
      );
    }
  } else {
    const enclosureKey = enclosureKeyFor(totalDinModules);
    pushCatalogLine(
      enclosureKey,
      `Quadro de Distribuição (${enclosureKey.split(':')[1]} módulos DIN)`,
      'un',
      1,
      `Ocupação estimada: ${totalDinModules} polos (+20% reserva)`
    );
  }

  // 6) Eletrodutos + acessório percentual (omitido quando método é Eletrocalha / Leito)
  if (method !== 'E_F') {
    let conduitSubtotal = 0;
    for (const [key, entry] of conduitsByKey.entries()) {
      const totalMeters = Math.ceil(entry.meters * wasteFactor);
      conduitSubtotal += pushCatalogLine(
        key,
        `Eletroduto ${CONDUIT_MATERIAL_LABELS[electrical.conduitMaterial]} ${entry.size}`,
        'm',
        totalMeters,
        `${Array.from(entry.notes).join(' + ')} • +${electrical.cableWastePct}% sobra`
      );
    }

    if (conduitSubtotal > 0 && accessoriesPct > 0) {
      const accessoriesValue = round2((conduitSubtotal * accessoriesPct) / 100);
      lines.push({
        id: makeAutoId('acessorios', idx++),
        description: 'Conexões, curvas, luvas e fixações de eletroduto',
        unit: 'vb',
        quantity: 1,
        unitPriceBrl: accessoriesValue,
        source: 'auto',
        note: `${fmtPtBr(accessoriesPct, 0)}% sobre subtotal de eletrodutos (${fmtPtBr(conduitSubtotal)})`,
      });
    }
  }

  return { lines, warnings, summaries };
}
