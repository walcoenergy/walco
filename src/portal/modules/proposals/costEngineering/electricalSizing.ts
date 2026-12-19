import type {
  CatalogItem,
  CircuitSizingSummary,
  ConduitMaterial,
  CostElectricalConfig,
  CostLine,
  GridType,
} from './costTypes';

export const STANDARD_BREAKERS_A = [
  10, 16, 20, 25, 32, 40, 50, 63, 70, 80, 100, 125, 150, 175, 200, 225, 250, 300, 350, 400, 500,
  630,
] as const;

export const CABLE_SECTIONS_MM2 = [
  2.5, 4, 6, 10, 16, 25, 35, 50, 70, 95, 120, 150, 185, 240,
] as const;

// NBR 5410 Tabela 36 — Método B1, cobre, isolação PVC 70°C
const AMPACITY_2_LOADED: Record<number, number> = {
  2.5: 24,
  4: 32,
  6: 41,
  10: 57,
  16: 76,
  25: 101,
  35: 125,
  50: 151,
  70: 192,
  95: 232,
  120: 269,
  150: 309,
  185: 353,
  240: 415,
};

const AMPACITY_3_LOADED: Record<number, number> = {
  2.5: 21,
  4: 28,
  6: 36,
  10: 50,
  16: 68,
  25: 89,
  35: 110,
  50: 134,
  70: 171,
  95: 207,
  120: 239,
  150: 262,
  185: 296,
  240: 346,
};

// Fator de correção de temperatura conservador (40°C ambiente)
export const TEMP_CORRECTION = 0.87;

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

export interface CircuitSizingInput {
  currentA: number;
  lengthM: number;
  grid: GridType;
  voltageDropMaxPct: number;
  recommendedCableMm2?: number | null;
  recommendedBreakerA?: number | null;
}

export interface CircuitSizingResult {
  ib: number;
  breakerA: number;
  breakerPoles: 2 | 3;
  phaseMm2: number;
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

  const ib = currentA * 1.25;
  const { breakerA: calcBreaker, exceeded } = nextBreakerA(ib);
  let breakerA = calcBreaker;

  if (exceeded) {
    warnings.push(
      `Corrente de projeto Ib=${fmtPtBr(ib)} A excede disjuntor padrão de 630 A. Revisão de engenharia necessária.`
    );
  }

  const recBreaker = Number(input.recommendedBreakerA ?? 0);
  if (Number.isFinite(recBreaker) && recBreaker > 0) {
    if (recBreaker >= ib) {
      breakerA = recBreaker;
    } else {
      warnings.push(
        `Disjuntor recomendado pelo fabricante (${recBreaker} A) está abaixo de 125% da corrente nominal (Ib=${fmtPtBr(ib)} A). Mantido ${breakerA} A pela NBR 5410.`
      );
    }
  }

  const ampTable = meta.loaded === 3 ? AMPACITY_3_LOADED : AMPACITY_2_LOADED;
  const k = meta.formula === 'tri' ? Math.sqrt(3) : 2;

  const calcDrop = (s: number) => ((k * RESISTIVITY_OHM_MM2_M * lengthM * ib) / (s * meta.vLine)) * 100;

  let chosenSection: number | null = null;
  for (const s of CABLE_SECTIONS_MM2) {
    const correctedAmp = ampTable[s] * TEMP_CORRECTION;
    const drop = calcDrop(s);
    if (correctedAmp >= breakerA && drop <= dropMax) {
      chosenSection = s;
      break;
    }
  }

  let phaseMm2 = chosenSection ?? 240;
  if (chosenSection === null) {
    warnings.push(
      `Nenhum cabo unipolar até 240 mm² atendeu simultaneamente ampacidade (>= ${breakerA} A) e queda de tensão (<= ${fmtPtBr(dropMax, 1)}%). Avaliar condutores em paralelo ou revisão de engenharia.`
    );
  }

  const recCable = Number(input.recommendedCableMm2 ?? 0);
  if (Number.isFinite(recCable) && recCable > 0) {
    const minRec = roundUpToStandardSection(Math.max(2.5, recCable));
    if (minRec > phaseMm2) {
      phaseMm2 = minRec;
    }
  }

  if (phaseMm2 < 2.5) phaseMm2 = 2.5;
  const peMm2 = peSectionMm2(phaseMm2);
  const voltageDropPct = round2(calcDrop(phaseMm2));

  return {
    ib: round2(ib),
    breakerA,
    breakerPoles: meta.breakerPoles,
    phaseMm2,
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
    (inv) => (Number(inv.quantity) || 0) > 0 && ((Number(inv.acPowerKw) || 0) > 0 || (Number(inv.maxAcCurrentA) || 0) > 0)
  );

  if (validInverters.length === 0) {
    return {
      lines: [],
      warnings: ['Informe ao menos um inversor com potência CA (kW) ou corrente máxima (A).'],
      summaries: [],
    };
  }

  const meta = GRID_INFO[electrical.grid];
  const wasteFactor = 1 + Math.max(0, Number(electrical.cableWastePct) || 0) / 100;
  const invToQdc = Math.max(0, Number(electrical.inverterToQdcM) || 0);
  const qdcToConn = Math.max(0, Number(electrical.qdcToConnectionM) || 0);
  const dropMax = Math.max(0.5, Number(electrical.voltageDropMaxPct) || 2);
  const accessoriesPct = Math.max(0, Number(electrical.conduitAccessoriesPct) || 0);

  const totalUnits = validInverters.reduce((sum, inv) => sum + Math.max(0, Math.round(inv.quantity)), 0);
  const totalCurrentA = validInverters.reduce((sum, inv) => {
    const unitI = inverterCurrentA(inv.acPowerKw, electrical.grid, inv.maxAcCurrentA);
    return sum + unitI * Math.max(0, Math.round(inv.quantity));
  }, 0);

  const cableMetersBySection = new Map<number, { meters: number; notes: Set<string> }>();
  const addCable = (mm2: number, rawMeters: number, note: string) => {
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

  if (totalUnits === 1) {
    const inv = validInverters[0];
    const lengthM = invToQdc + qdcToConn;
    const unitI = inverterCurrentA(inv.acPowerKw, electrical.grid, inv.maxAcCurrentA);
    const sized = sizeCircuit({
      currentA: unitI,
      lengthM,
      grid: electrical.grid,
      voltageDropMaxPct: dropMax,
      recommendedCableMm2: inv.recommendedCableMm2,
      recommendedBreakerA: inv.recommendedBreakerA,
    });
    const circuitLabel = inv.label.trim() || `Inversor ${inv.acPowerKw} kW`;
    const cablesArr = [
      ...Array<number>(meta.phases + meta.neutral).fill(sized.phaseMm2),
      sized.peMm2,
    ];
    const conduit = conduitSizeFor(cablesArr);
    const note = `Ib=${fmtPtBr(sized.ib)}A • In=${sized.breakerA}A • ΔV=${fmtPtBr(sized.voltageDropPct)}% • NBR 5410 B1`;

    addCable(sized.phaseMm2, (meta.phases + meta.neutral) * lengthM, `${circuitLabel} (F/N)`);
    addCable(sized.peMm2, lengthM, `${circuitLabel} (PE)`);
    addBreaker(sized.breakerPoles, sized.breakerA, 1, note);
    addConduit(conduit.size, lengthM * conduit.runs, `${circuitLabel} (${conduit.runs}x ${conduit.size})`);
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
      peMm2: sized.peMm2,
      voltageDropPct: sized.voltageDropPct,
      conduitSize: conduit.size,
      conduitRuns: conduit.runs,
      warnings: sized.warnings,
    });
  } else {
    // Múltiplas unidades: circuito individual até o QDC + circuito geral até conexão
    for (const inv of validInverters) {
      const qty = Math.max(0, Math.round(inv.quantity));
      const unitI = inverterCurrentA(inv.acPowerKw, electrical.grid, inv.maxAcCurrentA);
      const sized = sizeCircuit({
        currentA: unitI,
        lengthM: invToQdc,
        grid: electrical.grid,
        voltageDropMaxPct: dropMax,
        recommendedCableMm2: inv.recommendedCableMm2,
        recommendedBreakerA: inv.recommendedBreakerA,
      });
      const circuitLabel = inv.label.trim() || `Inversor ${inv.acPowerKw} kW`;
      const cablesArr = [
        ...Array<number>(meta.phases + meta.neutral).fill(sized.phaseMm2),
        sized.peMm2,
      ];
      const conduit = conduitSizeFor(cablesArr);
      const note = `${circuitLabel}: Ib=${fmtPtBr(sized.ib)}A • In=${sized.breakerA}A • ΔV=${fmtPtBr(sized.voltageDropPct)}% • NBR 5410 B1`;

      addCable(sized.phaseMm2, (meta.phases + meta.neutral) * invToQdc * qty, `${circuitLabel} (F/N)`);
      addCable(sized.peMm2, invToQdc * qty, `${circuitLabel} (PE)`);
      addBreaker(sized.breakerPoles, sized.breakerA, qty, note);
      addConduit(
        conduit.size,
        invToQdc * conduit.runs * qty,
        `${circuitLabel} (${conduit.runs}x ${conduit.size})`
      );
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
        peMm2: sized.peMm2,
        voltageDropPct: sized.voltageDropPct,
        conduitSize: conduit.size,
        conduitRuns: conduit.runs,
        warnings: sized.warnings,
      });
    }

    // Circuito geral: QDC -> Ponto de conexão
    const generalSized = sizeCircuit({
      currentA: totalCurrentA,
      lengthM: qdcToConn,
      grid: electrical.grid,
      voltageDropMaxPct: dropMax,
    });
    const generalCables = [
      ...Array<number>(meta.phases + meta.neutral).fill(generalSized.phaseMm2),
      generalSized.peMm2,
    ];
    const generalConduit = conduitSizeFor(generalCables);
    const generalNote = `Geral: Ib=${fmtPtBr(generalSized.ib)}A • In=${generalSized.breakerA}A • ΔV=${fmtPtBr(generalSized.voltageDropPct)}% • NBR 5410 B1`;

    addCable(generalSized.phaseMm2, (meta.phases + meta.neutral) * qdcToConn, 'Circuito Geral (F/N)');
    addCable(generalSized.peMm2, qdcToConn, 'Circuito Geral (PE)');
    addConduit(
      generalConduit.size,
      qdcToConn * generalConduit.runs,
      `Circuito Geral (${generalConduit.runs}x ${generalConduit.size})`
    );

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
      peMm2: generalSized.peMm2,
      voltageDropPct: generalSized.voltageDropPct,
      conduitSize: generalConduit.size,
      conduitRuns: generalConduit.runs,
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
    note?: string
  ): number => {
    const cat = catMap.get(catalogKey);
    const unitPrice = cat ? Number(cat.price_brl) || 0 : 0;
    const priceMissing = !cat || unitPrice <= 0;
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
      `Cabo Flexível 0,6/1kV ${fmtSection(mm2)} mm² (fases/neutro/terra)`,
      'm',
      totalMeters,
      `${Array.from(entry.notes).join(' + ')} • +${electrical.cableWastePct}% sobra`
    );
  }

  // 2) Disjuntores CA
  for (const [key, entry] of breakersByKey.entries()) {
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
      (sum, inv) => sum + Math.max(1, Math.round(inv.mpptCount || 1)) * Math.max(1, Math.round(inv.quantity)),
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

  // 5) Quadro QDC
  const enclosureKey = enclosureKeyFor(totalDinModules);
  pushCatalogLine(
    enclosureKey,
    `Quadro de Distribuição (${enclosureKey.split(':')[1]} módulos DIN)`,
    'un',
    1,
    `Ocupação estimada: ${totalDinModules} polos (+20% reserva)`
  );

  // 6) Eletrodutos + acessório percentual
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

  return { lines, warnings, summaries };
}
