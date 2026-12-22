import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  Check,
  CheckCircle2,
  ExternalLink,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  Sparkles,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import { ConfirmDialogModal } from '../../components/ConfirmDialogModal';
import {
  listCatalogItems,
  setCatalogItemActive,
  upsertCatalogItem,
} from '../proposals/costEngineering/catalogService';
import type { CatalogCategory, CatalogItem } from '../proposals/costEngineering/costTypes';
import { CatalogAiAutomationTab } from './CatalogAiAutomationTab';
import {
  applyAiPriceSuggestion,
  applyAllAiPriceSuggestions,
  dismissAiPriceSuggestion,
  recordManualPriceHistory,
  runCatalogAiRefresh,
} from './catalogAiSyncService';
import {
  AI_CATEGORY_LABELS,
  AI_UPDATABLE_CATEGORIES,
  isAiUpdatableCategory,
  type AiUpdatableCategory,
} from './catalogPriceNormalization';

type TabKey =
  | 'cabo_ca'
  | 'cabo_cc_conector'
  | 'disjuntor_ca'
  | 'dps'
  | 'quadro_string_box'
  | 'eletroduto'
  | 'mao_de_obra'
  | 'rateio'
  | 'parametro'
  | 'insumo_geral'
  | 'automacao_ia';

const TABS: Array<{ key: TabKey; label: string; categories: CatalogCategory[] }> = [
  { key: 'cabo_ca', label: 'Cabos CA', categories: ['cabo_ca'] },
  { key: 'cabo_cc_conector', label: 'Cabos CC & Conectores', categories: ['cabo_cc', 'conector'] },
  { key: 'disjuntor_ca', label: 'Disjuntores', categories: ['disjuntor_ca'] },
  { key: 'dps', label: 'DPS', categories: ['dps'] },
  { key: 'quadro_string_box', label: 'Quadros & String Box', categories: ['quadro', 'string_box'] },
  { key: 'eletroduto', label: 'Eletrodutos', categories: ['eletroduto'] },
  { key: 'mao_de_obra', label: 'Mão de Obra', categories: ['mao_de_obra'] },
  { key: 'rateio', label: 'Rateios', categories: ['rateio'] },
  { key: 'parametro', label: 'Parâmetros (BDI/Imp.)', categories: ['parametro'] },
  { key: 'insumo_geral', label: 'Insumos Gerais', categories: ['insumo_geral'] },
  { key: 'automacao_ia', label: 'Fontes & Automação IA', categories: [] },
];

const CATEGORY_OPTIONS: Array<{ value: CatalogCategory; label: string }> = [
  { value: 'cabo_ca', label: 'Cabo CA' },
  { value: 'cabo_cc', label: 'Cabo CC' },
  { value: 'conector', label: 'Conector' },
  { value: 'disjuntor_ca', label: 'Disjuntor CA' },
  { value: 'dps', label: 'DPS' },
  { value: 'quadro', label: 'Quadro' },
  { value: 'string_box', label: 'String Box' },
  { value: 'eletroduto', label: 'Eletroduto' },
  { value: 'mao_de_obra', label: 'Mão de Obra' },
  { value: 'rateio', label: 'Rateio' },
  { value: 'parametro', label: 'Parâmetro' },
  { value: 'insumo_geral', label: 'Insumo Geral' },
];

function formatDateBr(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(dt);
}

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
}

function makeCustomKey(name: string): string {
  const slug =
    name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 28) || 'item';
  const rand = Math.random().toString(36).slice(2, 6);
  return `custom:${slug}-${rand}`;
}

function parsePriceInput(raw: string): number {
  const trimmed = raw.trim();
  if (!trimmed) return Number.NaN;
  const normalized = trimmed.includes(',')
    ? trimmed.replace(/\./g, '').replace(',', '.')
    : trimmed;
  return Number(normalized);
}

interface RowEdit {
  name: string;
  unit: string;
  price: string;
  supplier: string;
}

export function CatalogPricingModule() {
  const { profile, canAccessModule } = useAuth();
  const canEdit = canAccessModule('catalogo', 'edit');

  const [items, setItems] = useState<CatalogItem[]>([]);
  const [edits, setEdits] = useState<Record<string, RowEdit>>({});
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<TabKey>('cabo_ca');
  const [search, setSearch] = useState('');
  const [onlyUnreviewed, setOnlyUnreviewed] = useState(false);
  const [onlySuggestions, setOnlySuggestions] = useState(false);
  const [savingId, setSavingId] = useState<string | null>(null);
  const [suggestionBusyId, setSuggestionBusyId] = useState<string | null>(null);
  const [bulkConfirmScope, setBulkConfirmScope] = useState<'tab' | 'all' | null>(null);
  const [bulkApplying, setBulkApplying] = useState(false);
  const [runningAiSync, setRunningAiSync] = useState(false);
  const [syncProgressText, setSyncProgressText] = useState<string | null>(null);
  const [aiRefreshSignal, setAiRefreshSignal] = useState(0);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  const [newOpen, setNewOpen] = useState(false);
  const [newCat, setNewCat] = useState<CatalogCategory>('insumo_geral');
  const [newName, setNewName] = useState('');
  const [newUnit, setNewUnit] = useState('un');
  const [newPrice, setNewPrice] = useState('');
  const [newSupplier, setNewSupplier] = useState('');
  const [creating, setCreating] = useState(false);

  const loadItems = useCallback(async () => {
    setLoading(true);
    const { data, error } = await listCatalogItems({ includeInactive: true });
    if (error) {
      setToast({ type: 'err', text: `Erro ao carregar catálogo: ${error}` });
    }
    setItems(data);
    const map: Record<string, RowEdit> = {};
    for (const it of data) {
      map[it.id] = {
        name: it.name,
        unit: it.unit,
        price: String(it.price_brl).replace('.', ','),
        supplier: it.supplier,
      };
    }
    setEdits(map);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadItems();
  }, [loadItems]);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 15_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const unreviewedCount = useMemo(
    () => items.filter((it) => it.is_active && !it.price_reviewed_at).length,
    [items]
  );

  const pendingSuggestionsCount = useMemo(
    () =>
      items.filter(
        (it) =>
          it.is_active &&
          typeof it.ai_suggested_price_brl === 'number' &&
          it.ai_suggested_price_brl > 0
      ).length,
    [items]
  );

  const activeTabDef = useMemo(
    () => TABS.find((t) => t.key === activeTab) ?? TABS[0],
    [activeTab]
  );

  const pendingSuggestionsAll = useMemo(
    () =>
      items.filter(
        (it) =>
          it.is_active &&
          typeof it.ai_suggested_price_brl === 'number' &&
          it.ai_suggested_price_brl > 0
      ),
    [items]
  );

  const pendingSuggestionsTab = useMemo(() => {
    const allowed = new Set(activeTabDef.categories);
    return pendingSuggestionsAll.filter((it) => allowed.has(it.category));
  }, [pendingSuggestionsAll, activeTabDef]);

  const activeTabAiCategories = useMemo<AiUpdatableCategory[]>(
    () => activeTabDef.categories.filter((c): c is AiUpdatableCategory => isAiUpdatableCategory(c)),
    [activeTabDef]
  );

  const visibleItems = useMemo(() => {
    const allowed = new Set(activeTabDef.categories);
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (!allowed.has(it.category)) return false;
      if (onlyUnreviewed && it.price_reviewed_at) return false;
      if (
        onlySuggestions &&
        !(typeof it.ai_suggested_price_brl === 'number' && it.ai_suggested_price_brl > 0)
      ) {
        return false;
      }
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.item_key.toLowerCase().includes(q) ||
        it.supplier.toLowerCase().includes(q)
      );
    });
  }, [items, activeTabDef, search, onlyUnreviewed, onlySuggestions]);

  const handleSaveRow = async (it: CatalogItem) => {
    if (!canEdit || !profile) return;
    const ed = edits[it.id];
    if (!ed) return;
    const parsedPrice = parsePriceInput(ed.price);
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setToast({ type: 'err', text: `Preço inválido para "${ed.name}".` });
      return;
    }
    const previousPrice = Number(it.price_brl) || 0;
    setSavingId(it.id);
    const { item: saved, error } = await upsertCatalogItem(
      {
        id: it.id,
        category: it.category,
        item_key: it.item_key,
        name: ed.name,
        unit: ed.unit,
        spec: it.spec,
        price_brl: parsedPrice,
        supplier: ed.supplier,
        is_active: it.is_active,
        sort_order: it.sort_order,
      },
      profile.id,
      true
    );
    setSavingId(null);
    if (error || !saved) {
      setToast({ type: 'err', text: `Erro ao salvar item: ${error ?? 'falha'}` });
      return;
    }
    await recordManualPriceHistory({
      item: saved,
      previousPriceBrl: previousPrice,
      newPriceBrl: saved.price_brl,
      supplier: ed.supplier,
      userId: profile.id,
    });
    setItems((prev) =>
      prev.map((x) =>
        x.id === saved.id
          ? {
              ...saved,
              ai_suggested_price_brl: x.ai_suggested_price_brl,
              ai_suggested_source: x.ai_suggested_source,
              ai_suggested_url: x.ai_suggested_url,
              ai_suggested_brand: x.ai_suggested_brand,
              last_ai_updated_at: x.last_ai_updated_at,
            }
          : x
      )
    );
    setEdits((prev) => ({
      ...prev,
      [saved.id]: {
        name: saved.name,
        unit: saved.unit,
        price: String(saved.price_brl).replace('.', ','),
        supplier: saved.supplier,
      },
    }));
    setAiRefreshSignal((n) => n + 1);
    setToast({ type: 'ok', text: `"${saved.name}" salvo e marcado como revisado.` });
  };

  const handleApplySuggestion = async (it: CatalogItem) => {
    if (!canEdit || !profile) return;
    setSuggestionBusyId(it.id);
    const { item: updated, error } = await applyAiPriceSuggestion(it, profile.id);
    setSuggestionBusyId(null);
    if (error || !updated) {
      setToast({ type: 'err', text: `Erro ao aplicar sugestão: ${error ?? 'falha'}` });
      return;
    }
    setItems((prev) =>
      prev.map((x) =>
        x.id === it.id
          ? {
              ...x,
              price_brl: updated.price_brl,
              supplier: updated.supplier,
              price_reviewed_at: updated.price_reviewed_at,
              last_ai_updated_at: updated.last_ai_updated_at,
              ai_suggested_price_brl: null,
              ai_suggested_source: null,
              ai_suggested_url: null,
              ai_suggested_brand: null,
            }
          : x
      )
    );
    setEdits((prev) => ({
      ...prev,
      [it.id]: {
        ...(prev[it.id] ?? { name: it.name, unit: it.unit, supplier: it.supplier }),
        price: String(updated.price_brl).replace('.', ','),
        supplier: updated.supplier,
      },
    }));
    setAiRefreshSignal((n) => n + 1);
    setToast({
      type: 'ok',
      text: `Sugestão da IA aplicada em "${it.name}" (${formatBrl(updated.price_brl)}).`,
    });
  };

  const handleDismissSuggestion = async (it: CatalogItem) => {
    if (!canEdit || !profile) return;
    setSuggestionBusyId(it.id);
    const { error } = await dismissAiPriceSuggestion(it.id, profile.id);
    setSuggestionBusyId(null);
    if (error) {
      setToast({ type: 'err', text: `Erro ao ignorar sugestão: ${error}` });
      return;
    }
    setItems((prev) =>
      prev.map((x) =>
        x.id === it.id
          ? {
              ...x,
              ai_suggested_price_brl: null,
              ai_suggested_source: null,
              ai_suggested_url: null,
              ai_suggested_brand: null,
              ai_notes: null,
            }
          : x
      )
    );
  };

  const handleConfirmBulkApply = async () => {
    if (!canEdit || !profile || !bulkConfirmScope) return;
    const targets = bulkConfirmScope === 'tab' ? pendingSuggestionsTab : pendingSuggestionsAll;
    if (targets.length === 0) {
      setBulkConfirmScope(null);
      return;
    }
    setBulkApplying(true);
    const { appliedItems, failedCount, firstError } = await applyAllAiPriceSuggestions(
      targets,
      profile.id
    );
    setBulkApplying(false);
    setBulkConfirmScope(null);

    if (appliedItems.length > 0) {
      const updatedMap = new Map(appliedItems.map((u) => [u.id, u]));
      setItems((prev) =>
        prev.map((x) => {
          const u = updatedMap.get(x.id);
          if (!u) return x;
          return {
            ...x,
            price_brl: u.price_brl,
            supplier: u.supplier,
            price_reviewed_at: u.price_reviewed_at,
            last_ai_updated_at: u.last_ai_updated_at,
            ai_suggested_price_brl: null,
            ai_suggested_source: null,
            ai_suggested_url: null,
            ai_suggested_brand: null,
            ai_notes: null,
          };
        })
      );
      setEdits((prev) => {
        const next = { ...prev };
        for (const u of appliedItems) {
          next[u.id] = {
            ...(next[u.id] ?? { name: u.name, unit: u.unit, supplier: u.supplier }),
            price: String(u.price_brl).replace('.', ','),
            supplier: u.supplier,
          };
        }
        return next;
      });
      setAiRefreshSignal((n) => n + 1);
    }

    if (failedCount > 0) {
      setToast({
        type: 'err',
        text: `${appliedItems.length} sugestão(ões) aplicada(s), ${failedCount} falha(s): ${firstError ?? 'erro desconhecido'}`,
      });
    } else {
      setToast({
        type: 'ok',
        text: `${appliedItems.length} sugestão(ões) da IA aplicada(s) e registrada(s) no histórico.`,
      });
    }
  };

  const runBatchCategories = async (categories: readonly AiUpdatableCategory[]) => {
    if (!canEdit || runningAiSync || categories.length === 0) return;
    setRunningAiSync(true);
    const runId = crypto.randomUUID();
    let accUpdated = 0;
    let accSuggested = 0;
    let accStoreHits = 0;
    let accSkipped = 0;
    let lastWarning: string | null = null;
    const accErrors: string[] = [];

    let finalized = false;

    try {
      for (let i = 0; i < categories.length; i++) {
        const cat = categories[i];
        const isLast = i === categories.length - 1;
        setSyncProgressText(
          `Pesquisando ${AI_CATEGORY_LABELS[cat]} (${i + 1}/${categories.length}) nas lojas homologadas...`
        );
        const { data, error } = await runCatalogAiRefresh({
          category: cat,
          runId,
          finalizeRun: isLast,
          accumulatedUpdated: accUpdated,
          accumulatedSuggested: accSuggested,
          accumulatedErrors: accErrors,
        });
        if (error) {
          accErrors.push(`${AI_CATEGORY_LABELS[cat]}: ${error}`);
        } else if (data) {
          if (data.finalized) finalized = true;
          accUpdated += data.updatedCount ?? 0;
          accSuggested += data.suggestedCount ?? 0;
          accStoreHits += data.storeHitsCount ?? 0;
          accSkipped += data.skippedCount ?? 0;
          if (data.warning) lastWarning = data.warning;
          if (Array.isArray(data.errors) && data.errors.length > 0) {
            accErrors.push(...data.errors);
          }
        }
      }

      if (!finalized) {
        await runCatalogAiRefresh({
          runId,
          finalizeRun: true,
          accumulatedUpdated: accUpdated,
          accumulatedSuggested: accSuggested,
          accumulatedErrors: accErrors,
        }).catch(() => undefined);
      }
    } finally {
      setSyncProgressText(null);
      setRunningAiSync(false);
    }
    await loadItems();
    setAiRefreshSignal((n) => n + 1);

    if (accErrors.length > 0 && accUpdated === 0 && accSuggested === 0) {
      setToast({
        type: 'err',
        text: `Falha na consulta: ${accErrors[0]}`,
      });
    } else if (accErrors.length > 0) {
      setToast({
        type: 'ok',
        text: `Concluído parcialmente: ${accUpdated} atualizados, ${accSuggested} sugestões (${accErrors.length} aviso(s)).`,
      });
    } else if (accUpdated === 0 && accSuggested === 0) {
      setToast({
        type: 'ok',
        text:
          accStoreHits > 0
            ? `Consulta concluída: ${accStoreHits} item(ns) conferidos e já alinhados aos preços praticados nas lojas homologadas.`
            : 'Nenhum item desta categoria possui preço aberto online nas lojas homologadas no momento (itens industriais/QGBT exigem cotação B2B manual).',
      });
    } else {
      const skippedNote =
        accSkipped > 0
          ? ` (${accSkipped} mantidos/sem variação ou aguardando cotação B2B)`
          : '';
      const warningNote = lastWarning ? ` ${lastWarning}` : '';
      setToast({
        type: 'ok',
        text: `Atualização concluída: ${accUpdated} preço(s) atualizado(s) e ${accSuggested} sugestão(ões) para revisão${skippedNote}.${warningNote}`,
      });
    }
  };

  const handleToggleActive = async (it: CatalogItem) => {
    if (!canEdit || !profile) return;
    const { error } = await setCatalogItemActive(it.id, !it.is_active, profile.id);
    if (error) {
      setToast({ type: 'err', text: `Erro ao atualizar status: ${error}` });
      return;
    }
    setItems((prev) => prev.map((x) => (x.id === it.id ? { ...x, is_active: !it.is_active } : x)));
  };

  const handleCreateItem = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !profile || !newName.trim()) return;
    const parsedPrice = newPrice.trim() ? parsePriceInput(newPrice) : 0;
    setCreating(true);
    const { item: saved, error } = await upsertCatalogItem(
      {
        category: newCat,
        item_key: makeCustomKey(newName),
        name: newName.trim(),
        unit: newUnit.trim() || 'un',
        price_brl: Number.isFinite(parsedPrice) && parsedPrice >= 0 ? parsedPrice : 0,
        supplier: newSupplier.trim(),
        is_active: true,
        sort_order: 500,
      },
      profile.id,
      true
    );
    setCreating(false);
    if (error || !saved) {
      setToast({ type: 'err', text: `Erro ao criar item: ${error ?? 'falha'}` });
      return;
    }
    setItems((prev) => [...prev, saved]);
    setEdits((prev) => ({
      ...prev,
      [saved.id]: {
        name: saved.name,
        unit: saved.unit,
        price: String(saved.price_brl).replace('.', ','),
        supplier: saved.supplier,
      },
    }));
    setNewOpen(false);
    setNewName('');
    setNewPrice('');
    setNewSupplier('');
    const targetTab = TABS.find((t) => t.categories.includes(saved.category));
    if (targetTab) setActiveTab(targetTab.key);
    setToast({ type: 'ok', text: `Item "${saved.name}" cadastrado no catálogo.` });
  };

  return (
    <div className="space-y-4">
      {/* Banners de revisão / sugestões IA */}
      {(unreviewedCount > 0 || pendingSuggestionsCount > 0) && activeTab !== 'automacao_ia' && (
        <div className="grid gap-2 lg:grid-cols-2">
          {unreviewedCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
              <div className="flex items-center gap-2 font-semibold">
                <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
                <span>
                  <strong>{unreviewedCount}</strong> itens com preço de referência ainda não
                  revisado.
                </span>
              </div>
              <button
                type="button"
                onClick={() => {
                  setOnlyUnreviewed((v) => !v);
                  setOnlySuggestions(false);
                }}
                className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900"
              >
                {onlyUnreviewed ? 'Mostrar todos' : 'Filtrar não revisados'}
              </button>
            </div>
          )}

          {pendingSuggestionsCount > 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-walco-green-500/40 bg-walco-green-500/10 px-4 py-3 text-xs text-walco-navy-900">
              <div className="flex items-center gap-2 font-semibold">
                <Sparkles className="h-4 w-4 shrink-0 text-walco-green-600" />
                <span>
                  <strong>{pendingSuggestionsCount}</strong> sugestão(ões) de preço da IA aguardando
                  revisão (acima do limite automático).
                </span>
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {canEdit && pendingSuggestionsTab.length > 0 && (
                  <button
                    type="button"
                    disabled={bulkApplying}
                    onClick={() => setBulkConfirmScope('tab')}
                    className="inline-flex items-center gap-1 rounded-lg bg-walco-navy-900 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5 text-walco-green-400" />
                    <span>Aplicar nesta aba ({pendingSuggestionsTab.length})</span>
                  </button>
                )}
                {canEdit && (
                  <button
                    type="button"
                    disabled={bulkApplying}
                    onClick={() => setBulkConfirmScope('all')}
                    className="inline-flex items-center gap-1 rounded-lg bg-walco-green-500 px-2.5 py-1 text-[11px] font-bold text-walco-navy-950 hover:bg-walco-green-400 disabled:opacity-60"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>Aplicar todas ({pendingSuggestionsCount})</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => {
                    setOnlySuggestions((v) => !v);
                    setOnlyUnreviewed(false);
                  }}
                  className="rounded-lg border border-walco-green-500/50 bg-white px-2.5 py-1 text-[11px] font-bold text-walco-navy-900"
                >
                  {onlySuggestions ? 'Mostrar todos' : 'Filtrar sugestões IA'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {toast && (
        <div
          role="status"
          className={`flex items-start justify-between gap-2 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm ${
            toast.type === 'ok'
              ? 'border-walco-green-500/40 bg-walco-green-500/10 text-walco-navy-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          <div className="flex items-center gap-2">
            {toast.type === 'ok' ? (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-walco-green-600" />
            ) : (
              <AlertCircle className="h-4 w-4 shrink-0 text-rose-600" />
            )}
            <span>{toast.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Fechar aviso"
            className="text-slate-400"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Barra de controles e abas */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {activeTab !== 'automacao_ia' ? (
            <div className="flex flex-1 flex-wrap items-center gap-2">
              <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  aria-label="Buscar item, código ou fornecedor"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Buscar item, código ou fornecedor..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs"
                />
              </div>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-walco-navy-900">
                <input
                  type="checkbox"
                  checked={onlyUnreviewed}
                  onChange={(e) => setOnlyUnreviewed(e.target.checked)}
                  className="h-3.5 w-3.5 accent-amber-500"
                />
                <span>Não revisados</span>
              </label>
              <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs font-semibold text-walco-navy-900">
                <input
                  type="checkbox"
                  checked={onlySuggestions}
                  onChange={(e) => setOnlySuggestions(e.target.checked)}
                  className="h-3.5 w-3.5 accent-walco-green-600"
                />
                <span>Sugestões IA</span>
              </label>
            </div>
          ) : (
            <div className="text-xs font-semibold text-walco-navy-900">
              Gerenciamento de lojas homologadas, agenda quinzenal e histórico de preços
            </div>
          )}

          <div className="flex flex-wrap items-center gap-2">
            {canEdit && activeTab !== 'automacao_ia' && activeTabAiCategories.length > 0 && (
              <button
                type="button"
                disabled={runningAiSync}
                onClick={() => void runBatchCategories(activeTabAiCategories)}
                className="inline-flex items-center gap-1.5 rounded-lg border border-walco-navy-900/20 bg-walco-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
              >
                {runningAiSync ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
                ) : (
                  <Sparkles className="h-3.5 w-3.5 text-walco-green-400" />
                )}
                <span>Atualizar esta categoria (IA)</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                void loadItems();
                setAiRefreshSignal((n) => n + 1);
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
            {canEdit && activeTab !== 'automacao_ia' && (
              <button
                type="button"
                onClick={() => setNewOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-lg bg-walco-green-500 px-3.5 py-1.5 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
              >
                <Plus className="h-4 w-4" />
                <span>Novo item</span>
              </button>
            )}
          </div>
        </div>

        {syncProgressText && activeTab !== 'automacao_ia' && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-walco-navy-900/15 bg-walco-surface px-3 py-2 text-xs font-semibold text-walco-navy-900">
            <Loader2 className="h-4 w-4 animate-spin text-walco-green-600" />
            <span>{syncProgressText}</span>
          </div>
        )}

        {/* Abas */}
        <div
          role="tablist"
          aria-label="Categorias do catálogo"
          className="mt-3 flex flex-nowrap gap-1.5 overflow-x-auto border-t border-slate-100 pt-3 pb-1"
        >
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            const isAiTab = tab.key === 'automacao_ia';
            return (
              <button
                key={tab.key}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setActiveTab(tab.key)}
                className={`inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-walco-navy-900 text-white'
                    : isAiTab
                      ? 'bg-walco-green-500/15 text-walco-navy-900 ring-1 ring-walco-green-500/30 hover:bg-walco-green-500/25'
                      : 'bg-walco-surface text-walco-navy-900 hover:bg-slate-200/70'
                }`}
              >
                {isAiTab && (
                  <Sparkles
                    className={`h-3.5 w-3.5 ${active ? 'text-walco-green-400' : 'text-walco-green-600'}`}
                  />
                )}
                <span>{tab.label}</span>
                {isAiTab && pendingSuggestionsCount > 0 && (
                  <span className="rounded-full bg-amber-400 px-1.5 py-0.5 text-[10px] font-black text-walco-navy-950">
                    {pendingSuggestionsCount}
                  </span>
                )}
              </button>
            );
          })}
        </div>
      </section>

      {activeTab === 'automacao_ia' ? (
        <CatalogAiAutomationTab
          userId={profile?.id ?? null}
          canEdit={canEdit}
          runningFullSync={runningAiSync}
          syncProgressText={syncProgressText}
          onRunFullSync={() => runBatchCategories(AI_UPDATABLE_CATEGORIES)}
          onNotify={(type, text) => setToast({ type, text })}
          refreshSignal={aiRefreshSignal}
        />
      ) : (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
          {loading ? (
            <div className="flex items-center justify-center py-14 text-xs text-walco-graphite-600">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-walco-navy-900" />
              <span>Carregando catálogo...</span>
            </div>
          ) : visibleItems.length === 0 ? (
            <div className="p-10 text-center text-xs text-slate-500">
              Nenhum item encontrado nesta categoria com os filtros atuais.
            </div>
          ) : (
            <>
              <div className="border-b border-slate-100 bg-walco-surface/60 px-3 py-1.5 text-[11px] font-medium text-slate-600 md:hidden">
                Deslize horizontalmente para ver todas as colunas da tabela →
              </div>
              <div className="overflow-x-auto">
                <table className="w-full min-w-[920px] text-left text-xs">
                <thead className="border-b border-slate-200 bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
                  <tr>
                    <th className="px-3 py-2.5">Descrição</th>
                    <th className="w-20 px-2 py-2.5">Un.</th>
                    <th className="w-40 px-2 py-2.5">
                      {activeTab === 'parametro' ? 'Valor / %' : 'Preço (R$)'}
                    </th>
                    <th className="w-44 px-2 py-2.5">Fornecedor</th>
                    <th className="w-28 px-2 py-2.5">Status</th>
                    <th className="w-16 px-2 py-2.5 text-center">Ativo</th>
                    <th className="w-24 px-3 py-2.5 text-right">Ação</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {visibleItems.map((it) => {
                    const ed = edits[it.id] ?? {
                      name: it.name,
                      unit: it.unit,
                      price: String(it.price_brl).replace('.', ','),
                      supplier: it.supplier,
                    };
                    const hasSuggestion =
                      typeof it.ai_suggested_price_brl === 'number' &&
                      it.ai_suggested_price_brl > 0;
                    return (
                      <tr key={it.id} className={it.is_active ? '' : 'bg-slate-50 opacity-60'}>
                        <td className="px-3 py-2 align-top">
                          <input
                            type="text"
                            aria-label={`Descrição de ${it.name}`}
                            value={ed.name}
                            disabled={!canEdit}
                            onChange={(e) =>
                              setEdits((p) => ({
                                ...p,
                                [it.id]: { ...ed, name: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-medium text-walco-navy-900"
                          />
                          <div className="mt-0.5 font-mono text-[10px] text-slate-400">
                            {it.item_key}
                          </div>
                          {hasSuggestion && (
                            <div className="mt-1.5 space-y-1 rounded-lg border border-amber-300 bg-amber-50 px-2.5 py-1.5 text-[11px] text-amber-950">
                              <div className="flex flex-wrap items-center gap-2">
                                <Sparkles className="h-3.5 w-3.5 shrink-0 text-amber-600" />
                                <span className="font-bold">
                                  Sugestão IA: {formatBrl(it.ai_suggested_price_brl ?? 0)}
                                </span>
                                <span className="text-amber-800">
                                  {[it.ai_suggested_source, it.ai_suggested_brand]
                                    .filter(Boolean)
                                    .join(' • ')}
                                </span>
                                {it.ai_suggested_url && it.ai_suggested_url.startsWith('http') && (
                                  <a
                                    href={it.ai_suggested_url}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-0.5 font-bold text-walco-navy-800 underline"
                                  >
                                    <span>Ver</span>
                                    <ExternalLink className="h-3 w-3" />
                                  </a>
                                )}
                                {canEdit && (
                                  <div className="ml-auto flex items-center gap-1">
                                    <button
                                      type="button"
                                      disabled={suggestionBusyId === it.id}
                                      onClick={() => void handleApplySuggestion(it)}
                                      className="inline-flex items-center gap-0.5 rounded bg-walco-green-500 px-2 py-0.5 text-[10px] font-bold text-walco-navy-950 hover:bg-walco-green-400 disabled:opacity-60"
                                    >
                                      <Check className="h-3 w-3" />
                                      <span>Aplicar</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={suggestionBusyId === it.id}
                                      onClick={() => void handleDismissSuggestion(it)}
                                      className="rounded border border-slate-300 bg-white px-2 py-0.5 text-[10px] font-bold text-slate-600 hover:bg-slate-50 disabled:opacity-60"
                                    >
                                      Ignorar
                                    </button>
                                  </div>
                                )}
                              </div>
                              {it.ai_notes && (
                                <div className="text-[10px] leading-snug text-amber-900/80">
                                  {it.ai_notes}
                                </div>
                              )}
                            </div>
                          )}
                        </td>
                        <td className="px-2 py-2 align-top">
                          <input
                            type="text"
                            aria-label={`Unidade de ${it.name}`}
                            value={ed.unit}
                            disabled={!canEdit}
                            onChange={(e) =>
                              setEdits((p) => ({
                                ...p,
                                [it.id]: { ...ed, unit: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2 align-top">
                          <input
                            type="text"
                            inputMode="decimal"
                            aria-label={`Preço de ${it.name}`}
                            value={ed.price}
                            disabled={!canEdit}
                            onChange={(e) =>
                              setEdits((p) => ({
                                ...p,
                                [it.id]: {
                                  ...ed,
                                  price: e.target.value.replace(/[^0-9.,]/g, ''),
                                },
                              }))
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-bold text-walco-navy-900"
                          />
                        </td>
                        <td className="px-2 py-2 align-top">
                          <input
                            type="text"
                            aria-label={`Fornecedor de ${it.name}`}
                            value={ed.supplier}
                            disabled={!canEdit}
                            placeholder="Opcional"
                            onChange={(e) =>
                              setEdits((p) => ({
                                ...p,
                                [it.id]: { ...ed, supplier: e.target.value },
                              }))
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                        </td>
                        <td className="px-2 py-2 align-top">
                          <div className="flex flex-col gap-1">
                            {it.price_reviewed_at ? (
                              <span className="inline-flex w-fit rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                                {formatDateBr(it.price_reviewed_at)}
                              </span>
                            ) : (
                              <span className="inline-flex w-fit rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                                Referência
                              </span>
                            )}
                            {it.last_ai_updated_at && (
                              <span className="inline-flex w-fit items-center gap-0.5 rounded-full bg-walco-green-500/15 px-1.5 py-0.5 text-[9px] font-bold text-walco-navy-900">
                                <Sparkles className="h-2.5 w-2.5 text-walco-green-600" />
                                <span>IA {formatDateBr(it.last_ai_updated_at)}</span>
                              </span>
                            )}
                          </div>
                        </td>
                        <td className="px-2 py-2 text-center align-top">
                          <input
                            type="checkbox"
                            aria-label={`Ativar ou desativar ${it.name}`}
                            checked={it.is_active}
                            disabled={!canEdit}
                            onChange={() => void handleToggleActive(it)}
                            className="mt-1 h-4 w-4 accent-walco-green-600"
                          />
                        </td>
                        <td className="px-3 py-2 text-right align-top">
                          {canEdit && (
                            <button
                              type="button"
                              disabled={savingId === it.id}
                              onClick={() => void handleSaveRow(it)}
                              className="inline-flex items-center gap-1 rounded-lg bg-walco-navy-900 px-2.5 py-1.5 text-[11px] font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
                            >
                              {savingId === it.id ? (
                                <Loader2 className="h-3 w-3 animate-spin" />
                              ) : (
                                <Save className="h-3 w-3 text-walco-green-400" />
                              )}
                              <span>Salvar</span>
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
          )}
        </section>
      )}

      {/* Modal Novo Item */}
      {newOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/70 p-4 backdrop-blur-sm"
          onClick={() => !creating && setNewOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateItem(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-walco-navy-900">Novo Item no Catálogo</h3>
              <button
                type="button"
                aria-label="Fechar janela"
                onClick={() => !creating && setNewOpen(false)}
                className="text-slate-400 hover:text-walco-navy-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-walco-navy-900 uppercase">Categoria</label>
                <select
                  value={newCat}
                  onChange={(e) => setNewCat(e.target.value as CatalogCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {CATEGORY_OPTIONS.map((o) => (
                    <option key={o.value} value={o.value}>
                      {o.label}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-walco-navy-900 uppercase">Descrição *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Ex.: Abraçadeira tipo chaveta 2 pol"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-walco-navy-900 uppercase">Unidade</label>
                  <input
                    type="text"
                    value={newUnit}
                    onChange={(e) => setNewUnit(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div>
                  <label className="block font-bold text-walco-navy-900 uppercase">Preço (R$)</label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={newPrice}
                    onChange={(e) => setNewPrice(e.target.value.replace(/[^0-9.,]/g, ''))}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="0,00"
                  />
                </div>
              </div>
              <div>
                <label className="block font-bold text-walco-navy-900 uppercase">Fornecedor</label>
                <input
                  type="text"
                  value={newSupplier}
                  onChange={(e) => setNewSupplier(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Opcional"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={creating}
                onClick={() => setNewOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={creating || !newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {creating && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Cadastrar Item</span>
              </button>
            </div>
          </form>
        </div>
      )}
      <ConfirmDialogModal
        open={bulkConfirmScope !== null}
        title={
          bulkConfirmScope === 'tab'
            ? `Aplicar sugestões da aba "${activeTabDef.label}"`
            : 'Aplicar todas as sugestões da IA'
        }
        description="Os preços sugeridos selecionados substituirão os valores atuais do catálogo e cada alteração ficará registrada no histórico de preços."
        highlightText={
          bulkConfirmScope === 'tab'
            ? `${pendingSuggestionsTab.length} item(ns) desta aba serão atualizados.`
            : `${pendingSuggestionsAll.length} item(ns) em todo o catálogo serão atualizados.`
        }
        confirmLabel={
          bulkConfirmScope === 'tab'
            ? `Aplicar ${pendingSuggestionsTab.length} item(ns)`
            : `Aplicar ${pendingSuggestionsAll.length} item(ns)`
        }
        variant="warning"
        loading={bulkApplying}
        onConfirm={() => void handleConfirmBulkApply()}
        onCancel={() => {
          if (!bulkApplying) setBulkConfirmScope(null);
        }}
      />
    </div>
  );
}
