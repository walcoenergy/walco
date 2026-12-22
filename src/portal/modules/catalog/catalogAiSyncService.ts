import { supabase } from '../../lib/supabase';
import type { CatalogCategory, CatalogItem } from '../proposals/costEngineering/costTypes';
import type { AiApprovalMode, AiUpdatableCategory } from './catalogPriceNormalization';

export type TrustedSourceKind =
  | 'store_local_open'
  | 'store_national_open'
  | 'wholesaler_b2b'
  | 'manufacturer';

export interface CatalogTrustedSource {
  id: string;
  kind: TrustedSourceKind;
  name: string;
  domain: string;
  city_state: string;
  categories: CatalogCategory[];
  priority: number;
  is_active: boolean;
  notes: string;
  created_at?: string;
  updated_at?: string;
}

export type SyncFrequency = 'manual' | 'weekly' | 'biweekly' | 'monthly';
export type SyncRunStatus = 'idle' | 'running' | 'success' | 'partial' | 'error';

export interface CatalogAiSyncSettings {
  id: number;
  frequency: SyncFrequency;
  interval_days: number;
  approval_mode: AiApprovalMode;
  max_auto_variation_pct: number;
  prioritize_goiania_stores: boolean;
  last_run_id: string | null;
  last_run_at: string | null;
  last_run_status: SyncRunStatus;
  last_run_trigger: 'cron' | 'manual' | null;
  last_run_updated_count: number;
  last_run_suggested_count: number;
  last_run_summary: Record<string, unknown>;
  next_run_at: string | null;
  updated_at?: string;
}

export interface CatalogPriceHistoryEntry {
  id: string;
  catalog_item_id: string | null;
  item_key: string;
  item_name: string;
  previous_price_brl: number;
  new_price_brl: number;
  variation_pct: number;
  origin: 'manual' | 'ia_web' | 'cotacao_fornecedor';
  source_name: string;
  source_url: string;
  brand: string;
  run_id: string | null;
  changed_by: string | null;
  created_at: string;
}

export interface CatalogSyncNotificationBanner {
  lastRunAt: string;
  trigger: 'cron' | 'manual';
  updatedCount: number;
  suggestedCount: number;
  status: SyncRunStatus;
}

export interface RefreshCatalogAiResult {
  ok?: boolean;
  runId?: string;
  trigger?: 'cron' | 'manual';
  mode?: string;
  finalized?: boolean;
  status?: SyncRunStatus;
  checkedCount?: number;
  storeHitsCount?: number;
  updatedCount?: number;
  suggestedCount?: number;
  skippedCount?: number;
  errors?: string[];
  warning?: string | null;
  nextRunAt?: string | null;
  error?: string;
}

export const TRUSTED_SOURCE_KIND_LABELS: Record<TrustedSourceKind, string> = {
  store_local_open: 'Lojas Goiânia/GO — Preço Aberto',
  store_national_open: 'Lojas Nacionais — Preço Aberto',
  wholesaler_b2b: 'Distribuidores B2B Goiânia (Cotação PDF/WhatsApp)',
  manufacturer: 'Fabricantes 1ª Linha (ABNT / INMETRO / Qualifio)',
};

export async function listTrustedSources(): Promise<{
  data: CatalogTrustedSource[];
  error: string | null;
}> {
  if (!supabase) return { data: [], error: 'Supabase não configurado.' };

  const { data, error } = await supabase
    .from('catalog_trusted_sources')
    .select('*')
    .order('kind', { ascending: true })
    .order('priority', { ascending: true })
    .order('name', { ascending: true });

  if (error) return { data: [], error: error.message };

  return {
    data: (data ?? []).map((row: Record<string, unknown>) => ({
      ...(row as unknown as CatalogTrustedSource),
      categories: Array.isArray(row.categories) ? (row.categories as CatalogCategory[]) : [],
      priority: Number(row.priority) || 100,
      is_active: Boolean(row.is_active),
    })),
    error: null,
  };
}

export interface UpsertTrustedSourceInput {
  id?: string;
  kind: TrustedSourceKind;
  name: string;
  domain?: string;
  city_state?: string;
  categories?: CatalogCategory[];
  priority?: number;
  is_active?: boolean;
  notes?: string;
}

export async function upsertTrustedSource(
  input: UpsertTrustedSourceInput
): Promise<{ item: CatalogTrustedSource | null; error: string | null }> {
  if (!supabase) return { item: null, error: 'Supabase não configurado.' };

  const payload = {
    kind: input.kind,
    name: input.name.trim(),
    domain: (input.domain ?? '').trim().toLowerCase().replace(/^https?:\/\//, '').replace(/\/.*$/, ''),
    city_state: (input.city_state ?? '').trim(),
    categories: input.categories ?? [],
    priority: Math.max(1, Math.min(999, Number(input.priority) || 100)),
    is_active: input.is_active ?? true,
    notes: (input.notes ?? '').trim(),
  };

  if (input.id) {
    const { data, error } = await supabase
      .from('catalog_trusted_sources')
      .update(payload)
      .eq('id', input.id)
      .select('*')
      .single<CatalogTrustedSource>();
    return { item: data ?? null, error: error?.message ?? null };
  }

  const { data, error } = await supabase
    .from('catalog_trusted_sources')
    .insert(payload)
    .select('*')
    .single<CatalogTrustedSource>();
  return { item: data ?? null, error: error?.message ?? null };
}

export async function toggleTrustedSourceActive(
  id: string,
  active: boolean
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase não configurado.' };
  const { error } = await supabase
    .from('catalog_trusted_sources')
    .update({ is_active: active })
    .eq('id', id);
  return { error: error?.message ?? null };
}

export async function deleteTrustedSource(id: string): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase não configurado.' };
  const { error } = await supabase.from('catalog_trusted_sources').delete().eq('id', id);
  return { error: error?.message ?? null };
}

export async function getCatalogAiSyncSettings(): Promise<{
  data: CatalogAiSyncSettings | null;
  error: string | null;
}> {
  if (!supabase) return { data: null, error: 'Supabase não configurado.' };

  const { data, error } = await supabase
    .from('catalog_ai_sync_settings')
    .select('*')
    .eq('id', 1)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  if (!data) return { data: null, error: null };

  const raw = data as Record<string, unknown>;
  return {
    data: {
      id: 1,
      frequency: (raw.frequency as SyncFrequency) ?? 'biweekly',
      interval_days: Number(raw.interval_days) || 15,
      approval_mode: (raw.approval_mode as AiApprovalMode) ?? 'auto_within_limit',
      max_auto_variation_pct: Number(raw.max_auto_variation_pct) || 25,
      prioritize_goiania_stores: Boolean(raw.prioritize_goiania_stores),
      last_run_id: (raw.last_run_id as string | null) ?? null,
      last_run_at: (raw.last_run_at as string | null) ?? null,
      last_run_status: (raw.last_run_status as SyncRunStatus) ?? 'idle',
      last_run_trigger: (raw.last_run_trigger as 'cron' | 'manual' | null) ?? null,
      last_run_updated_count: Number(raw.last_run_updated_count) || 0,
      last_run_suggested_count: Number(raw.last_run_suggested_count) || 0,
      last_run_summary:
        raw.last_run_summary && typeof raw.last_run_summary === 'object'
          ? (raw.last_run_summary as Record<string, unknown>)
          : {},
      next_run_at: (raw.next_run_at as string | null) ?? null,
      updated_at: raw.updated_at as string | undefined,
    },
    error: null,
  };
}

export async function updateCatalogAiSyncSettings(
  patch: Partial<{
    frequency: SyncFrequency;
    interval_days: number;
    approval_mode: AiApprovalMode;
    max_auto_variation_pct: number;
    prioritize_goiania_stores: boolean;
    next_run_at: string | null;
  }>,
  userId: string
): Promise<{ data: CatalogAiSyncSettings | null; error: string | null }> {
  if (!supabase) return { data: null, error: 'Supabase não configurado.' };

  const intervalDays =
    patch.interval_days !== undefined
      ? Math.max(1, Math.min(90, Math.round(patch.interval_days)))
      : undefined;

  const payload: Record<string, unknown> = {
    updated_by: userId,
  };
  if (patch.frequency !== undefined) payload.frequency = patch.frequency;
  if (intervalDays !== undefined) payload.interval_days = intervalDays;
  if (patch.approval_mode !== undefined) payload.approval_mode = patch.approval_mode;
  if (patch.max_auto_variation_pct !== undefined) {
    payload.max_auto_variation_pct = Math.max(1, Math.min(100, Number(patch.max_auto_variation_pct) || 25));
  }
  if (patch.prioritize_goiania_stores !== undefined) {
    payload.prioritize_goiania_stores = patch.prioritize_goiania_stores;
  }
  if (patch.next_run_at !== undefined) {
    payload.next_run_at = patch.next_run_at;
  }

  const { error } = await supabase
    .from('catalog_ai_sync_settings')
    .update(payload)
    .eq('id', 1);

  if (error) return { data: null, error: error.message };
  return getCatalogAiSyncSettings();
}

export async function listCatalogPriceHistory(limit = 60): Promise<{
  data: CatalogPriceHistoryEntry[];
  error: string | null;
}> {
  if (!supabase) return { data: [], error: 'Supabase não configurado.' };

  const { data, error } = await supabase
    .from('catalog_price_history')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(limit);

  if (error) return { data: [], error: error.message };

  return {
    data: (data ?? []).map((row: Record<string, unknown>) => ({
      ...(row as unknown as CatalogPriceHistoryEntry),
      previous_price_brl: Number(row.previous_price_brl) || 0,
      new_price_brl: Number(row.new_price_brl) || 0,
      variation_pct: Number(row.variation_pct) || 0,
    })),
    error: null,
  };
}

export async function recordManualPriceHistory(params: {
  item: CatalogItem;
  previousPriceBrl: number;
  newPriceBrl: number;
  supplier?: string;
  userId: string;
}): Promise<void> {
  if (!supabase) return;
  const prev = Number(params.previousPriceBrl) || 0;
  const next = Number(params.newPriceBrl) || 0;
  if (Math.abs(next - prev) < 0.01) return;
  const variationPct = prev > 0 ? Math.round(((next - prev) / prev) * 10000) / 100 : 0;

  await supabase.from('catalog_price_history').insert({
    catalog_item_id: params.item.id,
    item_key: params.item.item_key,
    item_name: params.item.name,
    previous_price_brl: prev,
    new_price_brl: next,
    variation_pct: variationPct,
    origin: 'manual',
    source_name: (params.supplier ?? params.item.supplier ?? '').trim() || 'Edição manual',
    source_url: '',
    brand: '',
    changed_by: params.userId,
  });
}

export async function applyAiPriceSuggestion(
  item: CatalogItem,
  userId: string
): Promise<{ item: CatalogItem | null; error: string | null }> {
  if (!supabase) return { item: null, error: 'Supabase não configurado.' };
  const suggested = Number(item.ai_suggested_price_brl ?? 0);
  if (!Number.isFinite(suggested) || suggested <= 0) {
    return { item: null, error: 'Nenhuma sugestão válida encontrada para este item.' };
  }

  const prev = Number(item.price_brl) || 0;
  const variationPct = prev > 0 ? Math.round(((suggested - prev) / prev) * 10000) / 100 : 0;
  const nowIso = new Date().toISOString();
  const supplierLabel = [item.ai_suggested_source, item.ai_suggested_brand]
    .filter(Boolean)
    .join(' • ');

  const { data, error } = await supabase
    .from('engineering_catalog_items')
    .update({
      price_brl: suggested,
      supplier: supplierLabel || item.supplier,
      price_reviewed_at: nowIso,
      last_ai_updated_at: nowIso,
      ai_suggested_price_brl: null,
      ai_suggested_source: null,
      ai_suggested_url: null,
      ai_suggested_brand: null,
      ai_suggested_at: null,
      ai_notes: null,
      updated_by: userId,
    })
    .eq('id', item.id)
    .select('*')
    .single<CatalogItem>();

  if (error || !data) {
    return { item: null, error: error?.message ?? 'Falha ao aplicar sugestão.' };
  }

  await supabase.from('catalog_price_history').insert({
    catalog_item_id: item.id,
    item_key: item.item_key,
    item_name: item.name,
    previous_price_brl: prev,
    new_price_brl: suggested,
    variation_pct: variationPct,
    origin: 'ia_web',
    source_name: item.ai_suggested_source ?? 'IA Web',
    source_url: item.ai_suggested_url ?? '',
    brand: item.ai_suggested_brand ?? '',
    changed_by: userId,
  });

  return {
    item: {
      ...data,
      price_brl: Number(data.price_brl) || 0,
      ai_suggested_price_brl: null,
    },
    error: null,
  };
}

export async function applyAllAiPriceSuggestions(
  items: CatalogItem[],
  userId: string
): Promise<{ appliedItems: CatalogItem[]; failedCount: number; firstError: string | null }> {
  const targets = items.filter(
    (it) =>
      typeof it.ai_suggested_price_brl === 'number' &&
      Number.isFinite(it.ai_suggested_price_brl) &&
      it.ai_suggested_price_brl > 0
  );

  const appliedItems: CatalogItem[] = [];
  let failedCount = 0;
  let firstError: string | null = null;

  const chunkSize = 10;
  for (let i = 0; i < targets.length; i += chunkSize) {
    const batch = targets.slice(i, i + chunkSize);
    const results = await Promise.all(
      batch.map((item) => applyAiPriceSuggestion(item, userId))
    );
    for (const res of results) {
      if (res.item && !res.error) {
        appliedItems.push(res.item);
      } else {
        failedCount += 1;
        if (!firstError && res.error) firstError = res.error;
      }
    }
  }

  return { appliedItems, failedCount, firstError };
}

export async function dismissAiPriceSuggestion(
  itemId: string,
  userId: string
): Promise<{ error: string | null }> {
  if (!supabase) return { error: 'Supabase não configurado.' };

  const { error } = await supabase
    .from('engineering_catalog_items')
    .update({
      ai_suggested_price_brl: null,
      ai_suggested_source: null,
      ai_suggested_url: null,
      ai_suggested_brand: null,
      ai_suggested_at: null,
      ai_notes: null,
      updated_by: userId,
    })
    .eq('id', itemId);

  return { error: error?.message ?? null };
}

export async function runCatalogAiRefresh(params: {
  category?: AiUpdatableCategory;
  runId?: string;
  finalizeRun?: boolean;
  accumulatedUpdated?: number;
  accumulatedSuggested?: number;
  accumulatedErrors?: string[];
}): Promise<{ data: RefreshCatalogAiResult | null; error: string | null }> {
  if (!supabase) return { data: null, error: 'Supabase não configurado.' };

  try {
    const { data, error } = await supabase.functions.invoke<RefreshCatalogAiResult>(
      'refresh-catalog-prices',
      {
        body: {
          trigger: 'manual',
          ...params,
        },
      }
    );

    if (error) {
      return { data: null, error: error.message || 'Falha ao chamar atualização por IA.' };
    }

    if (data?.error) {
      return { data, error: data.error };
    }

    return { data: data ?? { ok: true }, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Erro inesperado ao atualizar preços via IA.',
    };
  }
}

export async function getUnreadCatalogSyncNotification(
  userId: string
): Promise<CatalogSyncNotificationBanner | null> {
  if (!supabase || !userId) return null;

  const [{ data: settings }, { data: readRow }] = await Promise.all([
    supabase
      .from('catalog_ai_sync_settings')
      .select(
        'last_run_at, last_run_trigger, last_run_updated_count, last_run_suggested_count, last_run_status'
      )
      .eq('id', 1)
      .maybeSingle(),
    supabase
      .from('catalog_sync_notification_reads')
      .select('last_seen_run_at')
      .eq('user_id', userId)
      .maybeSingle(),
  ]);

  if (!settings?.last_run_at) return null;
  if (settings.last_run_status === 'running' || settings.last_run_status === 'idle') return null;

  const runTime = new Date(settings.last_run_at as string).getTime();
  const seenTime = readRow?.last_seen_run_at
    ? new Date(readRow.last_seen_run_at as string).getTime()
    : 0;

  if (!Number.isFinite(runTime) || runTime <= seenTime) return null;

  return {
    lastRunAt: settings.last_run_at as string,
    trigger: (settings.last_run_trigger as 'cron' | 'manual') ?? 'cron',
    updatedCount: Number(settings.last_run_updated_count) || 0,
    suggestedCount: Number(settings.last_run_suggested_count) || 0,
    status: (settings.last_run_status as SyncRunStatus) ?? 'success',
  };
}

export async function markCatalogSyncNotificationRead(
  userId: string,
  lastRunAt: string
): Promise<void> {
  if (!supabase || !userId || !lastRunAt) return;
  await supabase.from('catalog_sync_notification_reads').upsert(
    {
      user_id: userId,
      last_seen_run_at: lastRunAt,
    },
    { onConflict: 'user_id' }
  );
}
