import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ExternalLink,
  Factory,
  History,
  Loader2,
  MapPin,
  Plus,
  Save,
  Sparkles,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import type { CatalogCategory } from '../proposals/costEngineering/costTypes';
import {
  AI_CATEGORY_LABELS,
  AI_UPDATABLE_CATEGORIES,
  computeNextRunIso,
  formatDateTimePtBr,
} from './catalogPriceNormalization';
import {
  TRUSTED_SOURCE_KIND_LABELS,
  deleteTrustedSource,
  getCatalogAiSyncSettings,
  listCatalogPriceHistory,
  listTrustedSources,
  toggleTrustedSourceActive,
  updateCatalogAiSyncSettings,
  upsertTrustedSource,
  type CatalogAiSyncSettings,
  type CatalogPriceHistoryEntry,
  type CatalogTrustedSource,
  type SyncFrequency,
  type TrustedSourceKind,
} from './catalogAiSyncService';

const SOURCE_KINDS_ORDER: TrustedSourceKind[] = [
  'store_local_open',
  'store_national_open',
  'wholesaler_b2b',
  'manufacturer',
];

const FREQUENCY_LABELS: Record<SyncFrequency, string> = {
  biweekly: 'Quinzenal (a cada 15 dias)',
  weekly: 'Semanal (a cada 7 dias)',
  monthly: 'Mensal (a cada 30 dias)',
  manual: 'Somente manual',
};

const FREQUENCY_DAYS: Record<Exclude<SyncFrequency, 'manual'>, number> = {
  weekly: 7,
  biweekly: 15,
  monthly: 30,
};

function formatBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
  }).format(Number(value) || 0);
}

interface CatalogAiAutomationTabProps {
  userId: string | null;
  canEdit: boolean;
  runningFullSync: boolean;
  syncProgressText: string | null;
  onRunFullSync: () => Promise<void>;
  onNotify: (type: 'ok' | 'err', text: string) => void;
  refreshSignal: number;
}

export function CatalogAiAutomationTab({
  userId,
  canEdit,
  runningFullSync,
  syncProgressText,
  onRunFullSync,
  onNotify,
  refreshSignal,
}: CatalogAiAutomationTabProps) {
  const [loading, setLoading] = useState(true);
  const [settings, setSettings] = useState<CatalogAiSyncSettings | null>(null);
  const [sources, setSources] = useState<CatalogTrustedSource[]>([]);
  const [history, setHistory] = useState<CatalogPriceHistoryEntry[]>([]);
  const [savingSettings, setSavingSettings] = useState(false);

  const [frequency, setFrequency] = useState<SyncFrequency>('biweekly');
  const [maxVariation, setMaxVariation] = useState('25');
  const [approvalMode, setApprovalMode] = useState<'auto_within_limit' | 'review_all'>(
    'auto_within_limit'
  );
  const [prioritizeGoiania, setPrioritizeGoiania] = useState(true);

  const [modalOpen, setModalOpen] = useState(false);
  const [newKind, setNewKind] = useState<TrustedSourceKind>('store_local_open');
  const [newName, setNewName] = useState('');
  const [newDomain, setNewDomain] = useState('');
  const [newCity, setNewCity] = useState('Goiânia-GO');
  const [newPriority, setNewPriority] = useState('25');
  const [newCategories, setNewCategories] = useState<CatalogCategory[]>([]);
  const [newNotes, setNewNotes] = useState('');
  const [savingSource, setSavingSource] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const [settingsRes, sourcesRes, historyRes] = await Promise.all([
      getCatalogAiSyncSettings(),
      listTrustedSources(),
      listCatalogPriceHistory(50),
    ]);

    if (settingsRes.data) {
      setSettings(settingsRes.data);
      setFrequency(settingsRes.data.frequency);
      setMaxVariation(String(settingsRes.data.max_auto_variation_pct));
      setApprovalMode(settingsRes.data.approval_mode);
      setPrioritizeGoiania(settingsRes.data.prioritize_goiania_stores);
    }
    setSources(sourcesRes.data);
    setHistory(historyRes.data);
    setLoading(false);
  }, []);

  useEffect(() => {
    void loadAll();
  }, [loadAll, refreshSignal]);

  const handleSaveSettings = async () => {
    if (!canEdit || !userId) return;
    setSavingSettings(true);
    const parsedMax = Number(maxVariation.replace(',', '.'));
    const safeMax = Number.isFinite(parsedMax) && parsedMax >= 1 ? Math.min(100, parsedMax) : 25;
    const intervalDays = frequency === 'manual' ? 15 : FREQUENCY_DAYS[frequency];
    const nextRunAt =
      frequency === 'manual'
        ? null
        : computeNextRunIso(settings?.last_run_at ?? new Date().toISOString(), intervalDays);

    const { data, error } = await updateCatalogAiSyncSettings(
      {
        frequency,
        interval_days: intervalDays,
        approval_mode: approvalMode,
        max_auto_variation_pct: safeMax,
        prioritize_goiania_stores: prioritizeGoiania,
        next_run_at: nextRunAt,
      },
      userId
    );
    setSavingSettings(false);
    if (error || !data) {
      onNotify('err', `Erro ao salvar política de automação: ${error ?? 'falha'}`);
      return;
    }
    setSettings(data);
    setMaxVariation(String(data.max_auto_variation_pct));
    onNotify('ok', 'Configurações da atualização automática por IA salvas.');
  };

  const handleToggleSource = async (src: CatalogTrustedSource) => {
    if (!canEdit) return;
    const { error } = await toggleTrustedSourceActive(src.id, !src.is_active);
    if (error) {
      onNotify('err', `Erro ao atualizar fonte: ${error}`);
      return;
    }
    setSources((prev) =>
      prev.map((item) => (item.id === src.id ? { ...item, is_active: !src.is_active } : item))
    );
  };

  const handleDeleteSource = async (src: CatalogTrustedSource) => {
    if (!canEdit) return;
    const { error } = await deleteTrustedSource(src.id);
    if (error) {
      onNotify('err', `Erro ao remover fonte: ${error}`);
      return;
    }
    setSources((prev) => prev.filter((item) => item.id !== src.id));
    onNotify('ok', `Fonte "${src.name}" removida da lista homologada.`);
  };

  const handleCreateSource = async (e: FormEvent) => {
    e.preventDefault();
    if (!canEdit || !newName.trim()) return;
    setSavingSource(true);
    const { item, error } = await upsertTrustedSource({
      kind: newKind,
      name: newName.trim(),
      domain: newDomain.trim(),
      city_state: newCity.trim(),
      categories: newCategories,
      priority: Number(newPriority) || 50,
      notes: newNotes.trim(),
      is_active: true,
    });
    setSavingSource(false);
    if (error || !item) {
      onNotify('err', `Erro ao cadastrar fonte: ${error ?? 'falha'}`);
      return;
    }
    setSources((prev) => [...prev, item].sort((a, b) => a.priority - b.priority));
    setModalOpen(false);
    setNewName('');
    setNewDomain('');
    setNewNotes('');
    setNewCategories([]);
    onNotify('ok', `"${item.name}" adicionada às fontes homologadas.`);
  };

  const toggleNewCategory = (cat: CatalogCategory) => {
    setNewCategories((prev) =>
      prev.includes(cat) ? prev.filter((c) => c !== cat) : [...prev, cat]
    );
  };

  if (loading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-xs text-walco-graphite-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-walco-navy-900" />
        <span>Carregando fontes homologadas e histórico da IA...</span>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Painel de Automação Quinzenal */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="inline-flex items-center gap-2 rounded-full bg-walco-green-500/15 px-3 py-0.5 text-[10px] font-bold tracking-wider text-walco-navy-900 uppercase">
              <Sparkles className="h-3.5 w-3.5 text-walco-green-600" />
              <span>Atualização Automática por IA</span>
            </div>
            <h2 className="text-base font-bold text-walco-navy-900">
              Agenda Quinzenal &amp; Guardas de Segurança
            </h2>
            <p className="text-xs text-walco-graphite-600">
              Consulta preços públicos reais apenas nas lojas e fabricantes homologados abaixo.
              Nunca altera mão de obra, rateios, BDI, impostos ou insumos gerais.
            </p>
          </div>

          {canEdit && (
            <button
              type="button"
              disabled={runningFullSync}
              onClick={() => void onRunFullSync()}
              className="inline-flex items-center gap-2 rounded-xl bg-walco-navy-900 px-4 py-2.5 text-xs font-bold text-white shadow-sm hover:bg-walco-navy-800 disabled:opacity-60"
            >
              {runningFullSync ? (
                <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
              ) : (
                <Sparkles className="h-4 w-4 text-walco-green-400" />
              )}
              <span>
                {runningFullSync ? 'Atualizando catálogo...' : 'Atualizar Catálogo Completo (IA)'}
              </span>
            </button>
          )}
        </div>

        {syncProgressText && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-walco-navy-900/15 bg-walco-surface px-3.5 py-2.5 text-xs font-semibold text-walco-navy-900">
            <Loader2 className="h-4 w-4 animate-spin text-walco-green-600" />
            <span>{syncProgressText}</span>
          </div>
        )}

        <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-slate-200 bg-walco-surface/70 p-3">
            <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Última execução
            </div>
            <div className="mt-1 text-xs font-bold text-walco-navy-900">
              {settings?.last_run_at ? formatDateTimePtBr(settings.last_run_at) : 'Ainda não executada'}
            </div>
            {settings?.last_run_at && (
              <div className="mt-0.5 text-[11px] text-slate-600">
                {settings.last_run_trigger === 'cron' ? 'Automática' : 'Manual'} •{' '}
                {settings.last_run_updated_count} atualizados, {settings.last_run_suggested_count}{' '}
                sugestões
              </div>
            )}
          </div>

          <div className="rounded-xl border border-slate-200 bg-walco-surface/70 p-3">
            <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Próxima execução agendada
            </div>
            <div className="mt-1 text-xs font-bold text-walco-navy-900">
              {frequency === 'manual'
                ? 'Desativada (manual)'
                : formatDateTimePtBr(settings?.next_run_at)}
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              Verificação diária às 04:00 (Brasília)
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-walco-surface/70 p-3">
            <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Fontes ativas
            </div>
            <div className="mt-1 text-xs font-bold text-walco-navy-900">
              {sources.filter((s) => s.is_active && s.kind.includes('open')).length} lojas com preço aberto
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              {sources.filter((s) => s.is_active && s.kind === 'manufacturer').length} fabricantes 1ª linha
            </div>
          </div>

          <div className="rounded-xl border border-slate-200 bg-walco-surface/70 p-3">
            <div className="text-[10px] font-bold tracking-wider text-slate-500 uppercase">
              Categorias cobertas
            </div>
            <div className="mt-1 text-xs font-bold text-walco-navy-900">
              8 categorias de materiais
            </div>
            <div className="mt-0.5 text-[11px] text-slate-600">
              MO, rateios e impostos permanecem manuais
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 border-t border-slate-100 pt-4 sm:grid-cols-2 lg:grid-cols-4">
          <label className="space-y-1 text-xs">
            <span className="block font-bold text-walco-navy-900 uppercase">Frequência</span>
            <select
              disabled={!canEdit}
              value={frequency}
              onChange={(e) => setFrequency(e.target.value as SyncFrequency)}
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              {(Object.keys(FREQUENCY_LABELS) as SyncFrequency[]).map((key) => (
                <option key={key} value={key}>
                  {FREQUENCY_LABELS[key]}
                </option>
              ))}
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="block font-bold text-walco-navy-900 uppercase">Modo de aprovação</span>
            <select
              disabled={!canEdit}
              value={approvalMode}
              onChange={(e) =>
                setApprovalMode(e.target.value as 'auto_within_limit' | 'review_all')
              }
              className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs"
            >
              <option value="auto_within_limit">Aplicar automaticamente até o limite %</option>
              <option value="review_all">Apenas sugerir (revisão manual)</option>
            </select>
          </label>

          <label className="space-y-1 text-xs">
            <span className="block font-bold text-walco-navy-900 uppercase">
              Limite variação automática (%)
            </span>
            <input
              type="text"
              inputMode="decimal"
              disabled={!canEdit || approvalMode === 'review_all'}
              value={maxVariation}
              onChange={(e) => setMaxVariation(e.target.value.replace(/[^0-9.,]/g, ''))}
              className="w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold disabled:bg-slate-100"
            />
          </label>

          <div className="flex flex-col justify-end gap-2">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-walco-navy-900">
              <input
                type="checkbox"
                disabled={!canEdit}
                checked={prioritizeGoiania}
                onChange={(e) => setPrioritizeGoiania(e.target.checked)}
                className="h-4 w-4 accent-walco-green-600"
              />
              <span>Priorizar lojas de Goiânia-GO</span>
            </label>
            {canEdit && (
              <button
                type="button"
                disabled={savingSettings}
                onClick={() => void handleSaveSettings()}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-walco-green-500 px-3 py-2 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400 disabled:opacity-60"
              >
                {savingSettings ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Save className="h-3.5 w-3.5" />
                )}
                <span>Salvar Política</span>
              </button>
            )}
          </div>
        </div>
      </section>

      {/* Fontes e Fabricantes Homologados */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-sm font-bold text-walco-navy-900">
              Lojas, Distribuidores B2B &amp; Fabricantes Homologados
            </h3>
            <p className="text-xs text-walco-graphite-600">
              A IA consulta exclusivamente lojas com preço aberto e filtra marcas de 1ª linha.
              Distribuidores B2B ficam listados para referência de cotação PDF/WhatsApp.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={() => setModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800"
            >
              <Plus className="h-4 w-4 text-walco-green-400" />
              <span>Adicionar fonte / marca</span>
            </button>
          )}
        </div>

        <div className="mt-4 space-y-5">
          {SOURCE_KINDS_ORDER.map((kind) => {
            const list = sources.filter((s) => s.kind === kind);
            const Icon = kind === 'manufacturer' ? Factory : Store;
            return (
              <div key={kind}>
                <div className="mb-2 flex items-center gap-2">
                  <Icon className="h-4 w-4 text-walco-navy-900" />
                  <h4 className="text-xs font-bold tracking-wide text-walco-navy-900 uppercase">
                    {TRUSTED_SOURCE_KIND_LABELS[kind]}
                  </h4>
                  <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-600">
                    {list.filter((s) => s.is_active).length}/{list.length}
                  </span>
                </div>

                <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
                  {list.map((src) => (
                    <div
                      key={src.id}
                      className={`flex items-start justify-between gap-2 rounded-xl border p-3 text-xs transition-opacity ${
                        src.is_active
                          ? 'border-slate-200 bg-white'
                          : 'border-slate-200 bg-slate-50 opacity-55'
                      }`}
                    >
                      <div className="min-w-0 flex-1 space-y-0.5">
                        <div className="flex items-center gap-1.5">
                          <span className="truncate font-bold text-walco-navy-900">{src.name}</span>
                        </div>
                        {src.domain && (
                          <div className="truncate font-mono text-[10px] text-walco-navy-600">
                            {src.domain}
                          </div>
                        )}
                        {src.city_state && (
                          <div className="inline-flex items-center gap-1 text-[10px] text-slate-500">
                            <MapPin className="h-3 w-3" />
                            <span>{src.city_state}</span>
                          </div>
                        )}
                        {src.categories.length > 0 && (
                          <div className="flex flex-wrap gap-1 pt-1">
                            {src.categories.map((c) => (
                              <span
                                key={c}
                                className="rounded bg-walco-surface px-1.5 py-0.5 text-[10px] font-semibold text-walco-navy-900"
                              >
                                {AI_CATEGORY_LABELS[c as keyof typeof AI_CATEGORY_LABELS] ?? c}
                              </span>
                            ))}
                          </div>
                        )}
                      </div>

                      {canEdit && (
                        <div className="flex shrink-0 items-center gap-1.5">
                          <input
                            type="checkbox"
                            checked={src.is_active}
                            onChange={() => void handleToggleSource(src)}
                            title={src.is_active ? 'Desativar fonte' : 'Ativar fonte'}
                            className="h-4 w-4 accent-walco-green-600"
                          />
                          <button
                            type="button"
                            onClick={() => void handleDeleteSource(src)}
                            title="Remover fonte"
                            className="rounded p-1 text-slate-400 hover:bg-rose-50 hover:text-rose-600"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* Histórico de Preços */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="flex items-center gap-2 border-b border-slate-100 px-5 py-3.5">
          <History className="h-4 w-4 text-walco-navy-900" />
          <h3 className="text-sm font-bold text-walco-navy-900">
            Histórico de Atualizações de Preço
          </h3>
        </div>

        {history.length === 0 ? (
          <div className="p-8 text-center text-xs text-slate-500">
            Nenhuma alteração registrada ainda. As atualizações automáticas da IA e edições
            manuais aparecerão aqui com trilha completa.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-slate-200 bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Data / Hora</th>
                  <th className="px-3 py-2.5">Item</th>
                  <th className="px-3 py-2.5 text-right">Anterior</th>
                  <th className="px-3 py-2.5 text-right">Novo</th>
                  <th className="px-3 py-2.5 text-right">Variação</th>
                  <th className="px-3 py-2.5">Origem</th>
                  <th className="px-4 py-2.5">Loja / Marca</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {history.map((entry) => {
                  const up = entry.variation_pct > 0;
                  const down = entry.variation_pct < 0;
                  return (
                    <tr key={entry.id}>
                      <td className="px-4 py-2.5 whitespace-nowrap text-slate-600">
                        {formatDateTimePtBr(entry.created_at)}
                      </td>
                      <td className="px-3 py-2.5">
                        <div className="font-semibold text-walco-navy-900">{entry.item_name}</div>
                        <div className="font-mono text-[10px] text-slate-400">{entry.item_key}</div>
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-slate-600">
                        {formatBrl(entry.previous_price_brl)}
                      </td>
                      <td className="px-3 py-2.5 text-right font-bold whitespace-nowrap text-walco-navy-900">
                        {formatBrl(entry.new_price_brl)}
                      </td>
                      <td className="px-3 py-2.5 text-right whitespace-nowrap">
                        <span
                          className={`inline-flex rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            up
                              ? 'bg-rose-50 text-rose-700'
                              : down
                                ? 'bg-emerald-50 text-emerald-700'
                                : 'bg-slate-100 text-slate-600'
                          }`}
                        >
                          {entry.variation_pct > 0 ? '+' : ''}
                          {entry.variation_pct.toFixed(1)}%
                        </span>
                      </td>
                      <td className="px-3 py-2.5 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                            entry.origin === 'ia_web'
                              ? 'bg-walco-green-500/15 text-walco-navy-900'
                              : 'bg-slate-100 text-slate-700'
                          }`}
                        >
                          {entry.origin === 'ia_web' ? (
                            <Sparkles className="h-3 w-3 text-walco-green-600" />
                          ) : (
                            <CheckCircle2 className="h-3 w-3 text-slate-500" />
                          )}
                          <span>
                            {entry.origin === 'ia_web'
                              ? 'IA Web'
                              : entry.origin === 'cotacao_fornecedor'
                                ? 'Cotação'
                                : 'Manual'}
                          </span>
                        </span>
                      </td>
                      <td className="px-4 py-2.5">
                        <div className="flex items-center gap-1.5">
                          <span className="text-slate-700">
                            {[entry.source_name, entry.brand].filter(Boolean).join(' • ') || '—'}
                          </span>
                          {entry.source_url && entry.source_url.startsWith('http') && (
                            <a
                              href={entry.source_url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex text-walco-navy-600 hover:text-walco-green-600"
                              title="Abrir anúncio de origem"
                            >
                              <ExternalLink className="h-3.5 w-3.5" />
                            </a>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal Nova Fonte / Fabricante */}
      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/70 p-4 backdrop-blur-sm"
          onClick={() => !savingSource && setModalOpen(false)}
        >
          <form
            onSubmit={(e) => void handleCreateSource(e)}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md space-y-4 rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
          >
            <div className="flex items-center justify-between">
              <h3 className="text-base font-bold text-walco-navy-900">
                Adicionar Fonte ou Fabricante
              </h3>
              <button
                type="button"
                onClick={() => !savingSource && setModalOpen(false)}
                className="text-slate-400 hover:text-walco-navy-900"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-bold text-walco-navy-900 uppercase">Tipo</label>
                <select
                  value={newKind}
                  onChange={(e) => setNewKind(e.target.value as TrustedSourceKind)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2"
                >
                  {SOURCE_KINDS_ORDER.map((k) => (
                    <option key={k} value={k}>
                      {TRUSTED_SOURCE_KIND_LABELS[k]}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block font-bold text-walco-navy-900 uppercase">Nome *</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Ex.: Eletro Goiânia"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-walco-navy-900 uppercase">
                    Domínio (site)
                  </label>
                  <input
                    type="text"
                    value={newDomain}
                    onChange={(e) => setNewDomain(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                    placeholder="exemplo.com.br"
                  />
                </div>
                <div>
                  <label className="block font-bold text-walco-navy-900 uppercase">Cidade/UF</label>
                  <input
                    type="text"
                    value={newCity}
                    onChange={(e) => setNewCity(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-bold text-walco-navy-900 uppercase">
                    Prioridade
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={999}
                    value={newPriority}
                    onChange={(e) => setNewPriority(e.target.value)}
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  />
                </div>
                <div className="flex items-end pb-2 text-[10px] text-slate-500">
                  Menor número = pesquisada primeiro
                </div>
              </div>
              <div>
                <span className="block font-bold text-walco-navy-900 uppercase">
                  Categorias (vazio = todas)
                </span>
                <div className="mt-1.5 flex flex-wrap gap-1.5">
                  {AI_UPDATABLE_CATEGORIES.map((cat) => {
                    const selected = newCategories.includes(cat);
                    return (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => toggleNewCategory(cat)}
                        className={`rounded-md border px-2 py-1 text-[10px] font-bold ${
                          selected
                            ? 'border-walco-navy-900 bg-walco-navy-900 text-white'
                            : 'border-slate-300 bg-white text-slate-700'
                        }`}
                      >
                        {AI_CATEGORY_LABELS[cat]}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div>
                <label className="block font-bold text-walco-navy-900 uppercase">Observações</label>
                <input
                  type="text"
                  value={newNotes}
                  onChange={(e) => setNewNotes(e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                  placeholder="Opcional"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                disabled={savingSource}
                onClick={() => setModalOpen(false)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="submit"
                disabled={savingSource || !newName.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white disabled:opacity-60"
              >
                {savingSource && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Cadastrar</span>
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
