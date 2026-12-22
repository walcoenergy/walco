import { supabase } from '../../../lib/supabase';
import type { CatalogCategory, CatalogItem } from './costTypes';

export async function listCatalogItems(options?: {
  includeInactive?: boolean;
}): Promise<{ data: CatalogItem[]; error: string | null }> {
  if (!supabase) {
    return { data: [], error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  let query = supabase
    .from('engineering_catalog_items')
    .select('*')
    .order('category', { ascending: true })
    .order('sort_order', { ascending: true })
    .order('name', { ascending: true });

  if (!options?.includeInactive) {
    query = query.eq('is_active', true);
  }

  const { data, error } = await query;
  if (error) {
    return { data: [], error: error.message };
  }

  const normalized: CatalogItem[] = (data ?? []).map((row) => {
    const raw = row as Record<string, unknown>;
    const suggestedRaw = raw.ai_suggested_price_brl;
    const suggestedNum =
      suggestedRaw === null || suggestedRaw === undefined || suggestedRaw === ''
        ? null
        : Number(suggestedRaw);
    return {
      ...(row as CatalogItem),
      price_brl: Number(raw.price_brl) || 0,
      spec:
        raw.spec && typeof raw.spec === 'object' ? (raw.spec as Record<string, unknown>) : {},
      supplier: String(raw.supplier ?? ''),
      price_reviewed_at: (raw.price_reviewed_at as string | null) ?? null,
      ai_suggested_price_brl:
        suggestedNum !== null && Number.isFinite(suggestedNum) && suggestedNum > 0
          ? suggestedNum
          : null,
      ai_suggested_source: (raw.ai_suggested_source as string | null) ?? null,
      ai_suggested_url: (raw.ai_suggested_url as string | null) ?? null,
      ai_suggested_brand: (raw.ai_suggested_brand as string | null) ?? null,
      ai_suggested_at: (raw.ai_suggested_at as string | null) ?? null,
      ai_confidence: (raw.ai_confidence as string | null) ?? null,
      ai_notes: (raw.ai_notes as string | null) ?? null,
      last_ai_updated_at: (raw.last_ai_updated_at as string | null) ?? null,
      is_active: Boolean(raw.is_active),
      sort_order: Number(raw.sort_order) || 100,
    };
  });

  return { data: normalized, error: null };
}

export interface UpsertCatalogItemInput {
  id?: string;
  category: CatalogCategory;
  item_key: string;
  name: string;
  unit: string;
  spec?: Record<string, unknown>;
  price_brl: number;
  supplier?: string;
  is_active?: boolean;
  sort_order?: number;
}

export async function upsertCatalogItem(
  item: UpsertCatalogItemInput,
  userId: string,
  markReviewed: boolean
): Promise<{ item: CatalogItem | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada.' };
  }

  const payload: Record<string, unknown> = {
    category: item.category,
    item_key: item.item_key.trim(),
    name: item.name.trim(),
    unit: item.unit.trim() || 'un',
    spec: item.spec ?? {},
    price_brl: Math.max(0, Math.round((Number(item.price_brl) || 0) * 100) / 100),
    supplier: (item.supplier ?? '').trim(),
    is_active: item.is_active ?? true,
    sort_order: item.sort_order ?? 100,
    updated_by: userId,
  };

  if (markReviewed) {
    payload.price_reviewed_at = new Date().toISOString();
  }

  if (item.id) {
    const { data, error } = await supabase
      .from('engineering_catalog_items')
      .update(payload)
      .eq('id', item.id)
      .select('*')
      .single<CatalogItem>();

    if (error || !data) {
      return { item: null, error: error?.message ?? 'Falha ao atualizar item.' };
    }
    return {
      item: { ...data, price_brl: Number(data.price_brl) || 0 },
      error: null,
    };
  }

  const { data, error } = await supabase
    .from('engineering_catalog_items')
    .insert(payload)
    .select('*')
    .single<CatalogItem>();

  if (error || !data) {
    return { item: null, error: error?.message ?? 'Falha ao cadastrar item.' };
  }

  return {
    item: { ...data, price_brl: Number(data.price_brl) || 0 },
    error: null,
  };
}

export async function setCatalogItemActive(
  id: string,
  active: boolean,
  userId?: string
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada.' };
  }

  const patch: Record<string, unknown> = { is_active: active };
  if (userId) patch.updated_by = userId;

  const { error } = await supabase
    .from('engineering_catalog_items')
    .update(patch)
    .eq('id', id);

  return { error: error?.message ?? null };
}

export function catalogByKey(list: CatalogItem[]): Map<string, CatalogItem> {
  const map = new Map<string, CatalogItem>();
  for (const item of list) {
    map.set(item.item_key, item);
  }
  return map;
}
