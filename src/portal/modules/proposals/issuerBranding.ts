import type { IssuerCompanySnapshot } from './proposalTypes';

const PRESERVED_DRAFT_KEYS = new Set([
  'id',
  'proposalNumber',
  'status',
  'category',
  'issuerCompanyId',
  'issuerSnapshot',
  'assignedTo',
  'simulationId',
  'cityKey',
  'coverTheme',
  'issueDate',
  'validUntil',
]);

function escapeRegExp(raw: string): string {
  return raw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isSameBrand(from: IssuerCompanySnapshot, to: IssuerCompanySnapshot): boolean {
  return (
    from.brandName.trim() === to.brandName.trim() &&
    from.legalName.trim() === to.legalName.trim()
  );
}

/**
 * Substitui menções da marca de origem pela marca de destino em textos enviados ao cliente.
 */
export function rebrandText(
  text: string,
  from: IssuerCompanySnapshot,
  to: IssuerCompanySnapshot
): string {
  if (!text || isSameBrand(from, to)) {
    return text;
  }

  let result = text;
  const pairs: Array<[string, string]> = [];

  if (from.legalName.trim() && to.legalName.trim()) {
    pairs.push([from.legalName.trim(), to.legalName.trim()]);
    pairs.push([from.legalName.trim().toUpperCase(), to.legalName.trim().toUpperCase()]);
  }

  if (from.brandName.trim() && to.brandName.trim()) {
    pairs.push([from.brandName.trim().toUpperCase(), to.brandName.trim().toUpperCase()]);
    pairs.push([from.brandName.trim(), to.brandName.trim()]);
  }

  for (const [needle, replacement] of pairs) {
    if (!needle || needle === replacement) continue;
    const regex = new RegExp(escapeRegExp(needle), 'g');
    result = result.replace(regex, replacement);
  }

  return result;
}

function mapValue(
  value: unknown,
  from: IssuerCompanySnapshot,
  to: IssuerCompanySnapshot,
  keyName?: string
): unknown {
  if (keyName && PRESERVED_DRAFT_KEYS.has(keyName)) {
    return value;
  }
  if (typeof value === 'string') {
    return rebrandText(value, from, to);
  }
  if (Array.isArray(value)) {
    return value.map((item) => mapValue(item, from, to));
  }
  if (value && typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = mapValue(v, from, to, k);
    }
    return out;
  }
  return value;
}

/**
 * Reaplica textos de um rascunho/objeto de proposta preservando IDs, datas, códigos técnicos e chaves estruturais.
 */
export function rebrandDraftTexts<T>(
  draft: T,
  from: IssuerCompanySnapshot,
  to: IssuerCompanySnapshot
): T {
  if (!draft || isSameBrand(from, to)) {
    return draft;
  }
  return mapValue(draft, from, to) as T;
}

/**
 * Troca apenas o prefixo inicial de numeração (ex.: WLC-2026-1217-001 -> ABC-2026-1217-001).
 */
export function swapProposalNumberPrefix(
  proposalNumber: string,
  fromPrefix: string,
  toPrefix: string
): string {
  const cleanNum = (proposalNumber ?? '').trim();
  const cleanFrom = (fromPrefix ?? '').trim().toUpperCase();
  const cleanTo = (toPrefix ?? '').trim().toUpperCase();
  if (!cleanNum || !cleanFrom || !cleanTo || cleanFrom === cleanTo) {
    return cleanNum;
  }
  const prefixToken = `${cleanFrom}-`;
  if (cleanNum.toUpperCase().startsWith(prefixToken)) {
    return `${cleanTo}-${cleanNum.slice(prefixToken.length)}`;
  }
  return cleanNum;
}

/**
 * Converte cor hexadecimal (#RRGGBB) em tupla RGB para uso em jsPDF.
 */
export function hexToRgb(
  hex: string | undefined | null,
  fallback: [number, number, number]
): [number, number, number] {
  const match = /^#?([0-9a-f]{6})$/i.exec((hex ?? '').trim());
  if (!match) return fallback;
  const intVal = Number.parseInt(match[1], 16);
  return [(intVal >> 16) & 255, (intVal >> 8) & 255, intVal & 255];
}
