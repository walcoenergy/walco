export const AI_UPDATABLE_CATEGORIES = [
  'cabo_ca',
  'cabo_cc',
  'conector',
  'disjuntor_ca',
  'dps',
  'quadro',
  'string_box',
  'eletroduto',
] as const;

export type AiUpdatableCategory = (typeof AI_UPDATABLE_CATEGORIES)[number];

export const PROTECTED_MANUAL_CATEGORIES = [
  'mao_de_obra',
  'rateio',
  'parametro',
  'insumo_geral',
] as const;

export const AI_CATEGORY_LABELS: Record<AiUpdatableCategory, string> = {
  cabo_ca: 'Cabos CA',
  cabo_cc: 'Cabos CC',
  conector: 'Conectores',
  disjuntor_ca: 'Disjuntores CA',
  dps: 'DPS',
  quadro: 'Quadros / QGBT',
  string_box: 'String Box',
  eletroduto: 'Eletrodutos',
};

export type AiApprovalMode = 'auto_within_limit' | 'review_all';
export type AiConfidence = 'high' | 'medium' | 'low';

export function isAiUpdatableCategory(category: string): category is AiUpdatableCategory {
  return (AI_UPDATABLE_CATEGORIES as readonly string[]).includes(category);
}

/**
 * Converte preço bruto anunciado (rolo 50m/100m, barra 3m, unidade avulsa vs par)
 * para a unidade padrão do catálogo.
 */
export function normalizeUnitPriceBrl(
  rawPrice: number,
  itemUnit: string,
  packQuantity?: number | null,
  packUnit?: string | null
): number | null {
  const price = Number(rawPrice);
  if (!Number.isFinite(price) || price <= 0) return null;

  const targetUnit = itemUnit.trim().toLowerCase();
  const srcUnit = String(packUnit ?? '').trim().toLowerCase();
  const qty = Number(packQuantity ?? 0);

  let unitPrice = price;

  if (targetUnit === 'm') {
    if (Number.isFinite(qty) && qty > 1) {
      unitPrice = price / qty;
    } else if (srcUnit === 'rolo_100m' || srcUnit === 'bobina_100m') {
      unitPrice = price / 100;
    } else if (srcUnit === 'rolo_50m' || srcUnit === 'bobina_50m') {
      unitPrice = price / 50;
    } else if (srcUnit === 'barra_3m' || srcUnit === 'barra') {
      unitPrice = price / 3;
    }
  } else if (targetUnit === 'par') {
    if (srcUnit === 'un' || srcUnit === 'unidade' || srcUnit === 'peca' || srcUnit === 'peça') {
      unitPrice = price * 2;
    } else if (Number.isFinite(qty) && qty > 1) {
      unitPrice = price / qty;
    }
  } else if (Number.isFinite(qty) && qty > 1 && srcUnit && srcUnit !== targetUnit) {
    unitPrice = price / qty;
  }

  if (!Number.isFinite(unitPrice) || unitPrice <= 0) return null;
  return Math.round(unitPrice * 100) / 100;
}

/**
 * Calcula a mediana de uma lista de preços válidos para blindar contra extremos.
 */
export function computeMedianPrice(prices: number[]): number | null {
  const valid = prices
    .map((p) => Number(p))
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  const median = valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
  return Math.round(median * 100) / 100;
}

export interface PriceProposalClassificationInput {
  currentPrice: number;
  proposedPrice: number;
  maxAutoVariationPct: number;
  approvalMode: AiApprovalMode;
  confidence: AiConfidence;
}

export interface PriceProposalClassificationResult {
  action: 'auto_apply' | 'suggest_review' | 'reject';
  variationPct: number;
  reason: string;
}

/**
 * Classifica se um preço encontrado pela IA pode ser aplicado automaticamente
 * ou deve ser salvo como sugestão para revisão humana.
 */
export function classifyPriceProposal(
  input: PriceProposalClassificationInput
): PriceProposalClassificationResult {
  const current = Number(input.currentPrice) || 0;
  const proposed = Number(input.proposedPrice) || 0;
  const maxVar = Math.max(1, Number(input.maxAutoVariationPct) || 25);

  if (!Number.isFinite(proposed) || proposed <= 0) {
    return { action: 'reject', variationPct: 0, reason: 'Preço inválido ou zerado.' };
  }

  if (input.confidence === 'low') {
    const variationPct =
      current > 0 ? Math.round(((proposed - current) / current) * 10000) / 100 : 0;
    return { action: 'reject', variationPct, reason: 'Baixa confiança na fonte encontrada.' };
  }

  const variationPct =
    current > 0 ? Math.round(((proposed - current) / current) * 10000) / 100 : 0;

  if (input.approvalMode === 'review_all') {
    return {
      action: 'suggest_review',
      variationPct,
      reason: 'Política configurada para revisar todas as sugestões antes de aplicar.',
    };
  }

  if (current <= 0) {
    return {
      action: 'suggest_review',
      variationPct: 0,
      reason: 'Item sem preço base atual — exige confirmação humana.',
    };
  }

  if (Math.abs(variationPct) <= maxVar) {
    return {
      action: 'auto_apply',
      variationPct,
      reason: `Variação dentro do limite automático (${maxVar}%).`,
    };
  }

  return {
    action: 'suggest_review',
    variationPct,
    reason: `Variação de ${variationPct > 0 ? '+' : ''}${variationPct.toFixed(1)}% acima do limite automático (${maxVar}%).`,
  };
}

/**
 * Formata ISO string em "dd/mm/aaaa às HH:mm" no fuso America/Sao_Paulo.
 */
export function formatDateTimePtBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return '—';
  const datePart = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    day: '2-digit',
    month: '2-digit',
    year: 'numeric',
  }).format(dt);
  const timePart = new Intl.DateTimeFormat('pt-BR', {
    timeZone: 'America/Sao_Paulo',
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(dt);
  return `${datePart} às ${timePart}`;
}

export function computeNextRunIso(fromIso: string, intervalDays: number): string {
  const base = new Date(fromIso);
  const ts = Number.isNaN(base.getTime()) ? Date.now() : base.getTime();
  const days = Math.max(1, Math.min(90, Math.round(Number(intervalDays) || 15)));
  return new Date(ts + days * 24 * 60 * 60 * 1000).toISOString();
}
