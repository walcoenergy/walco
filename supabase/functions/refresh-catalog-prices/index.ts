import { createClient } from 'npm:@supabase/supabase-js@2';
import { GoogleGenAI } from 'npm:@google/genai';

const AI_UPDATABLE_CATEGORIES = [
  'cabo_ca',
  'cabo_cc',
  'conector',
  'disjuntor_ca',
  'dps',
  'quadro',
  'string_box',
  'eletroduto',
] as const;

type AiCategory = (typeof AI_UPDATABLE_CATEGORIES)[number];

const CATEGORY_LABELS: Record<AiCategory, string> = {
  cabo_ca: 'Cabos Flexíveis CA 0,6/1kV 100% cobre',
  cabo_cc: 'Cabos Solares CC 1,8kV proteção UV 100% cobre',
  conector: 'Conectores Fotovoltaicos (MC4 e equivalentes originais)',
  disjuntor_ca: 'Disjuntores CA (DIN e Caixa Moldada)',
  dps: 'Dispositivos de Proteção contra Surtos (DPS CA/CC)',
  quadro: 'Quadros de Distribuição e QGBT metálicos',
  string_box: 'String Boxes CC/CA fotovoltaicas',
  eletroduto: 'Eletrodutos PVC rígido, corrugado, zincado e galvanizado',
};

interface VtexStoreConfig {
  domain: string;
  baseUrl: string;
  name: string;
  isLocal: boolean;
  categories?: AiCategory[];
}

const VTEX_STORES: VtexStoreConfig[] = [
  {
    domain: 'irmaossoares.com.br',
    baseUrl: 'https://www.irmaossoares.com.br',
    name: 'Irmãos Soares',
    isLocal: true,
  },
  {
    domain: 'andra.com.br',
    baseUrl: 'https://www.andra.com.br',
    name: 'Andra Materiais Elétricos',
    isLocal: false,
  },
  {
    domain: 'obramax.com.br',
    baseUrl: 'https://www.obramax.com.br',
    name: 'Obramax',
    isLocal: false,
  },
  {
    domain: 'lojaclamper.com.br',
    baseUrl: 'https://www.lojaclamper.com.br',
    name: 'Loja Oficial Clamper',
    isLocal: false,
    categories: ['dps', 'string_box'],
  },
];

interface HtmlStoreConfig {
  domain: string;
  name: string;
  searchUrlTemplate: string; // {q} será substituído pela query
  baseUrl: string;
}

const GOIANIA_HTML_STORES: HtmlStoreConfig[] = [
  {
    domain: 'eletroenergia.com.br',
    name: 'Eletro Energia (Goiânia-GO)',
    baseUrl: 'https://www.eletroenergia.com.br',
    searchUrlTemplate: 'https://www.eletroenergia.com.br/catalogsearch/result/?q={q}',
  },
  {
    domain: 'correamte.com.br',
    name: 'Corrêa Materiais Elétricos (Goiânia-GO)',
    baseUrl: 'https://www.correamte.com.br',
    searchUrlTemplate: 'https://www.correamte.com.br/buscar?q={q}',
  },
  {
    domain: 'eletrotransol.com.br',
    name: 'Eletro Transol (Goiânia-GO)',
    baseUrl: 'https://www.eletrotransol.com.br',
    searchUrlTemplate: 'https://www.eletrotransol.com.br/buscar?q={q}',
  },
  {
    domain: 'leroymerlin.com.br',
    name: 'Leroy Merlin (Goiânia-GO)',
    baseUrl: 'https://www.leroymerlin.com.br',
    searchUrlTemplate: 'https://www.leroymerlin.com.br/busca?q={q}',
  },
];

const DEFAULT_ALLOWED_ORIGINS =
  'https://walco.com.br,https://www.walco.com.br,http://localhost:5173,http://127.0.0.1:4173,http://127.0.0.1:5173';

function getCorsHeaders(req: Request): Record<string, string> {
  const allowedList = (Deno.env.get('ALLOWED_ORIGINS') ?? DEFAULT_ALLOWED_ORIGINS)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const requestOrigin = req.headers.get('Origin')?.trim() ?? '';
  const allowOrigin =
    requestOrigin && allowedList.includes(requestOrigin)
      ? requestOrigin
      : allowedList[0] ?? 'https://walco.com.br';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers':
      'authorization, x-client-info, apikey, content-type, x-catalog-cron-secret',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

function isAiCategory(raw: string): raw is AiCategory {
  return (AI_UPDATABLE_CATEGORIES as readonly string[]).includes(raw);
}

function stripAccents(txt: string): string {
  return txt
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function normalizeUnitPriceBrl(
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

function computeMedianPrice(prices: number[]): number | null {
  const valid = prices
    .map((p) => Number(p))
    .filter((p) => Number.isFinite(p) && p > 0)
    .sort((a, b) => a - b);

  if (valid.length === 0) return null;
  const mid = Math.floor(valid.length / 2);
  const median = valid.length % 2 === 1 ? valid[mid] : (valid[mid - 1] + valid[mid]) / 2;
  return Math.round(median * 100) / 100;
}

function classifyPriceProposal(input: {
  currentPrice: number;
  proposedPrice: number;
  maxAutoVariationPct: number;
  approvalMode: 'auto_within_limit' | 'review_all';
  confidence: 'high' | 'medium' | 'low';
}): { action: 'auto_apply' | 'suggest_review' | 'reject'; variationPct: number; reason: string } {
  const current = Number(input.currentPrice) || 0;
  const proposed = Number(input.proposedPrice) || 0;
  const maxVar = Math.max(1, Number(input.maxAutoVariationPct) || 25);

  if (!Number.isFinite(proposed) || proposed <= 0) {
    return { action: 'reject', variationPct: 0, reason: 'Preço inválido ou zerado.' };
  }

  const variationPct =
    current > 0 ? Math.round(((proposed - current) / current) * 10000) / 100 : 0;

  if (input.confidence === 'low') {
    return { action: 'reject', variationPct, reason: 'Baixa confiança na fonte encontrada.' };
  }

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

function extractJsonObject(rawText: string): Record<string, unknown> | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  const fencedMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fencedMatch ? fencedMatch[1].trim() : trimmed;

  try {
    const direct = JSON.parse(candidate);
    if (direct && typeof direct === 'object') return direct as Record<string, unknown>;
  } catch {
    // fallback
  }

  const start = candidate.indexOf('{');
  const end = candidate.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const sliced = JSON.parse(candidate.slice(start, end + 1));
      if (sliced && typeof sliced === 'object') return sliced as Record<string, unknown>;
    } catch {
      return null;
    }
  }
  return null;
}

interface TrustedSourceRow {
  kind: 'store_local_open' | 'store_national_open' | 'wholesaler_b2b' | 'manufacturer';
  name: string;
  domain: string;
  city_state: string;
  categories: string[];
  priority: number;
  is_active: boolean;
}

interface CatalogRow {
  id: string;
  category: string;
  item_key: string;
  name: string;
  unit: string;
  price_brl: number | string;
  supplier: string;
}

interface SyncSettingsRow {
  id: number;
  frequency: 'manual' | 'weekly' | 'biweekly' | 'monthly';
  interval_days: number;
  approval_mode: 'auto_within_limit' | 'review_all';
  max_auto_variation_pct: number | string;
  prioritize_goiania_stores: boolean;
}

interface NormalizedOffer {
  normalizedPrice: number;
  store: string;
  brand: string;
  url: string;
  isLocal: boolean;
  score: number;
  productTitle: string;
  originNote: string;
}

interface VtexProduct {
  productName?: string;
  brand?: string;
  link?: string;
  items?: Array<{
    name?: string;
    sellers?: Array<{
      commertialOffer?: {
        Price?: number;
        AvailableQuantity?: number;
      };
    }>;
  }>;
}

function escapeRegExp(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function hasAnyWord(haystack: string, words: string[]): boolean {
  return words.some((w) => haystack.includes(w));
}

function detectCableMeters(normTitle: string): number | null {
  const m1 = normTitle.match(/(?:rolo|bobina|com|de|c\/|pc)?\s*(\d{2,4})\s*(?:m|mt|mts|metro|metros)\b/);
  if (m1) {
    const val = Number(m1[1]);
    if ([10, 15, 20, 25, 30, 50, 100, 200, 250, 500, 1000].includes(val)) return val;
  }
  const m2 = normTitle.match(/\b(\d{1,3})\s*(?:metros|metro|mts)\b/);
  if (m2) {
    const val = Number(m2[1]);
    if (val >= 1 && val <= 1000) return val;
  }
  const m3 = normTitle.match(/\brolo\s*(?:de\s*)?(\d{2,4})\b/);
  if (m3) {
    const val = Number(m3[1]);
    if (val >= 10 && val <= 1000) return val;
  }
  if (normTitle.includes('por metro') || normTitle.includes('metro linear') || /\b1\s*m\b/.test(normTitle)) {
    return 1;
  }
  return null;
}

function detectConduitMeters(normTitle: string, isCorrugated: boolean): number | null {
  const m = normTitle.match(/(?:barra|rolo|bobina|com|c\/)?\s*(\d{1,3})\s*(?:m|mt|mts|metro|metros)\b/);
  if (m) {
    const val = Number(m[1]);
    if (val >= 1 && val <= 200) return val;
  }
  if (normTitle.includes('por metro')) return 1;
  if (!isCorrugated && normTitle.includes('barra')) return 3;
  return null;
}

function buildSearchSpec(item: CatalogRow): {
  queries: string[];
  matchOffer: (
    productTitle: string,
    brand: string,
    rawPrice: number,
    inStock: boolean,
    trustedBrands: string[]
  ) => { normalizedPrice: number; note: string; score: number } | null;
} | null {
  const refPrice = Number(item.price_brl) || 0;
  const key = item.item_key;

  const isTrustedBrand = (brand: string, title: string, trustedBrands: string[]): boolean => {
    const b = stripAccents(brand);
    const t = stripAccents(title);
    return trustedBrands.some((tb) => {
      const n = stripAccents(tb);
      return n.length >= 2 && (b.includes(n) || t.includes(n));
    });
  };

  const withinSaneRange = (unitPrice: number): boolean => {
    if (!Number.isFinite(unitPrice) || unitPrice <= 0) return false;
    if (refPrice <= 0) return true;
    return unitPrice >= refPrice * 0.2 && unitPrice <= refPrice * 3.5;
  };

  if (item.category === 'cabo_ca' || item.category === 'cabo_cc') {
    const isSolar = item.category === 'cabo_cc';
    const rawMm = key.split(':')[1] ?? '';
    const mm = Number(rawMm);
    if (!Number.isFinite(mm) || mm <= 0) return null;
    const mmLabel = String(mm).replace('.', ',');
    const mmDot = String(mm);

    const queries = isSolar
      ? [`cabo solar ${mmDot}mm`, `cabo fotovoltaico ${mmDot}mm`]
      : mm >= 16
        ? [`cabo flexivel ${mmDot}mm 1kv`, `cabo flexivel ${mmDot}mm`]
        : [`cabo flexivel ${mmLabel}mm rolo`, `cabo flexivel ${mmDot}mm`];

    return {
      queries,
      matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
        const t = stripAccents(title);
        const forbidden = [
          'aluminio',
          'alucobre',
          'cca',
          'paralelo',
          'pp ',
          'coaxial',
          'som ',
          'rede ',
          'usb',
          'adaptador',
          'conector',
          'terminal',
          'luva',
          'multiplex',
          'nu ',
          'solda',
          'bateria',
          'cordao',
          'extensao',
          'chupeta',
          'automotivo',
        ];
        if (!isSolar) forbidden.push('solar', 'fotovoltaic');
        if (hasAnyWord(t, forbidden)) return null;
        if (!t.includes('cabo') && !t.includes('fio')) return null;

        if (isSolar && !t.includes('solar') && !t.includes('fotovoltaic') && !t.includes('1,8kv') && !t.includes('1.8kv')) {
          return null;
        }

        const mmPattern = new RegExp(
          `(?:^|[^0-9.,])(?:${escapeRegExp(mmDot)}|${escapeRegExp(mmLabel)})\\s*mm(?:2|²|\\b)`
        );
        if (!mmPattern.test(t)) return null;

        let meters = detectCableMeters(t);
        if (meters === null) {
          // Sem indicação explícita de rolo: só aceita se o preço já parece preço por metro
          if (refPrice > 0 && rawPrice >= refPrice * 0.4 && rawPrice <= refPrice * 2.5) {
            meters = 1;
          } else {
            return null;
          }
        }

        const unitPrice = normalizeUnitPriceBrl(rawPrice, 'm', meters, meters > 1 ? `rolo_${meters}m` : 'm');
        if (!unitPrice || !withinSaneRange(unitPrice)) return null;

        let score = inStock ? 10 : 0;
        if (isTrustedBrand(brand, title, trustedBrands)) score += 20;
        if (t.includes('0,6/1kv') || t.includes('0.6/1kv') || t.includes('1kv')) score += 8;
        if (t.includes('cobre')) score += 5;
        if (meters >= 50) score += 4;
        return {
          normalizedPrice: unitPrice,
          note: meters > 1 ? `Rolo ${meters}m (R$ ${rawPrice.toFixed(2)} ÷ ${meters})` : 'Preço por metro',
          score,
        };
      },
    };
  }

  if (item.category === 'conector') {
    return {
      queries: ['conector mc4 par', 'conector mc4'],
      matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
        const t = stripAccents(title);
        if (!t.includes('mc4')) return null;
        if (hasAnyWord(t, ['alicate', 'chave', 'cabo', 'ferramenta', 'decapador', 'maleta'])) {
          return null;
        }
        const isPair = t.includes('par');
        const kitMatch = t.match(/\b(\d{1,2})\s*pares?\b/);
        let unitPrice: number | null = null;
        let note = 'Par';
        if (kitMatch && Number(kitMatch[1]) > 1) {
          const pairs = Number(kitMatch[1]);
          unitPrice = normalizeUnitPriceBrl(rawPrice, 'par', pairs, 'par');
          note = `Kit ${pairs} pares`;
        } else if (isPair) {
          unitPrice = normalizeUnitPriceBrl(rawPrice, 'par', 1, 'par');
        } else {
          unitPrice = normalizeUnitPriceBrl(rawPrice, 'par', 1, 'un');
          note = 'Unidade avulsa × 2';
        }
        if (!unitPrice || !withinSaneRange(unitPrice)) return null;
        const score = (inStock ? 10 : 0) + (isTrustedBrand(brand, title, trustedBrands) ? 20 : 0);
        return { normalizedPrice: unitPrice, note, score };
      },
    };
  }

  if (item.category === 'disjuntor_ca') {
    const parts = key.split(':');
    const poles = parts[1] === '2P' ? 2 : 3;
    const amps = Number(parts[2] ?? 0);
    if (!amps) return null;
    const poleWord = poles === 2 ? 'bipolar' : 'tripolar';
    const isMolded = amps >= 150;
    const queries = isMolded
      ? [`disjuntor caixa moldada ${amps}a`, `disjuntor caixa moldada ${poleWord} ${amps}a`]
      : [`disjuntor ${poleWord} ${amps}a curva c`, `disjuntor din ${poles}p ${amps}a`];

    return {
      queries,
      matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
        const t = stripAccents(title);
        if (!t.includes('disjuntor')) return null;
        if (
          hasAnyWord(t, [
            'idr',
            ' dr ',
            'diferencial residual',
            'dps',
            'quadro',
            'barramento',
            'pente',
            'trilho',
            'caixa de',
            'bobina',
            'contato auxiliar',
            'manopla',
            'acessorio',
            'bloqueio',
            'trava',
            'tampa',
            'kit ',
            'motor',
            'mpw',
          ])
        ) {
          return null;
        }
        if (isMolded) {
          if (!t.includes('caixa moldada') && !t.includes('moldada')) return null;
        } else {
          if (t.includes('caixa moldada') || t.includes('moldada')) return null;
          if (poles === 2 && !hasAnyWord(t, ['bipolar', '2p', '2 polos', '2 polo'])) return null;
          if (poles === 3 && !hasAnyWord(t, ['tripolar', '3p', '3 polos', '3 polo'])) return null;
        }
        if (poles === 3 && hasAnyWord(t, ['bipolar', 'monopolar', 'unipolar', 'tetrapolar', '4p'])) {
          return null;
        }
        if (poles === 2 && hasAnyWord(t, ['tripolar', 'monopolar', 'unipolar', 'tetrapolar', '4p'])) {
          return null;
        }

        const ampRe = new RegExp(`(?:^|[^0-9])${amps}\\s*a\\b`);
        if (!ampRe.test(t)) return null;

        const unitPrice = Math.round(rawPrice * 100) / 100;
        if (!withinSaneRange(unitPrice)) return null;
        let score = (inStock ? 10 : 0) + (isTrustedBrand(brand, title, trustedBrands) ? 20 : 0);
        if (t.includes('curva c')) score += 6;
        if (t.includes('din')) score += 3;
        return {
          normalizedPrice: unitPrice,
          note: isMolded ? 'Caixa Moldada' : `DIN ${poles}P ${amps}A`,
          score,
        };
      },
    };
  }

  if (item.category === 'dps') {
    const isCc = key.startsWith('dps_cc');
    const is440 = key.includes('440V');
    const queries = isCc
      ? ['dps solar 1000v', 'dps cc 1000v']
      : is440
        ? ['dps 440v 20ka', 'dps classe ii 440v']
        : ['dps 275v 20ka', 'dps clamper front 275v'];

    return {
      queries,
      matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
        const t = stripAccents(title);
        if (!t.includes('dps') && !t.includes('protetor de surto')) return null;
        if (
          hasAnyWord(t, [
            'carregador',
            'mobi',
            'energia 5',
            'energia 8',
            'energia 3',
            'pocket',
            'filtro de linha',
            'regua',
            'tomada',
            'plugue',
            'iclamper energia',
            'kit ',
            'quadro',
          ])
        ) {
          return null;
        }
        if (isCc) {
          if (!hasAnyWord(t, ['1000v', '1040v', '1000 v', '1.000v'])) return null;
        } else if (is440) {
          if (!hasAnyWord(t, ['440v', '420v', '440 v', '460v'])) return null;
          if (hasAnyWord(t, ['3p', 'tripolar', '4p', 'tetrapolar'])) return null;
        } else {
          if (!hasAnyWord(t, ['275v', '275 v'])) return null;
          if (hasAnyWord(t, ['3p', 'tripolar', '4p', 'tetrapolar', '2p', 'bipolar'])) return null;
        }

        const unitPrice = Math.round(rawPrice * 100) / 100;
        if (!withinSaneRange(unitPrice)) return null;
        const score = (inStock ? 10 : 0) + (isTrustedBrand(brand, title, trustedBrands) ? 20 : 0);
        return {
          normalizedPrice: unitPrice,
          note: isCc ? 'DPS CC 1000V' : is440 ? 'DPS CA 440V' : 'DPS CA 275V (1 polo)',
          score,
        };
      },
    };
  }

  if (item.category === 'quadro') {
    const suffix = key.split(':')[1] ?? '';
    if (['12', '24', '36', '48'].includes(suffix)) {
      const n = Number(suffix);
      return {
        queries: [
          `quadro distribuicao sobrepor ${n} disjuntores`,
          `quadro distribuicao ${n} modulos`,
        ],
        matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
          const t = stripAccents(title);
          if (!t.includes('quadro') && !t.includes('qdc')) return null;
          if (
            hasAnyWord(t, [
              'tampa',
              'barramento',
              'etiqueta',
              'fechadura',
              'trilho',
              'suporte',
              'pente',
              'espelho',
              'chassi',
              'carregador',
              'veicular',
            ])
          ) {
            return null;
          }
          const nRe = new RegExp(`(?:^|[^0-9])${n}\\s*(?:disj|mod|polo|elem)`);
          if (!nRe.test(t)) return null;
          const unitPrice = Math.round(rawPrice * 100) / 100;
          if (!withinSaneRange(unitPrice)) return null;
          let score = (inStock ? 10 : 0) + (isTrustedBrand(brand, title, trustedBrands) ? 20 : 0);
          if (t.includes('sobrepor')) score += 6;
          return { normalizedPrice: unitPrice, note: `QDC ${n} módulos`, score };
        },
      };
    }
    return null; // Painéis metálicos 72+ e QGBT 250A/400A/630A variam por projeto — mantidos manuais/B2B ou Gemini opcional
  }

  if (item.category === 'string_box') {
    return {
      queries: ['string box solar', 'string box cc'],
      matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
        const t = stripAccents(title);
        if (!t.includes('string box') && !t.includes('stringbox')) return null;
        if (hasAnyWord(t, ['fusivel', 'porta fusivel', 'avulso', 'adesivo'])) return null;
        const unitPrice = Math.round(rawPrice * 100) / 100;
        if (!withinSaneRange(unitPrice)) return null;
        const score = (inStock ? 10 : 0) + (isTrustedBrand(brand, title, trustedBrands) ? 20 : 0);
        return { normalizedPrice: unitPrice, note: 'String Box pronta', score };
      },
    };
  }

  if (item.category === 'eletroduto') {
    const parts = key.split(':');
    const mat = parts[1] ?? '';
    const rawInch = (parts[2] ?? '').replace(/"/g, '').trim();
    if (!mat || !rawInch) return null;

    const isCorrugated = mat === 'copex';
    const inchTokens: Record<string, { q: string; re: RegExp }> = {
      '3/4': { q: '3/4', re: /(?:^|[^0-9])3\/4\s*(?:"|pol|polegada|\b)|25\s*mm/ },
      '1': { q: '1 polegada', re: /(?:^|[^0-9/])1\s*(?:"|pol|polegada)|32\s*mm/ },
      '1.1/4': { q: '1 1/4', re: /1[.\s]+1\/4|40\s*mm/ },
      '1.1/2': { q: '1 1/2', re: /1[.\s]+1\/2|50\s*mm/ },
      '2': { q: '2 polegadas', re: /(?:^|[^0-9/])2\s*(?:"|pol|polegadas?)|60\s*mm/ },
      '2.1/2': { q: '2 1/2', re: /2[.\s]+1\/2/ },
      '3': { q: '3 polegadas', re: /(?:^|[^0-9/])3\s*(?:"|pol|polegadas?)/ },
      '4': { q: '4 polegadas', re: /(?:^|[^0-9/])4\s*(?:"|pol|polegadas?)/ },
    };
    const inchInfo = inchTokens[rawInch];
    if (!inchInfo) return null;

    const matQueries: Record<string, string[]> = {
      pvc_rigido: [`eletroduto pvc rigido roscavel ${inchInfo.q}`, `eletroduto pvc roscavel ${inchInfo.q}`],
      copex: [`eletroduto corrugado flexivel ${inchInfo.q}`, `conduite corrugado ${inchInfo.q}`],
      zincado: [`eletroduto zincado ${inchInfo.q}`, `eletroduto aco zincado ${inchInfo.q}`],
      galvanizado: [`eletroduto galvanizado ${inchInfo.q}`, `eletroduto aco galvanizado ${inchInfo.q}`],
    };
    const queries = matQueries[mat];
    if (!queries) return null;

    return {
      queries,
      matchOffer: (title, brand, rawPrice, inStock, trustedBrands) => {
        const t = stripAccents(title);
        if (!t.includes('eletroduto') && !(isCorrugated && t.includes('conduite'))) return null;
        if (
          hasAnyWord(t, [
            'luva',
            'curva',
            'condulete',
            'abracadeira',
            'box reto',
            'bucha',
            'arruela',
            'tampao',
            'adaptador',
            'cotovelo',
            'unidut',
            'flange',
            'niple',
            'joelho',
            'engate',
            'caixa ',
          ])
        ) {
          return null;
        }
        if (mat === 'pvc_rigido' && !t.includes('pvc')) return null;
        if (mat === 'zincado' && !t.includes('zincado')) return null;
        if (mat === 'galvanizado' && !t.includes('galvanizado')) return null;
        if (!inchInfo.re.test(t)) return null;

        let meters = detectConduitMeters(t, isCorrugated);
        if (meters === null) {
          if (!isCorrugated && rawPrice > refPrice * 1.8) {
            meters = 3; // barra padrão de 3m no mercado brasileiro
          } else {
            return null;
          }
        }

        const unitPrice = normalizeUnitPriceBrl(rawPrice, 'm', meters, meters === 3 ? 'barra_3m' : `rolo_${meters}m`);
        if (!unitPrice || !withinSaneRange(unitPrice)) return null;

        const score = (inStock ? 10 : 0) + (isTrustedBrand(brand, title, trustedBrands) ? 20 : 0);
        return {
          normalizedPrice: unitPrice,
          note: meters > 1 ? `Emb. ${meters}m (R$ ${rawPrice.toFixed(2)} ÷ ${meters})` : 'Preço por metro',
          score,
        };
      },
    };
  }

  return null;
}

async function fetchVtexProducts(baseUrl: string, query: string): Promise<VtexProduct[]> {
  const url = `${baseUrl}/api/catalog_system/pub/products/search?ft=${encodeURIComponent(query)}&_from=0&_to=8`;
  try {
    const res = await fetch(url, {
      headers: {
        'User-Agent': 'Mozilla/5.0 (compatible; WalcoCatalogSync/1.0)',
        Accept: 'application/json',
      },
      signal: AbortSignal.timeout(5500),
    });
    if (!res.ok && res.status !== 206) return [];
    const data = await res.json();
    return Array.isArray(data) ? (data as VtexProduct[]) : [];
  } catch {
    return [];
  }
}

function parseBrlNumber(raw: string): number | null {
  const cleaned = raw.replace(/[^\d.,]/g, '').trim();
  if (!cleaned) return null;
  const normalized = cleaned.includes(',')
    ? cleaned.replace(/\./g, '').replace(',', '.')
    : cleaned;
  const val = Number(normalized);
  return Number.isFinite(val) && val > 0 ? val : null;
}

function extractJsonLdOffers(
  html: string,
  store: HtmlStoreConfig,
  spec: NonNullable<ReturnType<typeof buildSearchSpec>>,
  trustedBrands: string[]
): NormalizedOffer[] {
  const offers: NormalizedOffer[] = [];
  const scriptRegex = /<script[^>]+type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let match: RegExpExecArray | null;

  const inspectNode = (node: unknown) => {
    if (!node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      node.forEach(inspectNode);
      return;
    }
    const obj = node as Record<string, unknown>;
    if (Array.isArray(obj['@graph'])) inspectNode(obj['@graph']);
    if (Array.isArray(obj.itemListElement)) inspectNode(obj.itemListElement);
    if (obj.item && typeof obj.item === 'object') inspectNode(obj.item);

    const typeVal = String(obj['@type'] ?? '').toLowerCase();
    if (typeVal.includes('product')) {
      const title = String(obj.name ?? '').trim();
      const brandObj = obj.brand as Record<string, unknown> | string | undefined;
      const brand = typeof brandObj === 'string' ? brandObj : String(brandObj?.name ?? '');
      const rawUrl = String(obj.url ?? '').trim();
      const productUrl = rawUrl.startsWith('http')
        ? rawUrl
        : rawUrl.startsWith('/')
          ? `${store.baseUrl}${rawUrl}`
          : store.baseUrl;

      const offerField = obj.offers;
      const offerList = Array.isArray(offerField) ? offerField : offerField ? [offerField] : [];
      for (const off of offerList) {
        if (!off || typeof off !== 'object') continue;
        const offObj = off as Record<string, unknown>;
        const rawPrice = Number(offObj.price ?? offObj.lowPrice ?? 0);
        if (!Number.isFinite(rawPrice) || rawPrice <= 0) continue;
        const matched = spec.matchOffer(title, brand, rawPrice, true, trustedBrands);
        if (matched) {
          offers.push({
            store: store.name,
            brand: brand || store.name,
            url: productUrl,
            productTitle: title,
            isLocal: true,
            normalizedPrice: matched.normalizedPrice,
            originNote: `HTML JSON-LD • ${matched.note}`,
            score: matched.score,
          });
        }
      }
    }
  };

  while ((match = scriptRegex.exec(html)) !== null) {
    try {
      const parsed = JSON.parse(match[1].trim());
      inspectNode(parsed);
    } catch {
      // ignora blocos JSON-LD inválidos
    }
  }
  return offers;
}

function extractJinaMarkdownOffers(
  markdown: string,
  store: HtmlStoreConfig,
  searchUrl: string,
  spec: NonNullable<ReturnType<typeof buildSearchSpec>>,
  trustedBrands: string[]
): NormalizedOffer[] {
  const offers: NormalizedOffer[] = [];
  const lines = markdown.split('\n');
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i].trim();
    if (!line || !line.includes('R$')) continue;
    const priceMatch = line.match(/R\$\s*([\d.]+,\d{2})/);
    if (!priceMatch) continue;
    const rawPrice = parseBrlNumber(priceMatch[1]);
    if (!rawPrice) continue;

    // Procura título/link na mesma linha ou nas 3 linhas anteriores
    const windowText = [lines[i - 3] ?? '', lines[i - 2] ?? '', lines[i - 1] ?? '', line].join(' ');
    const linkMatch = windowText.match(/\[([^\]]{8,140})\]\((https?:\/\/[^\s)]+)\)/);
    const title = linkMatch ? linkMatch[1].trim() : windowText.replace(/R\$\s*[\d.]+,\d{2}/g, '').trim().slice(0, 120);
    const url = linkMatch ? linkMatch[2].trim() : searchUrl;
    if (title.length < 6) continue;

    const matched = spec.matchOffer(title, '', rawPrice, true, trustedBrands);
    if (matched) {
      offers.push({
        store: store.name,
        brand: store.name,
        url,
        productTitle: title,
        isLocal: true,
        normalizedPrice: matched.normalizedPrice,
        originNote: `Jina Reader • ${matched.note}`,
        score: matched.score,
      });
    }
  }
  return offers;
}

async function collectGoianiaHtmlOffers(params: {
  item: CatalogRow;
  activeSourceDomains: Set<string>;
  trustedBrands: string[];
}): Promise<NormalizedOffer[]> {
  const { item, activeSourceDomains, trustedBrands } = params;
  const spec = buildSearchSpec(item);
  if (!spec) return [];

  const eligibleStores = GOIANIA_HTML_STORES.filter((st) =>
    activeSourceDomains.size === 0 ? true : activeSourceDomains.has(st.domain)
  );
  if (eligibleStores.length === 0) return [];

  const query = spec.queries[0];
  const results = await Promise.all(
    eligibleStores.map(async (store) => {
      const searchUrl = store.searchUrlTemplate.replace('{q}', encodeURIComponent(query));
      // 1) Tenta HTML direto (JSON-LD) a custo zero
      try {
        const res = await fetch(searchUrl, {
          headers: {
            'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36',
            Accept: 'text/html,application/xhtml+xml',
          },
          signal: AbortSignal.timeout(4500),
        });
        if (res.ok) {
          const html = await res.text();
          const jsonLdOffers = extractJsonLdOffers(html, store, spec, trustedBrands);
          if (jsonLdOffers.length > 0) return jsonLdOffers;
        }
      } catch {
        // segue para Jina Reader
      }

      // 2) Fallback gratuito via Jina Reader (sem API key)
      try {
        const jinaRes = await fetch(`https://r.jina.ai/${searchUrl}`, {
          headers: { Accept: 'text/plain' },
          signal: AbortSignal.timeout(6000),
        });
        if (!jinaRes.ok) return [];
        const md = await jinaRes.text();
        return extractJinaMarkdownOffers(md, store, searchUrl, spec, trustedBrands);
      } catch {
        return [];
      }
    })
  );

  return results.flat();
}

async function collectDirectStoreOffers(params: {
  item: CatalogRow;
  category: AiCategory;
  activeVtexStores: VtexStoreConfig[];
  trustedBrands: string[];
}): Promise<NormalizedOffer[]> {
  const { item, category, activeVtexStores, trustedBrands } = params;
  const spec = buildSearchSpec(item);
  if (!spec) return [];

  const eligibleStores = activeVtexStores.filter(
    (st) => !st.categories || st.categories.includes(category)
  );
  if (eligibleStores.length === 0) return [];

  const offers: NormalizedOffer[] = [];
  const primaryQuery = spec.queries[0];

  const storeResults = await Promise.all(
    eligibleStores.map(async (store) => {
      let products = await fetchVtexProducts(store.baseUrl, primaryQuery);
      if (products.length === 0 && spec.queries[1]) {
        products = await fetchVtexProducts(store.baseUrl, spec.queries[1]);
      }

      let bestForStore: NormalizedOffer | null = null;
      for (const prod of products) {
        const title = String(prod.productName ?? '').trim();
        const brand = String(prod.brand ?? '').trim();
        const link = String(prod.link ?? '').trim();
        const offer = prod.items?.[0]?.sellers?.[0]?.commertialOffer;
        const rawPrice = Number(offer?.Price ?? 0);
        const avail = Number(offer?.AvailableQuantity ?? 0);
        if (!title || !Number.isFinite(rawPrice) || rawPrice <= 0) continue;

        const match = spec.matchOffer(title, brand, rawPrice, avail > 0, trustedBrands);
        if (!match) continue;

        const totalScore = match.score + (store.isLocal ? 6 : 0);
        if (!bestForStore || totalScore > bestForStore.score) {
          bestForStore = {
            normalizedPrice: match.normalizedPrice,
            store: store.name,
            brand,
            url: link.startsWith('http') ? link : '',
            isLocal: store.isLocal,
            score: totalScore,
            productTitle: title,
            originNote: match.note,
          };
        }
      }
      return bestForStore;
    })
  );

  for (const res of storeResults) {
    if (res) offers.push(res);
  }
  return offers;
}

async function persistPriceDecision(params: {
  item: CatalogRow;
  medianPrice: number;
  chosenRef: { store: string; brand: string; url: string; note: string };
  confidence: 'high' | 'medium' | 'low';
  settings: SyncSettingsRow;
  runId: string;
  callerUserId: string | null;
  adminClient: ReturnType<typeof createClient>;
}): Promise<'updated' | 'suggested' | 'skipped'> {
  const { item, medianPrice, chosenRef, confidence, settings, runId, callerUserId, adminClient } = params;
  const nowIso = new Date().toISOString();
  const currentPrice = Number(item.price_brl) || 0;

  const classification = classifyPriceProposal({
    currentPrice,
    proposedPrice: medianPrice,
    maxAutoVariationPct: Number(settings.max_auto_variation_pct) || 25,
    approvalMode: settings.approval_mode,
    confidence,
  });

  if (classification.action === 'reject') return 'skipped';

  const sourceLabel = [chosenRef.store, chosenRef.brand].filter(Boolean).join(' • ');
  const notesWithReason = [chosenRef.note, classification.reason]
    .filter(Boolean)
    .join(' — ')
    .slice(0, 380);

  if (classification.action === 'auto_apply') {
    if (Math.abs(medianPrice - currentPrice) < 0.01) {
      await adminClient
        .from('engineering_catalog_items')
        .update({
          last_ai_updated_at: nowIso,
          price_reviewed_at: nowIso,
          ai_suggested_price_brl: null,
          ai_suggested_source: null,
          ai_suggested_url: null,
          ai_suggested_brand: null,
          ai_suggested_at: null,
          ai_confidence: confidence,
          ai_notes: notesWithReason,
        })
        .eq('id', item.id);
      return 'skipped';
    }

    const { error: updErr } = await adminClient
      .from('engineering_catalog_items')
      .update({
        price_brl: medianPrice,
        supplier: sourceLabel || item.supplier,
        price_reviewed_at: nowIso,
        last_ai_updated_at: nowIso,
        ai_suggested_price_brl: null,
        ai_suggested_source: null,
        ai_suggested_url: null,
        ai_suggested_brand: null,
        ai_suggested_at: null,
        ai_confidence: confidence,
        ai_notes: notesWithReason,
        updated_by: callerUserId,
      })
      .eq('id', item.id);

    if (updErr) return 'skipped';

    await adminClient.from('catalog_price_history').insert({
      catalog_item_id: item.id,
      item_key: item.item_key,
      item_name: item.name,
      previous_price_brl: currentPrice,
      new_price_brl: medianPrice,
      variation_pct: classification.variationPct,
      origin: 'ia_web',
      source_name: chosenRef.store,
      source_url: chosenRef.url,
      brand: chosenRef.brand,
      run_id: runId,
      changed_by: callerUserId,
    });
    return 'updated';
  }

  const { error: sugErr } = await adminClient
    .from('engineering_catalog_items')
    .update({
      ai_suggested_price_brl: medianPrice,
      ai_suggested_source: chosenRef.store,
      ai_suggested_url: chosenRef.url || null,
      ai_suggested_brand: chosenRef.brand || null,
      ai_suggested_at: nowIso,
      ai_confidence: confidence,
      ai_notes: notesWithReason,
    })
    .eq('id', item.id);

  return sugErr ? 'skipped' : 'suggested';
}

interface GeminiState {
  enabled: boolean;
  quotaExhausted: boolean;
  ai: GoogleGenAI | null;
  candidateModels: string[];
}

async function tryGeminiFallbackBatch(params: {
  category: AiCategory;
  missingItems: CatalogRow[];
  sources: TrustedSourceRow[];
  settings: SyncSettingsRow;
  runId: string;
  callerUserId: string | null;
  adminClient: ReturnType<typeof createClient>;
  gemini: GeminiState;
}): Promise<{ updated: number; suggested: number; skipped: number }> {
  const { category, missingItems, sources, settings, runId, callerUserId, adminClient, gemini } = params;
  if (!gemini.enabled || gemini.quotaExhausted || !gemini.ai || missingItems.length === 0) {
    return { updated: 0, suggested: 0, skipped: missingItems.length };
  }

  const stores = sources
    .filter((s) => s.is_active && (s.kind === 'store_local_open' || s.kind === 'store_national_open'))
    .map((s) => `- ${s.name} (${s.domain})`)
    .join('\n');

  const lines = missingItems
    .slice(0, 12)
    .map((it) => `- item_key: "${it.item_key}" | "${it.name}" | un: "${it.unit}" | atual: ${it.price_brl}`)
    .join('\n');

  const prompt = `Pesquise preços públicos reais em R$ para ${CATEGORY_LABELS[category]} nas lojas homologadas:\n${stores}\nRetorne JSON puro {"items":[{"item_key":"","confidence":"high|medium|low","notes":"","observations":[{"store":"","brand":"","rawPriceBrl":0,"packQuantity":1,"packUnit":"m|un|par","url":""}]}]}.\nItens:\n${lines}`;

  let rawText = '';
  for (const modelName of gemini.candidateModels) {
    try {
      const response = await gemini.ai.models.generateContent({
        model: modelName,
        contents: prompt,
        config: { tools: [{ googleSearch: {} }] },
      });
      rawText = response.text ?? '';
      if (rawText.trim()) break;
    } catch (err) {
      const msg = err instanceof Error ? err.message : String(err);
      if (msg.includes('429') || msg.includes('RESOURCE_EXHAUSTED') || msg.toLowerCase().includes('quota')) {
        gemini.quotaExhausted = true;
        return { updated: 0, suggested: 0, skipped: missingItems.length };
      }
    }
  }

  if (!rawText.trim()) return { updated: 0, suggested: 0, skipped: missingItems.length };

  const parsed = extractJsonObject(rawText);
  const returned = Array.isArray(parsed?.items) ? parsed!.items : [];
  const byKey = new Map(missingItems.map((it) => [it.item_key, it]));

  let updated = 0;
  let suggested = 0;
  let skipped = 0;

  for (const entry of returned) {
    if (!entry || typeof entry !== 'object') continue;
    const obj = entry as Record<string, unknown>;
    const target = byKey.get(String(obj.item_key ?? '').trim());
    if (!target) continue;
    const obsList = Array.isArray(obj.observations) ? (obj.observations as Array<Record<string, unknown>>) : [];
    const normalized: Array<{ price: number; store: string; brand: string; url: string }> = [];
    for (const o of obsList) {
      const p = normalizeUnitPriceBrl(
        Number(o.rawPriceBrl),
        target.unit,
        Number(o.packQuantity),
        String(o.packUnit ?? '')
      );
      if (!p) continue;
      normalized.push({
        price: p,
        store: String(o.store ?? '').trim() || 'IA Web',
        brand: String(o.brand ?? '').trim(),
        url: String(o.url ?? '').trim(),
      });
    }
    if (normalized.length === 0) {
      skipped += 1;
      continue;
    }
    const chosen = normalized.reduce(
      (best, cur) => (cur.price > best.price ? cur : best),
      normalized[0]
    );
    const conservativePrice = chosen.price;
    const outcome = await persistPriceDecision({
      item: target,
      medianPrice: conservativePrice,
      chosenRef: {
        store: chosen.store,
        brand: chosen.brand,
        url: chosen.url.startsWith('http') ? chosen.url : '',
        note: `Maior preço conservador (${String(obj.notes ?? '').trim() || 'Pesquisa IA Google Search'})`,
      },
      confidence: obj.confidence === 'high' ? 'high' : 'medium',
      settings,
      runId,
      callerUserId,
      adminClient,
    });
    if (outcome === 'updated') updated += 1;
    else if (outcome === 'suggested') suggested += 1;
    else skipped += 1;
  }

  return { updated, suggested, skipped };
}

interface CategoryProcessResult {
  category: AiCategory;
  checkedCount: number;
  updatedCount: number;
  suggestedCount: number;
  skippedCount: number;
  storeHitsCount: number;
  error?: string;
}

async function processCategory(params: {
  category: AiCategory;
  items: CatalogRow[];
  sources: TrustedSourceRow[];
  settings: SyncSettingsRow;
  runId: string;
  callerUserId: string | null;
  adminClient: ReturnType<typeof createClient>;
  gemini: GeminiState;
}): Promise<CategoryProcessResult> {
  const { category, items, sources, settings, runId, callerUserId, adminClient, gemini } = params;
  if (items.length === 0) {
    return {
      category,
      checkedCount: 0,
      updatedCount: 0,
      suggestedCount: 0,
      skippedCount: 0,
      storeHitsCount: 0,
    };
  }

  const activeSourceDomains = new Set(
    sources
      .filter((s) => s.is_active && (s.kind === 'store_local_open' || s.kind === 'store_national_open'))
      .map((s) => s.domain.trim().toLowerCase())
      .filter(Boolean)
  );

  const activeVtexStores = VTEX_STORES.filter((st) =>
    activeSourceDomains.size === 0 ? true : activeSourceDomains.has(st.domain)
  );

  const trustedBrands = sources
    .filter(
      (s) =>
        s.is_active &&
        s.kind === 'manufacturer' &&
        (s.categories.length === 0 || s.categories.includes(category))
    )
    .map((s) => s.name);

  let updatedCount = 0;
  let suggestedCount = 0;
  let skippedCount = 0;
  let storeHitsCount = 0;
  const missingForGemini: CatalogRow[] = [];

  // Processa em ondas de 4 itens em paralelo para ser rápido e respeitar as vitrines
  const waveSize = 4;
  for (let i = 0; i < items.length; i += waveSize) {
    const wave = items.slice(i, i + waveSize);
    const waveOffers = await Promise.all(
      wave.map(async (item) => {
        let offers = await collectDirectStoreOffers({
          item,
          category,
          activeVtexStores,
          trustedBrands,
        });
        if (offers.length === 0) {
          offers = await collectGoianiaHtmlOffers({
            item,
            activeSourceDomains,
            trustedBrands,
          });
        }
        return { item, offers };
      })
    );

    for (const { item, offers } of waveOffers) {
      if (offers.length === 0) {
        missingForGemini.push(item);
        continue;
      }

      storeHitsCount += 1;
      // Modo conservador: seleciona o MAIOR preço normalizado entre as lojas homologadas
      // para nunca orçar abaixo do mercado e garantir que o link exibido bata 100% com o valor.
      const chosen = offers.reduce(
        (best, cur) => (cur.normalizedPrice > best.normalizedPrice ? cur : best),
        offers[0]
      );
      const conservativePrice = chosen.normalizedPrice;

      const storesSummary = offers
        .map((o) => `${o.store} (R$ ${o.normalizedPrice.toFixed(2).replace('.', ',')})`)
        .join(', ');
      const outcome = await persistPriceDecision({
        item,
        medianPrice: conservativePrice,
        chosenRef: {
          store: chosen.store,
          brand: chosen.brand,
          url: chosen.url,
          note: `Maior preço conservador (${chosen.originNote}) • ${offers.length} loja(s): ${storesSummary}`,
        },
        confidence: offers.length >= 2 ? 'high' : 'medium',
        settings,
        runId,
        callerUserId,
        adminClient,
      });

      if (outcome === 'updated') updatedCount += 1;
      else if (outcome === 'suggested') suggestedCount += 1;
      else skippedCount += 1;
    }
  }

  // Fallback opcional silencioso para itens sem oferta direta nas vitrines VTEX (nunca quebra em 429)
  if (missingForGemini.length > 0 && gemini.enabled && !gemini.quotaExhausted) {
    const fb = await tryGeminiFallbackBatch({
      category,
      missingItems: missingForGemini,
      sources,
      settings,
      runId,
      callerUserId,
      adminClient,
      gemini,
    });
    updatedCount += fb.updated;
    suggestedCount += fb.suggested;
    skippedCount += fb.skipped;
  } else {
    skippedCount += missingForGemini.length;
  }

  return {
    category,
    checkedCount: items.length,
    updatedCount,
    suggestedCount,
    skippedCount,
    storeHitsCount,
  };
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  try {

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Variáveis de ambiente do Supabase não configuradas.' }, 500);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const cronSecretHeader = req.headers.get('x-catalog-cron-secret')?.trim() ?? '';
  let isCronAuth = false;
  let callerUserId: string | null = null;

  if (cronSecretHeader) {
    const { data: verified, error: verifyErr } = await adminClient.rpc(
      'verify_catalog_cron_secret',
      { p_token: cronSecretHeader }
    );
    if (verifyErr || !verified) {
      return jsonResponse({ error: 'Credencial interna inválida.' }, 401);
    }
    isCronAuth = true;
  } else {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) {
      return jsonResponse({ error: 'Token de autenticação ausente.' }, 401);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const {
      data: { user: caller },
      error: callerErr,
    } = await userClient.auth.getUser();

    if (callerErr || !caller) {
      return jsonResponse({ error: 'Sessão inválida ou expirada.' }, 401);
    }

    const { data: profile } = await adminClient
      .from('user_profiles')
      .select('id, role, is_active')
      .eq('id', caller.id)
      .single();

    if (!profile || !profile.is_active) {
      return jsonResponse({ error: 'Perfil inativo ou não encontrado.' }, 403);
    }

    if (profile.role !== 'admin') {
      if (profile.role !== 'operador') {
        return jsonResponse(
          { error: 'Permissão negada. Apenas administradores e operadores podem atualizar o catálogo.' },
          403
        );
      }
      const { data: access } = await adminClient
        .from('user_module_access')
        .select('can_view, can_edit')
        .eq('user_id', caller.id)
        .eq('module_slug', 'catalogo')
        .maybeSingle();

      if (!access?.can_view || !access?.can_edit) {
        return jsonResponse(
          { error: 'Permissão de edição no módulo Catálogo & Preços necessária.' },
          403
        );
      }
    }

    callerUserId = caller.id;
  }

  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
  const requestedCategory = String(body.category ?? '').trim();
  const trigger: 'cron' | 'manual' = isCronAuth
    ? 'cron'
    : body.trigger === 'cron'
      ? 'cron'
      : 'manual';
  const runId =
    typeof body.runId === 'string' && body.runId.trim().length >= 8
      ? body.runId.trim()
      : crypto.randomUUID();
  const finalizeRun = body.finalizeRun === undefined ? true : Boolean(body.finalizeRun);
  const accumulatedUpdated = Math.max(0, Number(body.accumulatedUpdated) || 0);
  const accumulatedSuggested = Math.max(0, Number(body.accumulatedSuggested) || 0);
  const accumulatedErrors = Array.isArray(body.accumulatedErrors)
    ? body.accumulatedErrors.map((e) => String(e))
    : [];

  let targetCategories: AiCategory[];
  if (requestedCategory) {
    if (!isAiCategory(requestedCategory)) {
      return jsonResponse(
        {
          error: `Categoria "${requestedCategory}" não é atualizável automaticamente (mão de obra, rateios, parâmetros e insumos gerais permanecem manuais).`,
        },
        400
      );
    }
    targetCategories = [requestedCategory];
  } else {
    targetCategories = [...AI_UPDATABLE_CATEGORIES];
  }

  const [{ data: settingsData }, { data: sourcesData }, { data: catalogData }] = await Promise.all([
    adminClient.from('catalog_ai_sync_settings').select('*').eq('id', 1).single(),
    adminClient.from('catalog_trusted_sources').select('*').eq('is_active', true),
    adminClient
      .from('engineering_catalog_items')
      .select('id, category, item_key, name, unit, price_brl, supplier')
      .eq('is_active', true)
      .in('category', targetCategories)
      .order('sort_order', { ascending: true }),
  ]);

  const settings: SyncSettingsRow = (settingsData as SyncSettingsRow | null) ?? {
    id: 1,
    frequency: 'biweekly',
    interval_days: 15,
    approval_mode: 'auto_within_limit',
    max_auto_variation_pct: 25,
    prioritize_goiania_stores: true,
  };
  const sources = (sourcesData ?? []) as TrustedSourceRow[];
  const allItems = (catalogData ?? []) as CatalogRow[];

  if (trigger === 'cron' || (!requestedCategory && finalizeRun)) {
    await adminClient
      .from('catalog_ai_sync_settings')
      .update({ last_run_status: 'running', last_run_id: runId })
      .eq('id', 1);
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  const configuredModel = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-3.6-flash';
  const gemini: GeminiState = {
    enabled: Boolean(geminiApiKey),
    quotaExhausted: false,
    ai: geminiApiKey
      ? new GoogleGenAI({ apiKey: geminiApiKey, httpOptions: { apiVersion: 'v1beta' } })
      : null,
    candidateModels: [configuredModel, 'gemini-3.6-flash', 'gemini-3.5-flash-lite'].filter(
      (m, idx, arr) => arr.indexOf(m) === idx
    ),
  };

  const results: CategoryProcessResult[] = [];
  for (const cat of targetCategories) {
    const res = await processCategory({
      category: cat,
      items: allItems.filter((it) => it.category === cat),
      sources,
      settings,
      runId,
      callerUserId,
      adminClient,
      gemini,
    });
    results.push(res);
  }

  const totalChecked = results.reduce((sum, r) => sum + r.checkedCount, 0);
  const totalUpdated = results.reduce((sum, r) => sum + r.updatedCount, 0);
  const totalSuggested = results.reduce((sum, r) => sum + r.suggestedCount, 0);
  const totalSkipped = results.reduce((sum, r) => sum + r.skippedCount, 0);
  const totalStoreHits = results.reduce((sum, r) => sum + r.storeHitsCount, 0);
  const categoryErrors = results
    .filter((r) => Boolean(r.error))
    .map((r) => `${r.category}: ${r.error}`);

  const warning = gemini.quotaExhausted
    ? 'Itens sem preço aberto nas vitrines diretas mantiveram o valor atual (complemento Gemini Search está sem cota/billing ativo).'
    : null;

  const grandUpdated = accumulatedUpdated + totalUpdated;
  const grandSuggested = accumulatedSuggested + totalSuggested;
  const allErrors = [...accumulatedErrors, ...categoryErrors];

  let nextRunAt: string | null = null;
  const finalStatus: 'success' | 'partial' | 'error' =
    allErrors.length > 0 && grandUpdated === 0 && grandSuggested === 0
      ? 'error'
      : allErrors.length > 0
        ? 'partial'
        : 'success';

  if (finalizeRun) {
    const nowIso = new Date().toISOString();
    const intervalDays = Math.max(1, Math.min(90, Number(settings.interval_days) || 15));
    nextRunAt =
      settings.frequency === 'manual'
        ? null
        : new Date(Date.now() + intervalDays * 24 * 60 * 60 * 1000).toISOString();

    await adminClient
      .from('catalog_ai_sync_settings')
      .update({
        last_run_id: runId,
        last_run_at: nowIso,
        last_run_status: finalStatus,
        last_run_trigger: trigger,
        last_run_updated_count: grandUpdated,
        last_run_suggested_count: grandSuggested,
        last_run_summary: {
          mode: 'hybrid_vtex_direct',
          storeHits: totalStoreHits,
          categories: results.map((r) => ({
            category: r.category,
            checked: r.checkedCount,
            storeHits: r.storeHitsCount,
            updated: r.updatedCount,
            suggested: r.suggestedCount,
            skipped: r.skippedCount,
            error: r.error ?? null,
          })),
          warning,
          errors: allErrors,
        },
        next_run_at: nextRunAt,
        updated_by: callerUserId,
      })
      .eq('id', 1);
  }

  return jsonResponse({
    ok: true,
    runId,
    trigger,
    mode: 'hybrid_vtex_direct',
    finalized: finalizeRun,
    status: finalStatus,
    checkedCount: totalChecked,
    storeHitsCount: totalStoreHits,
    updatedCount: totalUpdated,
    suggestedCount: totalSuggested,
    skippedCount: totalSkipped,
    errors: categoryErrors,
    warning,
    nextRunAt,
    categories: results,
  });
  } catch (err) {
    console.error('[refresh-catalog-prices] unexpected error:', err);
    return jsonResponse({ error: 'Erro interno ao atualizar preços do catálogo.' }, 500);
  }
});
