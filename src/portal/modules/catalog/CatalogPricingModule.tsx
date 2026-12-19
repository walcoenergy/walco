import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CheckCircle2,
  Loader2,
  Plus,
  RefreshCw,
  Save,
  Search,
  X,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  listCatalogItems,
  setCatalogItemActive,
  upsertCatalogItem,
} from '../proposals/costEngineering/catalogService';
import type { CatalogCategory, CatalogItem } from '../proposals/costEngineering/costTypes';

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
  | 'insumo_geral';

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
  const [savingId, setSavingId] = useState<string | null>(null);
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

  const visibleItems = useMemo(() => {
    const tabDef = TABS.find((t) => t.key === activeTab) ?? TABS[0];
    const allowed = new Set(tabDef.categories);
    const q = search.trim().toLowerCase();
    return items.filter((it) => {
      if (!allowed.has(it.category)) return false;
      if (onlyUnreviewed && it.price_reviewed_at) return false;
      if (!q) return true;
      return (
        it.name.toLowerCase().includes(q) ||
        it.item_key.toLowerCase().includes(q) ||
        it.supplier.toLowerCase().includes(q)
      );
    });
  }, [items, activeTab, search, onlyUnreviewed]);

  const handleSaveRow = async (it: CatalogItem) => {
    if (!canEdit || !profile) return;
    const ed = edits[it.id];
    if (!ed) return;
    const parsedPrice = Number(ed.price.replace(/\./g, '').replace(',', '.'));
    if (!Number.isFinite(parsedPrice) || parsedPrice < 0) {
      setToast({ type: 'err', text: `Preço inválido para "${ed.name}".` });
      return;
    }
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
    setItems((prev) => prev.map((x) => (x.id === saved.id ? saved : x)));
    setEdits((prev) => ({
      ...prev,
      [saved.id]: {
        name: saved.name,
        unit: saved.unit,
        price: String(saved.price_brl).replace('.', ','),
        supplier: saved.supplier,
      },
    }));
    setToast({ type: 'ok', text: `"${saved.name}" salvo e marcado como revisado.` });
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
    const parsedPrice = Number(newPrice.replace(/\./g, '').replace(',', '.'));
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
      {/* Banner de revisão */}
      {unreviewedCount > 0 && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs text-amber-950">
          <div className="flex items-center gap-2 font-semibold">
            <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
            <span>
              <strong>{unreviewedCount}</strong> itens com preço de referência ainda não revisado.
              Revise e salve com os valores praticados pelos seus fornecedores.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setOnlyUnreviewed((v) => !v)}
            className="rounded-lg border border-amber-400 bg-white px-2.5 py-1 text-[11px] font-bold text-amber-900"
          >
            {onlyUnreviewed ? 'Mostrar todos' : 'Filtrar não revisados'}
          </button>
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
          <button type="button" onClick={() => setToast(null)} className="text-slate-400">
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Barra de controles */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-1 flex-wrap items-center gap-2">
            <div className="relative min-w-[220px] flex-1 sm:max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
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
              <span>Somente preços não revisados</span>
            </label>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => void loadItems()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
            {canEdit && (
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

        {/* Abas de categoria */}
        <div className="mt-3 flex flex-wrap gap-1.5 border-t border-slate-100 pt-3">
          {TABS.map((tab) => {
            const active = activeTab === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => setActiveTab(tab.key)}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                  active
                    ? 'bg-walco-navy-900 text-white'
                    : 'bg-walco-surface text-walco-navy-900 hover:bg-slate-200/70'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
      </section>

      {/* Tabela */}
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
          <div className="overflow-x-auto">
            <table className="w-full min-w-[880px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
                <tr>
                  <th className="px-3 py-2.5">Descrição</th>
                  <th className="w-20 px-2 py-2.5">Un.</th>
                  <th className="w-28 px-2 py-2.5">
                    {activeTab === 'parametro' ? 'Valor / %' : 'Preço (R$)'}
                  </th>
                  <th className="w-40 px-2 py-2.5">Fornecedor</th>
                  <th className="w-28 px-2 py-2.5">Status</th>
                  <th className="w-20 px-2 py-2.5 text-center">Ativo</th>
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
                  return (
                    <tr key={it.id} className={it.is_active ? '' : 'bg-slate-50 opacity-60'}>
                      <td className="px-3 py-2">
                        <input
                          type="text"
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
                      </td>
                      <td className="px-2 py-2">
                        <input
                          type="text"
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
                      <td className="px-2 py-2">
                        <input
                          type="text"
                          inputMode="decimal"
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
                      <td className="px-2 py-2">
                        <input
                          type="text"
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
                      <td className="px-2 py-2">
                        {it.price_reviewed_at ? (
                          <span className="inline-flex rounded-full bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-emerald-700 ring-1 ring-emerald-200">
                            {formatDateBr(it.price_reviewed_at)}
                          </span>
                        ) : (
                          <span className="inline-flex rounded-full bg-amber-50 px-2 py-0.5 text-[10px] font-bold text-amber-800 ring-1 ring-amber-200">
                            Referência
                          </span>
                        )}
                      </td>
                      <td className="px-2 py-2 text-center">
                        <input
                          type="checkbox"
                          checked={it.is_active}
                          disabled={!canEdit}
                          onChange={() => void handleToggleActive(it)}
                          className="h-4 w-4 accent-walco-green-600"
                        />
                      </td>
                      <td className="px-3 py-2 text-right">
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
        )}
      </section>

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
    </div>
  );
}
