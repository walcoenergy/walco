import { useEffect, useState } from 'react';
import {
  AlertTriangle,
  CheckSquare,
  Copy,
  Download,
  ExternalLink,
  FileEdit,
  FileText,
  Loader2,
  Mail,
  MapPin,
  MessageSquare,
  Phone,
  Plus,
  Send,
  Trash2,
  UserCheck,
  X,
} from 'lucide-react';
import {
  getDocumentSignedUrl,
  listProposalDocuments,
  PROPOSAL_DOC_TYPE_LABELS,
} from './costEngineering/proposalDocumentsService';
import type { ProposalDocumentRecord } from './costEngineering/costTypes';
import {
  formatCurrencyBrl,
  formatIsoDateBr,
  getStageBadgeClass,
  PROPOSAL_CATEGORY_LABELS,
  QUICK_CHECKLIST_SUGGESTIONS,
} from './proposalTemplates';
import type {
  KanbanStageRecord,
  ProposalActivityNote,
  ProposalAssigneeOption,
  ProposalChecklistItem,
  ProposalStatus,
  SavedCommercialProposal,
} from './proposalTypes';

interface ProposalCardModalProps {
  record: SavedCommercialProposal;
  stages: KanbanStageRecord[];
  assignees: ProposalAssigneeOption[];
  currentUserId: string;
  currentUserName: string;
  isAdmin: boolean;
  canEdit: boolean;
  readOnlyClient?: boolean;
  onClose: () => void;
  onOpenEditor: (record: SavedCommercialProposal) => void;
  onExportPdf: (record: SavedCommercialProposal) => void;
  onDuplicate: (record: SavedCommercialProposal) => void;
  onDelete: (record: SavedCommercialProposal) => void;
  onMoveStage: (record: SavedCommercialProposal, nextStageSlug: ProposalStatus) => void;
  onUpdateMeta: (
    id: string,
    patch: {
      assigned_to?: string | null;
      loss_reason?: string | null;
      checklist?: ProposalChecklistItem[];
      activity_notes?: ProposalActivityNote[];
    }
  ) => Promise<void>;
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function formatDateTimeBr(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(dt);
}

function toWhatsappHref(phone: string | null): string | null {
  const digits = (phone ?? '').replace(/\D+/g, '');
  if (digits.length < 8) return null;
  const full = digits.startsWith('55') ? digits : `55${digits}`;
  return `https://wa.me/${full}`;
}

export function ProposalCardModal({
  record,
  stages,
  assignees,
  currentUserId,
  currentUserName,
  isAdmin,
  canEdit,
  readOnlyClient = false,
  onClose,
  onOpenEditor,
  onExportPdf,
  onDuplicate,
  onDelete,
  onMoveStage,
  onUpdateMeta,
}: ProposalCardModalProps) {
  const [newCheckText, setNewCheckText] = useState('');
  const [newNoteText, setNewNoteText] = useState('');
  const [lossReasonDraft, setLossReasonDraft] = useState(record.loss_reason ?? '');
  const [savingField, setSavingField] = useState(false);
  const [docs, setDocs] = useState<ProposalDocumentRecord[]>([]);

  useEffect(() => {
    setLossReasonDraft(record.loss_reason ?? '');
  }, [record.id, record.loss_reason]);

  useEffect(() => {
    if (readOnlyClient || !canEdit) {
      setDocs([]);
      return;
    }
    let active = true;
    void listProposalDocuments(record.id).then(({ data }) => {
      if (active) setDocs(data);
    });
    return () => {
      active = false;
    };
  }, [record.id, readOnlyClient, canEdit]);

  const activeStage = stages.find((s) => s.slug === record.status);
  const doneCount = record.checklist.filter((c) => c.done).length;
  const checkPct =
    record.checklist.length > 0 ? Math.round((doneCount / record.checklist.length) * 100) : 0;
  const waHref = toWhatsappHref(record.client_phone);
  const canDeleteCard = isAdmin || (canEdit && record.user_id === currentUserId);

  const handleToggleCheckItem = async (itemId: string) => {
    if (!canEdit) return;
    const next = record.checklist.map((it) =>
      it.id === itemId ? { ...it, done: !it.done } : it
    );
    await onUpdateMeta(record.id, { checklist: next });
  };

  const handleAddCheckItem = async (textRaw: string) => {
    const text = textRaw.trim();
    if (!canEdit || !text) return;
    const next: ProposalChecklistItem[] = [
      ...record.checklist,
      {
        id: makeId('chk'),
        text,
        done: false,
        createdAt: new Date().toISOString(),
      },
    ];
    setNewCheckText('');
    await onUpdateMeta(record.id, { checklist: next });
  };

  const handleRemoveCheckItem = async (itemId: string) => {
    if (!canEdit) return;
    const next = record.checklist.filter((it) => it.id !== itemId);
    await onUpdateMeta(record.id, { checklist: next });
  };

  const handleAddNote = async () => {
    const text = newNoteText.trim();
    if (!canEdit || !text) return;
    setSavingField(true);
    const next: ProposalActivityNote[] = [
      {
        id: makeId('note'),
        authorId: currentUserId,
        authorName: currentUserName || 'Equipe Walco',
        text,
        createdAt: new Date().toISOString(),
        kind: 'note',
      },
      ...record.activity_notes,
    ];
    setNewNoteText('');
    await onUpdateMeta(record.id, { activity_notes: next });
    setSavingField(false);
  };

  const handleSaveLossReason = async () => {
    if (!canEdit) return;
    setSavingField(true);
    await onUpdateMeta(record.id, { loss_reason: lossReasonDraft.trim() || null });
    setSavingField(false);
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/75 p-3 backdrop-blur-sm sm:p-5"
      onClick={onClose}
    >
      <div
        className="max-h-[92vh] w-full max-w-4xl overflow-y-auto rounded-2xl border border-slate-200 bg-white shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Cabeçalho do Cartão */}
        <div className="flex items-start justify-between gap-4 border-b border-slate-200 bg-walco-navy-950 px-5 py-4 text-white sm:px-6">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${getStageBadgeClass(
                  record.status,
                  stages
                )}`}
              >
                {activeStage?.title ?? record.status}
              </span>
              <span className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-semibold text-walco-green-400">
                {PROPOSAL_CATEGORY_LABELS[record.category]}
              </span>
              <span className="font-mono text-xs text-slate-300">{record.proposal_number}</span>
            </div>
            <h2 className="mt-2 truncate text-lg font-extrabold text-white sm:text-xl">
              {record.client_name}
            </h2>
            <p className="text-xs text-slate-300">{record.title}</p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="shrink-0 rounded-lg border border-white/15 p-1.5 text-slate-300 hover:bg-white/10 hover:text-white"
            aria-label="Fechar detalhes do cartão"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Corpo Principal: Esquerda (Contato, Perda, Checklist, Notas) + Direita (Etapa, Responsável, Ações) */}
        <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12 sm:p-6">
          {/* Coluna Esquerda */}
          <div className="space-y-6 lg:col-span-8">
            {/* Dados de Contato */}
            <div className="rounded-xl border border-slate-200 bg-walco-surface p-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
                  Dados do Cliente
                </h3>
                {waHref && (
                  <a
                    href={waHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-1 text-[11px] font-bold text-white hover:bg-emerald-500"
                  >
                    <Phone className="h-3 w-3" />
                    <span>Abrir WhatsApp</span>
                    <ExternalLink className="h-3 w-3" />
                  </a>
                )}
              </div>

              <div className="mt-3 grid grid-cols-1 gap-2 text-xs text-walco-graphite-600 sm:grid-cols-2">
                <div className="flex items-center gap-2">
                  <UserCheck className="h-3.5 w-3.5 shrink-0 text-walco-navy-600" />
                  <span>{record.client_contact || 'Contato não informado'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Phone className="h-3.5 w-3.5 shrink-0 text-walco-green-600" />
                  <span>{record.client_phone || 'Telefone não informado'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <Mail className="h-3.5 w-3.5 shrink-0 text-walco-navy-600" />
                  <span className="truncate">{record.client_email || 'E-mail não informado'}</span>
                </div>
                <div className="flex items-center gap-2">
                  <MapPin className="h-3.5 w-3.5 shrink-0 text-walco-navy-600" />
                  <span className="truncate">{record.client_address || 'Endereço não informado'}</span>
                </div>
              </div>
            </div>

            {/* Motivo da Perda (exibido apenas para equipe interna quando em etapa de perda ou já preenchido) */}
            {!readOnlyClient && (activeStage?.is_loss_stage || Boolean(record.loss_reason)) && (
              <div className="rounded-xl border border-rose-300 bg-rose-50/70 p-4">
                <div className="flex items-center gap-2 text-xs font-bold text-rose-900 uppercase">
                  <AlertTriangle className="h-4 w-4 text-rose-600" />
                  <span>Motivo da Perda</span>
                </div>
                <div className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input
                    type="text"
                    disabled={!canEdit}
                    value={lossReasonDraft}
                    onChange={(e) => setLossReasonDraft(e.target.value)}
                    placeholder="Ex.: Fechou com concorrente, prazo, orçamento..."
                    className="flex-1 rounded-lg border border-rose-200 bg-white px-3 py-1.5 text-xs text-rose-950 focus:border-rose-400 focus:outline-none"
                  />
                  {canEdit && (
                    <button
                      type="button"
                      disabled={savingField}
                      onClick={() => void handleSaveLossReason()}
                      className="rounded-lg bg-rose-700 px-3 py-1.5 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-60"
                    >
                      Salvar Motivo
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Checklist de Pendências (oculto para cliente) */}
            {!readOnlyClient && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <div className="flex items-center justify-between gap-2">
                <h3 className="flex items-center gap-2 text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
                  <CheckSquare className="h-4 w-4 text-walco-green-600" />
                  <span>Checklist de Pendências</span>
                </h3>
                {record.checklist.length > 0 && (
                  <span className="text-xs font-bold text-walco-navy-900">
                    {doneCount}/{record.checklist.length} ({checkPct}%)
                  </span>
                )}
              </div>

              {record.checklist.length > 0 && (
                <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full bg-walco-green-500 transition-all"
                    style={{ width: `${checkPct}%` }}
                  />
                </div>
              )}

              <div className="mt-3 space-y-2">
                {record.checklist.map((item) => (
                  <div
                    key={item.id}
                    className="flex items-center justify-between gap-2 rounded-lg border border-slate-100 bg-walco-surface px-3 py-2 text-xs"
                  >
                    <label className="flex flex-1 cursor-pointer items-center gap-2.5">
                      <input
                        type="checkbox"
                        disabled={!canEdit}
                        checked={item.done}
                        onChange={() => void handleToggleCheckItem(item.id)}
                        className="h-4 w-4 accent-walco-green-600"
                      />
                      <span
                        className={
                          item.done
                            ? 'text-slate-400 line-through'
                            : 'font-medium text-walco-navy-900'
                        }
                      >
                        {item.text}
                      </span>
                    </label>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => void handleRemoveCheckItem(item.id)}
                        className="text-slate-400 hover:text-rose-600"
                        aria-label="Remover item do checklist"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                ))}
              </div>

              {canEdit && (
                <div className="mt-3 space-y-2.5">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={newCheckText}
                      onChange={(e) => setNewCheckText(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          void handleAddCheckItem(newCheckText);
                        }
                      }}
                      placeholder="Adicionar item no checklist..."
                      className="flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                    />
                    <button
                      type="button"
                      onClick={() => void handleAddCheckItem(newCheckText)}
                      className="inline-flex items-center gap-1 rounded-lg bg-walco-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-walco-navy-800"
                    >
                      <Plus className="h-3.5 w-3.5 text-walco-green-400" />
                      <span>Adicionar</span>
                    </button>
                  </div>

                  <div className="flex flex-wrap gap-1.5">
                    {QUICK_CHECKLIST_SUGGESTIONS.filter(
                      (sug) => !record.checklist.some((c) => c.text === sug)
                    )
                      .slice(0, 4)
                      .map((sug) => (
                        <button
                          key={sug}
                          type="button"
                          onClick={() => void handleAddCheckItem(sug)}
                          className="rounded-full border border-slate-200 bg-walco-surface px-2.5 py-0.5 text-[10px] font-semibold text-walco-navy-800 hover:border-walco-green-500"
                        >
                          + {sug}
                        </button>
                      ))}
                  </div>
                </div>
              )}
            </div>
            )}

            {/* Anotações e Histórico Cronológico (oculto para cliente) */}
            {!readOnlyClient && (
            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <h3 className="flex items-center gap-2 text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
                <MessageSquare className="h-4 w-4 text-walco-green-600" />
                <span>Anotações &amp; Histórico ({record.activity_notes.length})</span>
              </h3>

              {canEdit && (
                <div className="mt-3 flex flex-col gap-2 sm:flex-row">
                  <textarea
                    rows={2}
                    value={newNoteText}
                    onChange={(e) => setNewNoteText(e.target.value)}
                    placeholder="Escreva uma atualização do atendimento, ligação, visita técnica ou negociação..."
                    className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                  />
                  <button
                    type="button"
                    disabled={savingField || !newNoteText.trim()}
                    onClick={() => void handleAddNote()}
                    className="inline-flex shrink-0 items-center justify-center gap-1.5 self-end rounded-lg bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-50"
                  >
                    {savingField ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Send className="h-3.5 w-3.5 text-walco-green-400" />
                    )}
                    <span>Registrar</span>
                  </button>
                </div>
              )}

              <div className="mt-4 max-h-60 space-y-2.5 overflow-y-auto">
                {record.activity_notes.length === 0 ? (
                  <p className="text-xs text-slate-400">Nenhuma anotação registrada ainda.</p>
                ) : (
                  record.activity_notes.map((note) => (
                    <div
                      key={note.id}
                      className={`rounded-lg border px-3 py-2 text-xs ${
                        note.kind === 'stage_change'
                          ? 'border-slate-200 bg-slate-50 text-walco-graphite-600'
                          : 'border-walco-green-500/25 bg-walco-surface text-walco-navy-900'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2 text-[10px] font-bold text-slate-500">
                        <span>{note.authorName}</span>
                        <span>{formatDateTimeBr(note.createdAt)}</span>
                      </div>
                      <p className="mt-1 whitespace-pre-wrap">{note.text}</p>
                    </div>
                  ))
                )}
              </div>
            </div>
            )}
          </div>

          {/* Coluna Direita (Propriedades e Ações) */}
          <div className="space-y-4 lg:col-span-4">
            <div className="rounded-xl border border-slate-200 bg-walco-surface p-4 space-y-3.5">
              <div>
                <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                  Etapa no Quadro
                </label>
                <select
                  disabled={!canEdit}
                  value={record.status}
                  onChange={(e) => onMoveStage(record, e.target.value)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-walco-navy-900"
                >
                  {stages.map((st) => (
                    <option key={st.slug} value={st.slug}>
                      {st.title}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                  Responsável Interno
                </label>
                <select
                  disabled={!canEdit}
                  value={record.assigned_to ?? ''}
                  onChange={(e) =>
                    void onUpdateMeta(record.id, { assigned_to: e.target.value || null })
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold text-walco-navy-900"
                >
                  <option value="">Sem responsável</option>
                  {assignees.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="rounded-lg border border-slate-200 bg-white p-3">
                <div className="text-[10px] font-bold text-walco-graphite-600 uppercase">
                  Investimento da Proposta
                </div>
                <div className="mt-0.5 text-lg font-extrabold text-walco-navy-900">
                  {Number(record.total_brl) > 0
                    ? formatCurrencyBrl(Number(record.total_brl))
                    : 'A definir no editor'}
                </div>
                <div className="mt-1 text-[11px] text-walco-graphite-600">
                  Emissão: {formatIsoDateBr(record.issue_date)} • Val.:{' '}
                  {formatIsoDateBr(record.valid_until)}
                </div>
              </div>
            </div>

            <div className="space-y-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => onOpenEditor(record)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-navy-900 px-4 py-3 text-xs font-bold text-white shadow-sm hover:bg-walco-navy-800"
                >
                  <FileEdit className="h-4 w-4 text-walco-green-400" />
                  <span>Abrir Editor Completo da Proposta</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => onExportPdf(record)}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-green-500 px-4 py-2.5 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
              >
                <Download className="h-4 w-4" />
                <span>{readOnlyClient ? 'Baixar / Imprimir PDF' : 'Baixar PDF da Proposta'}</span>
              </button>

              {canEdit && (
                <button
                  type="button"
                  onClick={() => onDuplicate(record)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-slate-300 bg-white px-4 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                >
                  <Copy className="h-3.5 w-3.5" />
                  <span>Duplicar Cartão</span>
                </button>
              )}

              {canDeleteCard && (
                <button
                  type="button"
                  onClick={() => onDelete(record)}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-rose-200 bg-white px-4 py-2 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                  <span>Excluir Cartão</span>
                </button>
              )}
            </div>

            {!readOnlyClient && canEdit && docs.length > 0 && (
              <div className="rounded-xl border border-slate-200 bg-white p-3.5 space-y-2">
                <div className="flex items-center gap-1.5 text-[10px] font-bold tracking-wider text-walco-navy-900 uppercase">
                  <FileText className="h-3.5 w-3.5 text-walco-green-600" />
                  <span>Documentos ({docs.length})</span>
                </div>
                <div className="max-h-40 space-y-1.5 overflow-y-auto">
                  {docs.map((doc) => (
                    <div
                      key={doc.id}
                      className="flex items-center justify-between gap-2 rounded-lg bg-walco-surface px-2.5 py-1.5 text-[11px]"
                    >
                      <div className="min-w-0">
                        <div className="truncate font-semibold text-walco-navy-900">
                          {doc.file_name}
                        </div>
                        <div className="text-[9px] text-slate-500">
                          {PROPOSAL_DOC_TYPE_LABELS[doc.doc_type]}
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          void getDocumentSignedUrl(doc.storage_path).then(({ url }) => {
                            if (url) window.open(url, '_blank', 'noopener,noreferrer');
                          });
                        }}
                        className="shrink-0 font-bold text-walco-navy-800 hover:text-walco-green-700"
                      >
                        Abrir
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
