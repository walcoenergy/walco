import type { ProposalCategory, ProposalInvestmentItem, ProposalScopeItem } from '../proposalTypes';
import type { ConduitMaterial, CostLine, CostSheetTotals, GridType, ProposalCostSheet } from './costTypes';

function makeSyncId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function normalizeText(value: string): string {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .trim();
}

function round2(n: number): number {
  return Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;
}

const GRID_NOTE_LABELS: Record<GridType, string> = {
  tri_380: 'Tensão trifásica 380V conforme padrão local',
  tri_220: 'Tensão trifásica 220V conforme padrão local',
  bi_220: 'Tensão bifásica 220V conforme padrão local',
  mono_220: 'Tensão monofásica 220V conforme padrão local',
};

const CONDUIT_NOTE_LABELS: Record<ConduitMaterial, string> = {
  pvc_rigido: 'PVC rígido',
  copex: 'Copex flexível',
  zincado: 'eletroduto zincado',
  galvanizado: 'eletroduto galvanizado',
};

const RE_STRUCTURE = /fixacao|estrutura|telha|trilho|gancho|perfil|grampo|parafuso|laje|solo|carport/;
const RE_MODULE = /modulo|painel|placa/;
const RE_INVERTER = /inversor|microinversor/;
const RE_PROTECTION = /dps|disjuntor|quadro|qdc|string\s*box|protecao|secciona|fusivel|barramento|\bidr\b|\bdr\b/;
const RE_CABLE = /cabo|condutor|fio|mc4|conector|terminal|aterramento/;
const RE_CONDUIT =
  /eletroduto|copex|sealtubo|condulete|abracadeira|conexoes|curva|luva|miscelanea|unidut|caixa de passagem|fita|bucha|fixacao/;

const RE_STANDARD_LABOR =
  /instalacao eletromecanica|execucao \/ mao de obra tecnica|transporte e limpeza|comissionamento|mobilizacao|mao de obra|montagem|\[rateio\]/;
const RE_INTERNAL_LEAK = /\[rateio\]|\bbdi\b|\bimposto|\bcontingencia|por modulo|transporte e limpeza/;
const RE_FREIGHT_LINE = /^frete\b|transporte do fornecedor/;

type KitGroup = 'structure' | 'module' | 'inverter' | 'protection' | 'cable' | 'other';
type InsumoGroup = 'protection' | 'cable' | 'conduit' | 'other';

function classifyKitItem(line: CostLine): KitGroup {
  const text = normalizeText(line.description);
  // Estrutura ANTES de módulo pois "KIT FIXAÇÃO ... PARA 4 MÓDULOS" contém "módulos"
  if (RE_STRUCTURE.test(text)) return 'structure';
  if (RE_MODULE.test(text)) return 'module';
  if (RE_INVERTER.test(text)) return 'inverter';
  if (RE_PROTECTION.test(text)) return 'protection';
  if (RE_CABLE.test(text)) return 'cable';
  return 'other';
}

function classifyInsumoItem(line: CostLine): InsumoGroup {
  const text = normalizeText(line.description);
  if (RE_PROTECTION.test(text)) return 'protection';
  if (RE_CABLE.test(text)) return 'cable';
  if (RE_CONDUIT.test(text)) return 'conduit';
  return 'other';
}

function isStandardLabor(line: CostLine): boolean {
  if (line.catalogKey === 'mo:instalacao_modulo' || line.catalogKey === 'mo:transporte_limpeza_dia') {
    return true;
  }
  const text = normalizeText(line.description);
  return RE_STANDARD_LABOR.test(text);
}

function formatQty(raw: number | undefined, fallback = 1): string {
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) return String(fallback);
  if (Math.abs(n - Math.round(n)) < 0.001) return String(Math.round(n));
  return String(round2(n)).replace('.', ',');
}

function formatUnit(raw: string | undefined, fallback = 'un'): string {
  const clean = (raw || '').trim().toLowerCase();
  return clean || fallback;
}

function detectBreakerLabel(lines: CostLine[]): string | null {
  for (const line of lines) {
    const text = normalizeText(line.description);
    if (!/disjuntor/.test(text)) continue;
    const match = /\b([1-4]\s*p)\s*(\d+(?:[.,]\d+)?\s*a)\b/i.exec(line.description);
    if (match) {
      return `Disjuntor ${match[1].replace(/\s+/g, '').toUpperCase()} ${match[2].replace(/\s+/g, '').toUpperCase()}`;
    }
    const ampOnly = /\b(\d+)\s*a\b/i.exec(line.description);
    if (ampOnly) {
      return `Disjuntor ${ampOnly[1]}A`;
    }
  }
  return null;
}

function detectHasQdc(lines: CostLine[]): boolean {
  return lines.some((l) => /quadro|qdc/.test(normalizeText(l.description)));
}

function detectSolarCableSection(lines: CostLine[]): string {
  for (const line of lines) {
    const text = normalizeText(line.description);
    if (!/cabo\s*solar/.test(text)) continue;
    const match = /\b(\d+(?:[.,]\d+)?)\s*mm/i.exec(line.description);
    if (match) {
      return `${match[1].replace('.', ',')} mm²`;
    }
  }
  return '6 mm²';
}

function extractAcCableSections(lines: CostLine[]): string[] {
  const found = new Set<number>();
  for (const line of lines) {
    const text = normalizeText(line.description);
    if (!/cabo|condutor|fio/.test(text) || /solar/.test(text)) continue;
    const match = /\b(\d+(?:[.,]\d+)?)\s*mm/i.exec(line.description);
    if (match) {
      const val = Number(match[1].replace(',', '.'));
      if (Number.isFinite(val) && val > 0) found.add(val);
    }
  }
  return Array.from(found)
    .sort((a, b) => a - b)
    .map((n) => `${String(n).replace('.', ',')} mm²`);
}

function detectRoofLabel(lines: CostLine[]): string | null {
  const joined = normalizeText(lines.map((l) => l.description).join(' '));
  if (/ceramica|colonial|barro/.test(joined)) return 'telha cerâmica';
  if (/metalica|trapezoidal|zipada|aluzinc|galvalume/.test(joined)) return 'telha metálica';
  if (/fibrocimento|ondulada|eternit/.test(joined)) return 'telha de fibrocimento';
  if (/laje/.test(joined)) return 'laje';
  if (/carport|estacionamento/.test(joined)) return 'estrutura tipo carport';
  if (/solo/.test(joined)) return 'estrutura de solo';
  return null;
}

function isSafeCustomExtra(line: CostLine): boolean {
  const desc = line.description.trim();
  if (!desc) return false;
  const norm = normalizeText(desc);
  if (RE_INTERNAL_LEAK.test(norm)) return false;
  return true;
}

function buildNonSolarClientScope(
  sheet: ProposalCostSheet,
  category: ProposalCategory
): ProposalScopeItem[] {
  const scope: ProposalScopeItem[] = [];

  const validMaterialItems = sheet.kit.items.filter((item) => {
    const desc = item.description.trim();
    if (!desc) return false;
    const norm = normalizeText(desc);
    if (RE_FREIGHT_LINE.test(norm) || RE_INTERNAL_LEAK.test(norm)) return false;
    return true;
  });

  if (validMaterialItems.length > 0) {
    for (const item of validMaterialItems) {
      scope.push({
        id: makeSyncId('sc'),
        description: item.description.trim(),
        unit: formatUnit(item.unit, 'un'),
        quantity: formatQty(item.quantity, 1),
        included: false,
        unitPriceBrl: 0,
        notes: 'Fornecimento conforme especificação técnica',
      });
    }
  } else if (sheet.kit.description.trim()) {
    scope.push({
      id: makeSyncId('sc'),
      description: sheet.kit.description.trim(),
      unit: 'cj',
      quantity: '1',
      included: false,
      unitPriceBrl: 0,
      notes: 'Fornecimento conforme especificação técnica',
    });
  }

  if (sheet.insumos.length > 0) {
    scope.push({
      id: makeSyncId('sc'),
      description: 'Materiais Elétricos Complementares e Infraestrutura de Interligação',
      unit: 'cj',
      quantity: '1',
      included: true,
      unitPriceBrl: 0,
      notes: 'Cabos, proteções, eletrodutos e conexões dimensionados conforme NBR 5410',
    });
  }

  if (category === 'adequacao_rsd') {
    scope.push(
      {
        id: makeSyncId('sc'),
        description: 'Projeto / Memorial Técnico de Adequação RSD e ART de Execução',
        unit: 'serv',
        quantity: '1',
        included: true,
        unitPriceBrl: 0,
        notes: 'Documentação técnica conforme NBR 16690 e normas do Corpo de Bombeiros',
      },
      {
        id: makeSyncId('sc'),
        description: 'Instalação Eletromecânica, Interligação e Testes de Desligamento Rápido (RSD)',
        unit: 'serv',
        quantity: '1',
        included: true,
        unitPriceBrl: 0,
        notes: 'Montagem especializada (NR-10/NR-35), ensaios funcionais de emergência e comissionamento',
      }
    );
  } else if (category === 'projetos_laudos') {
    scope.push({
      id: makeSyncId('sc'),
      description: 'Elaboração de Projeto Elétrico Executivo, Memoriais e Emissão de ART',
      unit: 'serv',
      quantity: '1',
      included: true,
      unitPriceBrl: 0,
      notes: 'Documentação técnica completa conforme normas ABNT e exigências da distribuidora',
    });
  } else if (category === 'infraestrutura') {
    scope.push(
      {
        id: makeSyncId('sc'),
        description: 'Projeto Executivo, ART e Acompanhamento Técnico',
        unit: 'serv',
        quantity: '1',
        included: true,
        unitPriceBrl: 0,
        notes: 'Dimensionamento e documentação técnica conforme normas vigentes',
      },
      {
        id: makeSyncId('sc'),
        description: 'Execução de Infraestrutura Elétrica, Montagem e Comissionamento',
        unit: 'serv',
        quantity: '1',
        included: true,
        unitPriceBrl: 0,
        notes: 'Execução por equipe qualificada (NR-10/NR-35) e testes operacionais completos',
      }
    );
  } else {
    scope.push(
      {
        id: makeSyncId('sc'),
        description: 'Responsabilidade Técnica, ART e Documentação de Serviço',
        unit: 'serv',
        quantity: '1',
        included: true,
        unitPriceBrl: 0,
        notes: 'Conformidade técnica integral com ABNT NBR 5410 e normas aplicáveis',
      },
      {
        id: makeSyncId('sc'),
        description: 'Execução Completa dos Serviços Elétricos, Testes e Comissionamento',
        unit: 'serv',
        quantity: '1',
        included: true,
        unitPriceBrl: 0,
        notes: 'Montagem por equipe qualificada (NR-10/NR-35) com testes finais de segurança',
      }
    );
  }

  for (const item of sheet.labor.direct) {
    if (!item.description.trim()) continue;
    if (isStandardLabor(item)) continue;
    if (!isSafeCustomExtra(item)) continue;
    scope.push({
      id: makeSyncId('sc'),
      description: item.description.trim(),
      unit: formatUnit(item.unit, 'serv'),
      quantity: formatQty(item.quantity, 1),
      included: true,
      unitPriceBrl: 0,
      notes: item.note?.trim() || 'Item complementar conforme levantamento técnico',
    });
  }

  return scope;
}

export function buildExecutiveClientScopeFromCostSheet(
  sheet: ProposalCostSheet,
  category: ProposalCategory = 'solar_bess'
): ProposalScopeItem[] {
  if (category !== 'solar_bess') {
    return buildNonSolarClientScope(sheet, category);
  }

  const scope: ProposalScopeItem[] = [];

  const moduleItems: CostLine[] = [];
  const inverterItems: CostLine[] = [];
  const structureItems: CostLine[] = [];
  const protectionLines: CostLine[] = [];
  const cableKitItems: CostLine[] = [];
  const cableInsumoItems: CostLine[] = [];
  const customExtras: CostLine[] = [];

  for (const item of sheet.kit.items) {
    if (!item.description.trim()) continue;
    const group = classifyKitItem(item);
    if (group === 'module') moduleItems.push(item);
    else if (group === 'inverter') inverterItems.push(item);
    else if (group === 'structure') structureItems.push(item);
    else if (group === 'protection') protectionLines.push(item);
    else if (group === 'cable') cableKitItems.push(item);
    else if (isSafeCustomExtra(item)) customExtras.push(item);
  }

  for (const item of sheet.insumos) {
    if (!item.description.trim()) continue;
    const group = classifyInsumoItem(item);
    if (group === 'protection') protectionLines.push(item);
    else if (group === 'cable') cableInsumoItems.push(item);
    else if (group === 'conduit') continue;
    else if (isSafeCustomExtra(item)) customExtras.push(item);
  }

  for (const item of sheet.labor.direct) {
    if (!item.description.trim()) continue;
    if (isStandardLabor(item)) continue;
    if (isSafeCustomExtra(item)) customExtras.push(item);
  }

  const moduleWp = Math.max(0, Number(sheet.kit.moduleWp) || 0);
  const moduleQty = Math.max(0, Number(sheet.kit.moduleQuantity) || 0);
  const totalKwp = moduleWp > 0 && moduleQty > 0 ? round2((moduleWp * moduleQty) / 1000) : 0;
  const kwpPtBr = totalKwp.toFixed(2).replace('.', ',');
  const moduleNote =
    moduleWp > 0 && moduleQty > 0
      ? `Potência unitária ${moduleWp} Wp (${kwpPtBr} kWp total)`
      : moduleWp > 0
        ? `Potência unitária ${moduleWp} Wp`
        : 'Potência (Wp) conforme especificação técnica';

  const gridNote =
    GRID_NOTE_LABELS[sheet.electrical.grid] || 'Tensão elétrica conforme padrão local';

  // 01 — Módulos Fotovoltaicos (quantidade real, included: false)
  let emittedPrimaryEquip = false;
  if (moduleItems.length > 0) {
    emittedPrimaryEquip = true;
    for (const item of moduleItems) {
      scope.push({
        id: makeSyncId('sc'),
        description: item.description.trim(),
        unit: formatUnit(item.unit, 'un'),
        quantity: formatQty(item.quantity, moduleQty || 1),
        included: false,
        unitPriceBrl: 0,
        notes: moduleNote,
      });
    }
  } else if (moduleQty > 0 || moduleWp > 0) {
    emittedPrimaryEquip = true;
    scope.push({
      id: makeSyncId('sc'),
      description: `Módulos Fotovoltaicos ${moduleWp > 0 ? `${moduleWp} Wp ` : ''}de Alta Eficiência`,
      unit: 'un',
      quantity: formatQty(moduleQty, 1),
      included: false,
      unitPriceBrl: 0,
      notes: moduleNote,
    });
  }

  // 02 — Inversor(es) Fotovoltaico(s) (quantidade real, included: false)
  if (inverterItems.length > 0) {
    emittedPrimaryEquip = true;
    for (const item of inverterItems) {
      scope.push({
        id: makeSyncId('sc'),
        description: item.description.trim(),
        unit: formatUnit(item.unit, 'un'),
        quantity: formatQty(item.quantity, 1),
        included: false,
        unitPriceBrl: 0,
        notes: gridNote,
      });
    }
  } else {
    const validInverters = sheet.electrical.inverters.filter(
      (inv) => inv.label.trim().length > 0 || Number(inv.acPowerKw) > 0
    );
    if (validInverters.length > 0) {
      emittedPrimaryEquip = true;
      for (const inv of validInverters) {
        const powerText =
          Number(inv.acPowerKw) > 0 ? ` ${String(inv.acPowerKw).replace('.', ',')} kW` : '';
        const description = inv.label.trim()
          ? `Inversor Fotovoltaico ${inv.label.trim()}`
          : `Inversor Solar On-Grid${powerText}`;
        scope.push({
          id: makeSyncId('sc'),
          description,
          unit: 'un',
          quantity: String(Math.max(1, Math.round(Number(inv.quantity) || 1))),
          included: false,
          unitPriceBrl: 0,
          notes: gridNote,
        });
      }
    }
  }

  // Fallback se não houver módulo nem inversor separado, mas houver descrição de kit
  if (!emittedPrimaryEquip && sheet.kit.description.trim()) {
    scope.push({
      id: makeSyncId('sc'),
      description: sheet.kit.description.trim(),
      unit: 'cj',
      quantity: '1',
      included: false,
      unitPriceBrl: 0,
      notes: 'Equipamento principal conforme dimensionamento técnico',
    });
  }

  // 03 — Proteções & Quadro CA/CC
  const breakerLabel = detectBreakerLabel(protectionLines);
  const hasQdc = detectHasQdc(protectionLines);
  let protectionNote = 'Proteção contra surtos (DPS), disjuntores e seccionamento CA/CC conforme NBR 5410';
  if (breakerLabel && hasQdc) {
    protectionNote = `Proteção contra surtos (DPS), seccionamento CA/CC (${breakerLabel}) e QDC conforme NBR 5410`;
  } else if (breakerLabel) {
    protectionNote = `Proteção contra surtos (DPS) e seccionamento CA/CC (${breakerLabel}) conforme NBR 5410`;
  } else if (hasQdc) {
    protectionNote = 'Proteção contra surtos (DPS), disjuntores e quadro QDC conforme NBR 5410';
  }
  scope.push({
    id: makeSyncId('sc'),
    description: 'String Box / Quadro de Proteção CA/CC com Disjuntores e DPS',
    unit: 'cj',
    quantity: '1',
    included: true,
    unitPriceBrl: 0,
    notes: protectionNote,
  });

  // 04 — Cabeamento & Conectores
  const solarMm2 = detectSolarCableSection(cableKitItems);
  const acSections = extractAcCableSections(cableInsumoItems);
  const cableNote =
    acSections.length > 0
      ? `Interligação completa do arranjo fotovoltaico e circuito CA em cobre (${acSections.join(' / ')}) pela NBR 5410`
      : 'Interligação completa do arranjo fotovoltaico e circuito CA dimensionado';
  scope.push({
    id: makeSyncId('sc'),
    description: `Cabeamento Solar ${solarMm2} 1,8 kV UV, Condutores CA e Conectores MC4 Certificados`,
    unit: 'cj',
    quantity: '1',
    included: true,
    unitPriceBrl: 0,
    notes: cableNote,
  });

  // 05 — Estrutura de Fixação e Infraestrutura de Eletrodutos
  const roofLabel = detectRoofLabel(structureItems);
  const conduitLabel = CONDUIT_NOTE_LABELS[sheet.electrical.conduitMaterial] || 'PVC rígido';
  const structureNote = roofLabel
    ? `Fixação adequada para ${roofLabel} e encaminhamento em eletrodutos de ${conduitLabel} com conexões`
    : `Estrutura em alumínio anodizado/aço inox adequada ao telhado e infraestrutura em eletrodutos de ${conduitLabel}`;
  scope.push({
    id: makeSyncId('sc'),
    description: 'Estrutura de Fixação Fotovoltaica e Infraestrutura de Eletrodutos',
    unit: 'cj',
    quantity: '1',
    included: true,
    unitPriceBrl: 0,
    notes: structureNote,
  });

  // 06 — Engenharia, Projeto Elétrico, ART e Homologação
  scope.push({
    id: makeSyncId('sc'),
    description: 'Projeto Elétrico, ART de Projeto/Execução e Homologação na Distribuidora',
    unit: 'serv',
    quantity: '1',
    included: true,
    unitPriceBrl: 0,
    notes: 'Acompanhamento técnico e regulatório completo até a troca do medidor',
  });

  // 07 — Instalação Completa, Comissionamento e Monitoramento
  scope.push({
    id: makeSyncId('sc'),
    description: 'Instalação Completa, Comissionamento e Configuração de Monitoramento Web/App',
    unit: 'serv',
    quantity: '1',
    included: true,
    unitPriceBrl: 0,
    notes: 'Montagem especializada (NR-10/NR-35), testes operacionais e monitoramento (necessário sinal Wi-Fi no local)',
  });

  // Extras manuais customizados
  for (const extra of customExtras) {
    scope.push({
      id: makeSyncId('sc'),
      description: extra.description.trim(),
      unit: formatUnit(extra.unit, 'un'),
      quantity: formatQty(extra.quantity, 1),
      included: true,
      unitPriceBrl: 0,
      notes: extra.note?.trim() || 'Item complementar conforme levantamento técnico',
    });
  }

  return scope;
}

export function buildClientInvestmentItemsFromCostSheet(
  sheet: ProposalCostSheet,
  totals: CostSheetTotals,
  category: ProposalCategory = 'solar_bess'
): ProposalInvestmentItem[] {
  const presentation = sheet.clientPresentation;
  const isSolar = category === 'solar_bess';

  if (presentation === 'tres_blocos') {
    const block1Label = isSolar
      ? 'Kit Gerador Fotovoltaico (Módulos, Inversor, Estrutura e Proteções)'
      : category === 'adequacao_rsd'
        ? 'Equipamentos do Sistema de Desligamento Rápido (RSD) e Materiais'
        : category === 'projetos_laudos'
          ? 'Equipamentos, Instrumentação e Materiais Técnicos'
          : category === 'infraestrutura'
            ? 'Equipamentos e Materiais de Infraestrutura Elétrica'
            : 'Equipamentos e Materiais Elétricos Principais';

    const block3Label = isSolar
      ? 'Engenharia, ART, Homologação, Mão de Obra Especializada e Impostos'
      : 'Engenharia, ART, Mão de Obra Especializada e Impostos';

    const blocks: ProposalInvestmentItem[] = [
      {
        id: makeSyncId('inv'),
        description: block1Label,
        quantity: '1',
        valueBrl: totals.blocks.kit,
      },
      {
        id: makeSyncId('inv'),
        description: 'Materiais Elétricos Complementares e Infraestrutura de Interligação',
        quantity: '1',
        valueBrl: totals.blocks.infra,
      },
      {
        id: makeSyncId('inv'),
        description: block3Label,
        quantity: '1',
        valueBrl: totals.blocks.services,
      },
    ];
    if (totals.grandTotal > 0) {
      const nonZero = blocks.filter((b) => b.valueBrl > 0);
      return nonZero.length > 0 ? nonZero : blocks;
    }
    return blocks;
  }

  if (presentation === 'faturamento_direto') {
    const equipValue =
      sheet.financial.regime === 'mo_only'
        ? totals.materialDirect
        : round2(totals.blocks.kit + totals.blocks.infra);
    const serviceValue = round2(totals.grandTotal - equipValue);
    return [
      {
        id: makeSyncId('inv'),
        description: isSolar
          ? 'Equipamentos e Materiais — Kit Gerador Fotovoltaico e Infraestrutura (Faturamento Direto)'
          : 'Equipamentos e Materiais (Faturamento Direto)',
        quantity: '1',
        valueBrl: equipValue,
      },
      {
        id: makeSyncId('inv'),
        description: isSolar
          ? 'Montagem Eletromecânica, Engenharia, ART e Homologação'
          : 'Engenharia, ART, Mão de Obra Especializada e Serviços',
        quantity: '1',
        valueBrl: serviceValue,
      },
    ];
  }

  return [
    {
      id: makeSyncId('inv'),
      description: isSolar
        ? 'Sistema Fotovoltaico Completo — Chave na Mão'
        : 'Fornecimento e Execução Completa — Chave na Mão',
      quantity: '1',
      valueBrl: totals.grandTotal,
    },
  ];
}
