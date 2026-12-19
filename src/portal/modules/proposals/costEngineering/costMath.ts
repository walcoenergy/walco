import type { ProposalCategory } from '../proposalTypes';
import type {
  CatalogItem,
  CostLine,
  CostSheetTotals,
  KitPricingMode,
  ProposalCostSheet,
} from './costTypes';

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

export function lineTotal(line: Pick<CostLine, 'quantity' | 'unitPriceBrl'>): number {
  const q = Number(line.quantity) || 0;
  const p = Number(line.unitPriceBrl) || 0;
  return round2(Math.max(0, q) * Math.max(0, p));
}

export function kwpFromSheet(sheet: ProposalCostSheet): number {
  if (sheet.kit.includeKwpDivision === false) return 0;
  const wp = Math.max(0, Number(sheet.kit.moduleWp) || 0);
  const qty = Math.max(0, Number(sheet.kit.moduleQuantity) || 0);
  const fromModules = round2((wp * qty) / 1000);
  if (fromModules > 0) return fromModules;
  return round2(Math.max(0, Number(sheet.kit.customKwp) || 0));
}

export function computeCostSheetTotals(
  sheet: ProposalCostSheet,
  kwpOverride?: number
): CostSheetTotals {
  const warnings: string[] = [];
  const kwp = kwpOverride !== undefined ? kwpOverride : kwpFromSheet(sheet);

  const kitItemsTotal = round2(sheet.kit.items.reduce((sum, l) => sum + lineTotal(l), 0));
  const kitTotal =
    sheet.kit.pricingMode === 'itemizado'
      ? kitItemsTotal
      : round2(Math.max(0, Number(sheet.kit.priceBrl) || 0) + kitItemsTotal);
  const insumosTotal = round2(sheet.insumos.reduce((sum, l) => sum + lineTotal(l), 0));
  const laborDirect = round2(sheet.labor.direct.reduce((sum, l) => sum + lineTotal(l), 0));
  const laborIndirect = round2(sheet.labor.indirect.reduce((sum, l) => sum + lineTotal(l), 0));
  const laborSubtotal = round2(laborDirect + laborIndirect);

  const contingencyPct = Math.max(0, Number(sheet.financial.contingencyPct) || 0);
  let bdiPct = Math.max(0, Number(sheet.financial.bdiPct) || 0);
  let taxPct = Math.max(0, Number(sheet.financial.taxPct) || 0);

  if (bdiPct + taxPct >= 95) {
    warnings.push(
      'Soma de BDI + Impostos excede 95%. Os percentuais foram limitados para evitar divisão inválida.'
    );
    const scale = 94.99 / (bdiPct + taxPct);
    bdiPct = round2(bdiPct * scale);
    taxPct = round2(taxPct * scale);
  }

  let materialDirect = 0;
  let markupBase = 0;

  if (sheet.financial.regime === 'mo_only') {
    materialDirect = round2(kitTotal + insumosTotal);
    markupBase = laborSubtotal;
  } else if (sheet.financial.regime === 'insumos_mo') {
    materialDirect = kitTotal;
    markupBase = round2(insumosTotal + laborSubtotal);
  } else {
    materialDirect = 0;
    markupBase = round2(kitTotal + insumosTotal + laborSubtotal);
  }

  const contingency = round2(markupBase * (contingencyPct / 100));
  const denom = 1 - (bdiPct + taxPct) / 100;
  const salePrice = denom > 0 ? round2((markupBase + contingency) / denom) : 0;
  const taxBrl = round2(salePrice * (taxPct / 100));
  const bdiBrl = round2(salePrice * (bdiPct / 100));
  const grandTotal = round2(materialDirect + salePrice);
  const perKwp = kwp > 0 ? round2(grandTotal / kwp) : 0;

  const factor = markupBase > 0 ? salePrice / markupBase : 0;
  let blockKit = 0;
  let blockInfra = 0;
  let blockServices = 0;

  if (sheet.financial.regime === 'mo_only') {
    blockKit = kitTotal;
    blockInfra = insumosTotal;
    blockServices = salePrice;
  } else if (sheet.financial.regime === 'insumos_mo') {
    blockKit = kitTotal;
    blockInfra = round2(insumosTotal * factor);
    blockServices = round2(laborSubtotal * factor);
  } else {
    blockKit = round2(kitTotal * factor);
    blockInfra = round2(insumosTotal * factor);
    blockServices = round2(laborSubtotal * factor);
  }

  // Garante que a soma dos 3 blocos feche exatamente no grandTotal
  blockServices = round2(grandTotal - blockKit - blockInfra);

  return {
    kitTotal,
    insumosTotal,
    laborDirect,
    laborIndirect,
    laborSubtotal,
    materialDirect,
    markupBase,
    contingency,
    salePrice,
    taxBrl,
    bdiBrl,
    grandTotal,
    perKwp,
    warnings,
    blocks: {
      kit: blockKit,
      infra: blockInfra,
      services: blockServices,
    },
  };
}

function makeLineId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function parseLegacyOriginalTotalFromNote(note?: string): number {
  if (!note) return 0;
  const match = /valor\s+(?:original|ref\.?)\s+r?\$?\s*([\d.]+,\d{2}|\d+(?:\.\d{1,2})?)/i.exec(note);
  if (!match) return 0;
  const raw = match[1].trim();
  const normalized = raw.includes(',') ? raw.replace(/\./g, '').replace(',', '.') : raw;
  const val = Number(normalized);
  return Number.isFinite(val) && val > 0 ? round2(val) : 0;
}

export function resolveItemReferenceUnitPrice(line: CostLine): number {
  const activeUnit = Number(line.unitPriceBrl) || 0;
  if (activeUnit > 0) return round2(activeUnit);

  const origUnit = Number(line.originalUnitPriceBrl) || 0;
  if (origUnit > 0) return round2(origUnit);

  const legacyTotal = parseLegacyOriginalTotalFromNote(line.note);
  if (legacyTotal > 0) {
    const qty = Math.max(1, Number(line.quantity) || 1);
    return round2(legacyTotal / qty);
  }
  return 0;
}

export function switchKitPricingMode(
  sheet: ProposalCostSheet,
  targetMode: KitPricingMode
): ProposalCostSheet {
  const currentMode: KitPricingMode = sheet.kit.pricingMode ?? 'fechado';
  if (currentMode === targetMode) return sheet;

  if (targetMode === 'itemizado') {
    const items = sheet.kit.items.map((it) => {
      const unit = resolveItemReferenceUnitPrice(it);
      const isGenericKitNote =
        !it.note ||
        it.note.trim() === 'Incluso no kit' ||
        /incluso no kit$/i.test(it.note.trim());
      return {
        ...it,
        unitPriceBrl: unit,
        originalUnitPriceBrl: unit > 0 ? unit : it.originalUnitPriceBrl,
        note: isGenericKitNote ? undefined : it.note,
      };
    });
    return {
      ...sheet,
      kit: {
        ...sheet.kit,
        pricingMode: 'itemizado',
        priceBrl: 0,
        items,
      },
    };
  }

  const itemsSum = round2(sheet.kit.items.reduce((s, it) => s + lineTotal(it), 0));
  const items = sheet.kit.items.map((it) => {
    const origUnit =
      Number(it.unitPriceBrl) > 0
        ? round2(Number(it.unitPriceBrl))
        : Number(it.originalUnitPriceBrl) > 0
          ? round2(Number(it.originalUnitPriceBrl))
          : undefined;
    const origTot =
      origUnit && origUnit > 0 ? round2(origUnit * Math.max(0, Number(it.quantity) || 0)) : 0;
    return {
      ...it,
      unitPriceBrl: 0,
      originalUnitPriceBrl: origUnit,
      note:
        origTot > 0
          ? `Valor ref. R$ ${origTot.toFixed(2).replace('.', ',')} — incluso no kit`
          : 'Incluso no kit',
    };
  });

  return {
    ...sheet,
    kit: {
      ...sheet.kit,
      pricingMode: 'fechado',
      priceBrl: itemsSum > 0 ? itemsSum : sheet.kit.priceBrl,
      items,
    },
  };
}

export function createDefaultCostSheet(
  catalog: CatalogItem[],
  category: ProposalCategory = 'solar_bess'
): ProposalCostSheet {
  const isSolar = category === 'solar_bess';
  const byKey = new Map(catalog.map((it) => [it.item_key, it]));
  const param = (key: string, fallback: number): number => {
    const found = byKey.get(key);
    const val = found ? Number(found.price_brl) : NaN;
    return Number.isFinite(val) && val >= 0 ? val : fallback;
  };
  const itemPrice = (key: string, fallback: number): number => {
    const found = byKey.get(key);
    const val = found && found.is_active ? Number(found.price_brl) : NaN;
    return Number.isFinite(val) && val >= 0 ? val : fallback;
  };

  return {
    version: 1,
    kit: {
      supplier: '',
      description: '',
      priceBrl: 0,
      pricingMode: isSolar ? 'fechado' : 'itemizado',
      includeKwpDivision: isSolar,
      customKwp: null,
      moduleWp: 0,
      moduleQuantity: 0,
      items: [],
    },
    electrical: {
      grid: 'tri_380',
      inverters: [
        {
          id: makeLineId('inv'),
          label: '',
          quantity: 1,
          acPowerKw: 0,
          maxAcCurrentA: null,
          recommendedCableMm2: null,
          recommendedBreakerA: null,
          mpptCount: 2,
        },
      ],
      inverterToQdcM: param('param:inversor_ate_qdc_m', 5),
      qdcToConnectionM: param('param:qdc_ate_conexao_m', 20),
      conduitMaterial: 'pvc_rigido',
      cableInsulation: 'hepr_90',
      installMethod: 'B1',
      neutralMode: 'auto_nbr',
      maxSingleCableMm2: 95,
      includeGeneralBreaker: null,
      includeDcStringBox: false,
      voltageDropMaxPct: param('param:queda_tensao_max_pct', 2),
      cableWastePct: param('param:sobra_cabo_pct', 10),
      conduitAccessoriesPct: param('param:acessorios_eletroduto_pct', 30),
    },
    insumos: [],
    labor: {
      direct: isSolar
        ? [
            {
              id: makeLineId('mo'),
              description: 'Instalação eletromecânica (por módulo)',
              unit: 'mod',
              quantity: 0,
              unitPriceBrl: itemPrice('mo:instalacao_modulo', 170),
              catalogKey: 'mo:instalacao_modulo',
              source: 'auto',
            },
            {
              id: makeLineId('mo'),
              description: 'Transporte e limpeza da obra',
              unit: 'dia',
              quantity: 1,
              unitPriceBrl: itemPrice('mo:transporte_limpeza_dia', 454.95),
              catalogKey: 'mo:transporte_limpeza_dia',
              source: 'auto',
            },
          ]
        : [
            {
              id: makeLineId('mo'),
              description: 'Execução / Mão de obra técnica',
              unit: 'vb',
              quantity: 1,
              unitPriceBrl: 0,
              source: 'manual',
            },
            {
              id: makeLineId('mo'),
              description: 'Transporte e limpeza da obra',
              unit: 'dia',
              quantity: 1,
              unitPriceBrl: itemPrice('mo:transporte_limpeza_dia', 454.95),
              source: 'manual',
            },
          ],
      indirect: [
        {
          id: makeLineId('rat'),
          description: 'Ferramentas manuais [rateio]',
          unit: 'un',
          quantity: 1,
          unitPriceBrl: itemPrice('rateio:ferramentas', 15),
          catalogKey: 'rateio:ferramentas',
          source: 'auto',
        },
        {
          id: makeLineId('rat'),
          description: 'EPI [rateio]',
          unit: 'un',
          quantity: 1,
          unitPriceBrl: itemPrice('rateio:epi', 10),
          catalogKey: 'rateio:epi',
          source: 'auto',
        },
        {
          id: makeLineId('rat'),
          description: 'Supervisão de campo [rateio]',
          unit: 'un',
          quantity: 1,
          unitPriceBrl: itemPrice('rateio:supervisao', 25),
          catalogKey: 'rateio:supervisao',
          source: 'auto',
        },
        {
          id: makeLineId('rat'),
          description: 'Mobilização / logística [rateio]',
          unit: 'un',
          quantity: 1,
          unitPriceBrl: itemPrice('rateio:mobilizacao', 15),
          catalogKey: 'rateio:mobilizacao',
          source: 'auto',
        },
      ],
    },
    financial: {
      contingencyPct: param('param:contingencia_pct', 3.2),
      bdiPct: param('param:bdi_pct', 19),
      taxPct: param('param:impostos_pct', 16.33),
      regime: 'mo_only',
    },
    clientPresentation: 'tres_blocos',
    sizingWarnings: [],
    updatedAt: new Date().toISOString(),
  };
}

export function refreshLaborQuantities(sheet: ProposalCostSheet): ProposalCostSheet {
  const modQty = Math.max(0, Math.round(Number(sheet.kit.moduleQuantity) || 0));
  return {
    ...sheet,
    labor: {
      ...sheet.labor,
      direct: sheet.labor.direct.map((line) => {
        if (line.source !== 'auto') return line;
        if (line.catalogKey === 'mo:instalacao_modulo') {
          return { ...line, quantity: modQty };
        }
        if (line.catalogKey === 'mo:transporte_limpeza_dia') {
          return { ...line, quantity: Math.max(1, Math.ceil(modQty / 12)) };
        }
        return line;
      }),
    },
  };
}
