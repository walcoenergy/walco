import { useRef, useState, type DragEvent, type FormEvent, type MouseEvent } from 'react';
import {
  CheckSquare,
  ChevronLeft,
  ChevronRight,
  Download,
  FileEdit,
  Loader2,
  MessageSquare,
  Plus,
  UserCheck,
  X,
} from 'lucide-react';
import {
  formatCurrencyBrl,
  formatIsoDateBr,
  getStageBadgeClass,
  getStageLabel,
  KANBAN_STAGE_COLOR_STYLES,
  PROPOSAL_CATEGORY_LABELS,
} from './proposalTemplates';
import type {
  IssuerCompanyRecord,
  KanbanStageRecord,
  ProposalAssigneeOption,
  ProposalCategory,
  ProposalStatus,
  SavedCommercialProposal,
} from './proposalTypes';

function getInitials(name: string | undefined | null): string {
  const clean = (name ?? '').trim();
  if (!clean) return 'WL';
  const parts = clean.split(/\s+/).filter(Boolean);
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export type KanbanBoardLayout = 'horizontal' | 'grid';

export interface QuickAddCardPayload {
  stageSlug: ProposalStatus;
  clientName: string;
  clientPhone: string;
  category: ProposalCategory;
  assignedTo: string | null;
  issuerCompanyId?: string | null;
  initialNote: string;
}

interface ProposalKanbanBoardProps {
  stages: KanbanStageRecord[];
  proposals: SavedCommercialProposal[];
  assignees: ProposalAssigneeOption[];
  issuers?: IssuerCompanyRecord[];
  defaultIssuerId?: string | null;
  currentUserId: string | null;
  canEdit: boolean;
  boardLayout?: KanbanBoardLayout;
  hideEmptyStages?: boolean;
  onCardClick: (record: SavedCommercialProposal) => void;
  onMoveCardStage: (record: SavedCommercialProposal, nextStageSlug: ProposalStatus) => void;
  onQuickCreateCard: (payload: QuickAddCardPayload) => Promise<boolean>;
}

export function ProposalKanbanBoard({
  stages,
  proposals,
  assignees,
  issuers = [],
  defaultIssuerId = null,
  currentUserId,
  canEdit,
  boardLayout = 'horizontal',
  hideEmptyStages = false,
  onCardClick,
  onMoveCardStage,
  onQuickCreateCard,
}: ProposalKanbanBoardProps) {
  const [draggingId, setDraggingId] = useState<string | null>(null);
  const [dragOverSlug, setDragOverSlug] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const panStateRef = useRef<{ active: boolean; startX: number; scrollLeft: number }>({
    active: false,
    startX: 0,
    scrollLeft: 0,
  });

  const [addingStageSlug, setAddingStageSlug] = useState<string | null>(null);
  const [quickName, setQuickName] = useState('');
  const [quickPhone, setQuickPhone] = useState('');
  const [quickCategory, setQuickCategory] = useState<ProposalCategory>('solar_bess');
  const [quickAssignee, setQuickAssignee] = useState<string>(currentUserId ?? '');
  const [quickIssuerId, setQuickIssuerId] = useState<string>(defaultIssuerId ?? '');
  const [quickNote, setQuickNote] = useState('');
  const [creatingQuick, setCreatingQuick] = useState(false);

  const assigneeById = new Map(assignees.map((a) => [a.id, a]));
  const issuerById = new Map(issuers.map((c) => [c.id, c]));

  const openQuickAdd = (stageSlug: string) => {
    setAddingStageSlug(stageSlug);
    setQuickName('');
    setQuickPhone('');
    setQuickCategory('solar_bess');
    setQuickAssignee(currentUserId ?? assignees[0]?.id ?? '');
    setQuickIssuerId(defaultIssuerId ?? issuers[0]?.id ?? '');
    setQuickNote('');
  };

  const handleQuickSubmit = async (e: FormEvent, stageSlug: string) => {
    e.preventDefault();
    if (!quickName.trim() || creatingQuick) return;
    setCreatingQuick(true);
    const ok = await onQuickCreateCard({
      stageSlug,
      clientName: quickName.trim(),
      clientPhone: quickPhone.trim(),
      category: quickCategory,
      assignedTo: quickAssignee || null,
      issuerCompanyId: quickIssuerId || null,
      initialNote: quickNote.trim(),
    });
    setCreatingQuick(false);
    if (ok) {
      setAddingStageSlug(null);
      setQuickName('');
      setQuickPhone('');
      setQuickNote('');
    }
  };

  const handleDragStart = (e: DragEvent<HTMLDivElement>, rec: SavedCommercialProposal) => {
    if (!canEdit) return;
    setDraggingId(rec.id);
    e.dataTransfer.setData('text/plain', rec.id);
    e.dataTransfer.effectAllowed = 'move';
  };

  const handleDrop = (e: DragEvent<HTMLDivElement>, targetSlug: string) => {
    e.preventDefault();
    setDragOverSlug(null);
    const cardId = e.dataTransfer.getData('text/plain') || draggingId;
    setDraggingId(null);
    if (!canEdit || !cardId) return;
    const card = proposals.find((p) => p.id === cardId);
    if (!card || card.status === targetSlug) return;
    onMoveCardStage(card, targetSlug);
  };

  const handleBoardMouseDown = (e: MouseEvent<HTMLDivElement>) => {
    if (boardLayout !== 'horizontal' || e.button !== 0 || !scrollRef.current) return;
    const target = e.target as HTMLElement;
    if (target.closest('[draggable="true"],button,input,select,textarea,a')) return;
    panStateRef.current = {
      active: true,
      startX: e.clientX,
      scrollLeft: scrollRef.current.scrollLeft,
    };
  };

  const handleBoardMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!panStateRef.current.active || !scrollRef.current) return;
    const delta = e.clientX - panStateRef.current.startX;
    scrollRef.current.scrollLeft = panStateRef.current.scrollLeft - delta;
  };

  const stopBoardPan = () => {
    panStateRef.current.active = false;
  };

  const scrollBoardBy = (delta: number) => {
    scrollRef.current?.scrollBy({ left: delta, behavior: 'smooth' });
  };

  const filteredStages =
    hideEmptyStages && !draggingId
      ? stages.filter(
          (st) =>
            addingStageSlug === st.slug || proposals.some((p) => p.status === st.slug)
        )
      : stages;
  const visibleStages = filteredStages.length > 0 ? filteredStages : stages;

  return (
    <div className="space-y-2">
      {boardLayout === 'horizontal' && visibleStages.length > 1 && (
        <div className="flex items-center justify-between gap-2 text-[11px] text-walco-graphite-600">
          <span>
            Exibindo <strong>{visibleStages.length}</strong> colunas — arraste os cartões ou
            navegue lateralmente.
          </span>
          <div className="flex shrink-0 items-center gap-1">
            <button
              type="button"
              onClick={() => scrollBoardBy(-320)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900 shadow-2xs transition-colors hover:bg-walco-surface"
              title="Rolar quadro para a esquerda"
              aria-label="Rolar quadro para a esquerda"
            >
              <ChevronLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Anterior</span>
            </button>
            <button
              type="button"
              onClick={() => scrollBoardBy(320)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900 shadow-2xs transition-colors hover:bg-walco-surface"
              title="Rolar quadro para a direita"
              aria-label="Rolar quadro para a direita"
            >
              <span className="hidden sm:inline">Próximo</span>
              <ChevronRight className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      )}

      <div
        ref={scrollRef}
        onMouseDown={handleBoardMouseDown}
        onMouseMove={handleBoardMouseMove}
        onMouseUp={stopBoardPan}
        onMouseLeave={stopBoardPan}
        className={
          boardLayout === 'grid'
            ? 'grid grid-cols-[repeat(auto-fill,minmax(236px,1fr))] items-start gap-3 pb-3'
            : 'walco-kanban-scroll flex items-start gap-2.5 overflow-x-auto pb-3'
        }
      >
        {visibleStages.map((stage) => {
          const cards = proposals.filter((p) => p.status === stage.slug);
          const colTotal = cards.reduce((acc, c) => acc + (Number(c.total_brl) || 0), 0);
          const colorStyle =
            KANBAN_STAGE_COLOR_STYLES[stage.color_token] ?? KANBAN_STAGE_COLOR_STYLES.slate;
          const isDropTarget = dragOverSlug === stage.slug;

          return (
            <div
              key={stage.slug}
              onDragOver={(e) => {
                if (!canEdit) return;
                e.preventDefault();
                if (dragOverSlug !== stage.slug) setDragOverSlug(stage.slug);
              }}
              onDragLeave={() => {
                if (dragOverSlug === stage.slug) setDragOverSlug(null);
              }}
              onDrop={(e) => handleDrop(e, stage.slug)}
              className={`flex flex-col overflow-hidden rounded-2xl border transition-all ${
                boardLayout === 'grid' ? 'w-full' : 'w-[234px] shrink-0'
              } ${
                isDropTarget
                  ? 'border-walco-green-500 bg-walco-green-500/5 ring-2 ring-walco-green-500/35'
                  : 'border-slate-200/90 bg-slate-100/80'
              }`}
            >
              {/* Faixa superior colorida */}
              <div className={`h-1.5 w-full ${colorStyle.topBar}`} />

              {/* Cabeçalho da Coluna */}
              <div className="flex items-center justify-between gap-2 px-3 py-2.5">
                <div className="flex min-w-0 items-center gap-1.5">
                  <span className={`h-2.5 w-2.5 shrink-0 rounded-full ${colorStyle.dot}`} />
                  <h3 className="truncate text-[11px] font-extrabold tracking-wide text-walco-navy-900 uppercase">
                    {stage.title}
                  </h3>
                </div>
                <span className="shrink-0 rounded-full bg-white px-2 py-0.5 text-[11px] font-bold text-walco-navy-900 shadow-xs">
                  {cards.length}
                </span>
              </div>

              {colTotal > 0 && (
                <div className="px-3 pb-1.5 text-[11px] font-semibold text-walco-graphite-600">
                  Total: <span className="text-walco-navy-900">{formatCurrencyBrl(colTotal)}</span>
                </div>
              )}

              {/* Lista de Cartões */}
              <div
                className={`space-y-1.5 overflow-y-auto px-2 pb-2 ${
                  boardLayout === 'grid' ? 'max-h-[340px]' : 'max-h-[calc(100vh-280px)]'
                }`}
              >
                {cards.length === 0 && addingStageSlug !== stage.slug && (
                  <div className="rounded-xl border border-dashed border-slate-300/80 bg-white/50 px-2.5 py-3 text-center text-[11px] text-slate-400">
                    Nenhum cartão nesta etapa
                  </div>
                )}

                {cards.map((rec) => {
                  const assignee = rec.assigned_to ? assigneeById.get(rec.assigned_to) : null;
                  const cardIssuer = rec.issuer_company_id
                    ? issuerById.get(rec.issuer_company_id)
                    : null;
                  const doneCount = rec.checklist.filter((c) => c.done).length;
                  const totalCheck = rec.checklist.length;
                  const notesCount = rec.activity_notes.length;
                  const hasMoney = Number(rec.total_brl) > 0;

                  return (
                    <div
                      key={rec.id}
                      draggable={canEdit}
                      onDragStart={(e) => handleDragStart(e, rec)}
                      onDragEnd={() => {
                        setDraggingId(null);
                        setDragOverSlug(null);
                      }}
                      onClick={() => onCardClick(rec)}
                      role="button"
                      tabIndex={0}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          onCardClick(rec);
                        }
                      }}
                      className={`group cursor-pointer rounded-xl border border-slate-200/90 bg-white px-2.5 py-2 shadow-xs transition-all hover:border-walco-navy-600/45 hover:shadow-md ${
                        draggingId === rec.id ? 'opacity-50' : ''
                      }`}
                    >
                      {/* Linha 1: empresa (se >1) + número sem sobreposição */}
                      <div className="flex items-center justify-between gap-1.5 text-[10px] leading-none">
                        <div className="min-w-0 flex-1">
                          {issuers.length > 1 ? (
                            <span
                              title={
                                cardIssuer?.brand_name ||
                                rec.payload?.issuerSnapshot?.brandName ||
                                'Walco'
                              }
                              className="inline-block max-w-[105px] truncate rounded bg-walco-navy-900 px-1.5 py-0.5 text-[9px] font-extrabold text-walco-green-400 uppercase"
                            >
                              {cardIssuer?.brand_name ||
                                rec.payload?.issuerSnapshot?.brandName ||
                                'Walco'}
                            </span>
                          ) : (
                            <span className="inline-block max-w-[130px] truncate rounded bg-walco-surface px-1.5 py-0.5 text-[9px] font-bold text-walco-navy-800">
                              {PROPOSAL_CATEGORY_LABELS[rec.category]}
                            </span>
                          )}
                        </div>
                        <span
                          title={rec.proposal_number}
                          className="shrink-0 font-mono text-[10px] font-semibold text-slate-400"
                        >
                          {hasMoney ? rec.proposal_number : 'LEAD'}
                        </span>
                      </div>

                      {/* Linha 2: Nome do cliente + subtítulo em linha única */}
                      <div
                        title={rec.client_name}
                        className="mt-1 truncate text-xs font-bold leading-tight text-walco-navy-950 group-hover:text-walco-navy-700"
                      >
                        {rec.client_name}
                      </div>
                      <div
                        title={`${PROPOSAL_CATEGORY_LABELS[rec.category]} • ${rec.title}`}
                        className="mt-0.5 truncate text-[10px] leading-tight text-slate-500"
                      >
                        {issuers.length > 1
                          ? `${PROPOSAL_CATEGORY_LABELS[rec.category]} • ${rec.title}`
                          : rec.title}
                      </div>

                      {/* Motivo de perda compacto */}
                      {rec.loss_reason && stage.is_loss_stage && (
                        <div className="mt-1 truncate rounded bg-rose-50 px-1.5 py-0.5 text-[9px] font-medium text-rose-800">
                          Perda: {rec.loss_reason}
                        </div>
                      )}

                      {/* Linha 3: Valor + indicadores e iniciais na mesma linha */}
                      {(hasMoney || totalCheck > 0 || notesCount > 0 || assignee) && (
                        <div className="mt-1.5 flex items-center justify-between gap-1.5">
                          <div className="min-w-0 truncate text-xs font-extrabold leading-none text-walco-green-700">
                            {hasMoney ? formatCurrencyBrl(Number(rec.total_brl)) : 'A orçar'}
                          </div>

                          <div className="flex shrink-0 items-center gap-1.5 text-[10px] leading-none text-slate-500">
                            {totalCheck > 0 && (
                              <span
                                title={`Checklist: ${doneCount}/${totalCheck}`}
                                className={`inline-flex items-center gap-0.5 rounded px-1 py-0.5 font-semibold ${
                                  doneCount === totalCheck
                                    ? 'bg-emerald-50 text-emerald-700'
                                    : 'bg-slate-100 text-walco-navy-900'
                                }`}
                              >
                                <CheckSquare className="h-2.5 w-2.5" />
                                <span>
                                  {doneCount}/{totalCheck}
                                </span>
                              </span>
                            )}
                            {notesCount > 0 && (
                              <span
                                title={`${notesCount} comentário(s)`}
                                className="inline-flex items-center gap-0.5 font-medium text-slate-500"
                              >
                                <MessageSquare className="h-2.5 w-2.5" />
                                <span>{notesCount}</span>
                              </span>
                            )}
                            {assignee && (
                              <span
                                title={`Responsável: ${assignee.full_name}`}
                                className="inline-flex h-5 w-5 items-center justify-center rounded-full bg-walco-navy-900 text-[9px] font-bold text-walco-green-400"
                              >
                                {getInitials(assignee.full_name)}
                              </span>
                            )}
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}

              {/* Formulário inline "+ Adicionar cartão" */}
              {addingStageSlug === stage.slug && (
                <form
                  onSubmit={(e) => void handleQuickSubmit(e, stage.slug)}
                  className="space-y-2 rounded-xl border border-walco-navy-600/30 bg-white p-3 shadow-sm"
                >
                  <input
                    type="text"
                    required
                    autoFocus
                    value={quickName}
                    onChange={(e) => setQuickName(e.target.value)}
                    placeholder="Nome do cliente / empresa *"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
                  />
                  <input
                    type="text"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    placeholder="Telefone / WhatsApp"
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                  />
                  {issuers.length > 1 && (
                    <select
                      value={quickIssuerId}
                      onChange={(e) => setQuickIssuerId(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs font-semibold text-walco-navy-900"
                    >
                      {issuers.map((emp) => (
                        <option key={emp.id} value={emp.id}>
                          Empresa: {emp.brand_name} ({emp.proposal_prefix})
                        </option>
                      ))}
                    </select>
                  )}
                  <select
                    value={quickCategory}
                    onChange={(e) => setQuickCategory(e.target.value as ProposalCategory)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-walco-graphite-900"
                  >
                    {Object.entries(PROPOSAL_CATEGORY_LABELS).map(([k, label]) => (
                      <option key={k} value={k}>
                        {label}
                      </option>
                    ))}
                  </select>
                  {assignees.length > 0 && (
                    <select
                      value={quickAssignee}
                      onChange={(e) => setQuickAssignee(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-walco-graphite-900"
                    >
                      <option value="">Sem responsável definido</option>
                      {assignees.map((u) => (
                        <option key={u.id} value={u.id}>
                          Resp.: {u.full_name}
                        </option>
                      ))}
                    </select>
                  )}
                  <textarea
                    rows={2}
                    value={quickNote}
                    onChange={(e) => setQuickNote(e.target.value)}
                    placeholder="Nota inicial (ex.: consumo kWh, bairro, interesse)..."
                    className="w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                  />
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="submit"
                      disabled={creatingQuick}
                      className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg bg-walco-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
                    >
                      {creatingQuick && <Loader2 className="h-3 w-3 animate-spin" />}
                      <span>Adicionar Cartão</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setAddingStageSlug(null)}
                      className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100"
                      aria-label="Cancelar novo cartão"
                    >
                      <X className="h-3.5 w-3.5" />
                    </button>
                  </div>
                </form>
              )}
            </div>

              {/* Botão inferior "+ Adicionar cartão" */}
              {canEdit && addingStageSlug !== stage.slug && (
                <div className="border-t border-slate-200/70 px-2 py-1.5">
                  <button
                    type="button"
                    onClick={() => openQuickAdd(stage.slug)}
                    className="flex w-full items-center gap-1.5 rounded-lg px-2 py-1.5 text-left text-xs font-semibold text-walco-graphite-600 transition-colors hover:bg-white hover:text-walco-navy-900"
                  >
                    <Plus className="h-3.5 w-3.5 text-walco-green-600" />
                    <span>Adicionar cartão</span>
                  </button>
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

interface ProposalListViewProps {
  stages: KanbanStageRecord[];
  proposals: SavedCommercialProposal[];
  assignees: ProposalAssigneeOption[];
  canEdit: boolean;
  readOnlyClient?: boolean;
  onCardClick: (record: SavedCommercialProposal) => void;
  onOpenEditor: (record: SavedCommercialProposal) => void;
  onExportPdf: (record: SavedCommercialProposal) => void;
  onMoveCardStage: (record: SavedCommercialProposal, nextStageSlug: ProposalStatus) => void;
}

export function ProposalListView({
  stages,
  proposals,
  assignees,
  canEdit,
  readOnlyClient = false,
  onCardClick,
  onOpenEditor,
  onExportPdf,
  onMoveCardStage,
}: ProposalListViewProps) {
  const assigneeById = new Map(assignees.map((a) => [a.id, a]));

  if (proposals.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-10 text-center text-xs text-walco-graphite-600">
        Nenhum cartão ou proposta encontrado com os filtros atuais.
      </div>
    );
  }

  return (
    <div className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
      <div className="overflow-x-auto">
        <table className="w-full min-w-[820px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-slate-200 bg-walco-surface text-[11px] font-bold text-walco-navy-900 uppercase">
              <th className="px-4 py-3">Nº / Data</th>
              <th className="px-4 py-3">Cliente / Objeto</th>
              <th className="px-4 py-3">Responsável</th>
              <th className="px-4 py-3">Etapa</th>
              {!readOnlyClient && <th className="px-4 py-3">Checklist</th>}
              <th className="px-4 py-3">Valor Total</th>
              <th className="px-4 py-3 text-right">Ações</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100">
            {proposals.map((rec) => {
              const assignee = rec.assigned_to ? assigneeById.get(rec.assigned_to) : null;
              const doneCheck = rec.checklist.filter((c) => c.done).length;
              return (
                <tr
                  key={rec.id}
                  onClick={() => onCardClick(rec)}
                  className="cursor-pointer hover:bg-walco-surface/70"
                >
                  <td className="px-4 py-3 align-top">
                    <div className="font-bold text-walco-navy-900">{rec.proposal_number}</div>
                    <div className="text-[11px] text-walco-graphite-600">
                      {formatIsoDateBr(rec.issue_date)}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    <div className="font-bold text-walco-navy-900">{rec.client_name}</div>
                    <div className="max-w-xs truncate text-[11px] text-walco-graphite-600">
                      {rec.title}
                    </div>
                  </td>
                  <td className="px-4 py-3 align-top">
                    {assignee ? (
                      <span className="inline-flex items-center gap-1 font-medium text-walco-navy-900">
                        <UserCheck className="h-3.5 w-3.5 text-walco-green-600" />
                        <span>{assignee.full_name}</span>
                      </span>
                    ) : (
                      <span className="text-slate-400">—</span>
                    )}
                  </td>
                  <td className="px-4 py-3 align-top" onClick={(e) => e.stopPropagation()}>
                    {canEdit ? (
                      <select
                        value={rec.status}
                        onChange={(e) => onMoveCardStage(rec, e.target.value)}
                        className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStageBadgeClass(
                          rec.status,
                          stages
                        )}`}
                      >
                        {stages.map((st) => (
                          <option key={st.slug} value={st.slug}>
                            {st.title}
                          </option>
                        ))}
                      </select>
                    ) : (
                      <span
                        className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStageBadgeClass(
                          rec.status,
                          stages
                        )}`}
                      >
                        {getStageLabel(rec.status, stages)}
                      </span>
                    )}
                  </td>
                  {!readOnlyClient && (
                    <td className="px-4 py-3 align-top text-walco-graphite-600">
                      {rec.checklist.length > 0 ? `${doneCheck}/${rec.checklist.length}` : '—'}
                    </td>
                  )}
                  <td className="px-4 py-3 align-top font-bold text-walco-navy-900">
                    {Number(rec.total_brl) > 0 ? formatCurrencyBrl(Number(rec.total_brl)) : 'A orçar'}
                  </td>
                  <td className="px-4 py-3 text-right align-top" onClick={(e) => e.stopPropagation()}>
                    <div className="inline-flex items-center gap-1.5">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() => onOpenEditor(rec)}
                          className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-walco-navy-900 hover:bg-walco-surface"
                          title="Abrir Editor Completo"
                        >
                          <FileEdit className="h-3.5 w-3.5 text-walco-navy-600" />
                          <span>Proposta</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onExportPdf(rec)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-walco-navy-900 hover:bg-walco-surface"
                        title="Baixar / Imprimir PDF"
                      >
                        <Download className="h-3.5 w-3.5 text-walco-green-600" />
                        <span>PDF</span>
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
