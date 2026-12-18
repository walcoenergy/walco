import { useState, type FormEvent } from 'react';
import { ArrowDown, ArrowUp, Loader2, Plus, Save, Trash2, X } from 'lucide-react';
import { ConfirmDialogModal } from '../../components/ConfirmDialogModal';
import {
  archiveKanbanStage,
  createKanbanStage,
  reorderKanbanStages,
  updateKanbanStage,
} from './proposalsService';
import { KANBAN_STAGE_COLOR_STYLES } from './proposalTemplates';
import type { KanbanStageColor, KanbanStageRecord } from './proposalTypes';

interface KanbanStagesManagerModalProps {
  stages: KanbanStageRecord[];
  onClose: () => void;
  onRefreshStages: () => Promise<void>;
}

const COLOR_OPTIONS = Object.entries(KANBAN_STAGE_COLOR_STYLES) as Array<
  [KanbanStageColor, (typeof KANBAN_STAGE_COLOR_STYLES)[KanbanStageColor]]
>;

export function KanbanStagesManagerModal({
  stages,
  onClose,
  onRefreshStages,
}: KanbanStagesManagerModalProps) {
  const [editingTitles, setEditingTitles] = useState<Record<string, string>>(() =>
    Object.fromEntries(stages.map((s) => [s.slug, s.title]))
  );
  const [newTitle, setNewTitle] = useState('');
  const [newColor, setNewColor] = useState<KanbanStageColor>('indigo');
  const [newIsLoss, setNewIsLoss] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [stageToArchive, setStageToArchive] = useState<{
    stage: KanbanStageRecord;
    fallback: KanbanStageRecord;
  } | null>(null);

  const handleSaveStage = async (stage: KanbanStageRecord) => {
    const title = (editingTitles[stage.slug] ?? stage.title).trim();
    if (!title) return;
    setBusy(true);
    setFeedback(null);
    const { error } = await updateKanbanStage(stage.slug, { title });
    setBusy(false);
    if (error) {
      setFeedback(`Erro ao renomear etapa: ${error}`);
      return;
    }
    await onRefreshStages();
  };

  const handleChangeColor = async (slug: string, color_token: KanbanStageColor) => {
    setBusy(true);
    setFeedback(null);
    const { error } = await updateKanbanStage(slug, { color_token });
    setBusy(false);
    if (error) {
      setFeedback(`Erro ao atualizar cor: ${error}`);
      return;
    }
    await onRefreshStages();
  };

  const handleToggleLoss = async (stage: KanbanStageRecord) => {
    setBusy(true);
    setFeedback(null);
    const { error } = await updateKanbanStage(stage.slug, {
      is_loss_stage: !stage.is_loss_stage,
    });
    setBusy(false);
    if (error) {
      setFeedback(`Erro ao atualizar etapa de perda: ${error}`);
      return;
    }
    await onRefreshStages();
  };

  const handleMove = async (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= stages.length) return;
    const reordered = [...stages];
    const [moved] = reordered.splice(index, 1);
    reordered.splice(target, 0, moved);
    setBusy(true);
    setFeedback(null);
    const { error } = await reorderKanbanStages(reordered.map((s) => s.slug));
    setBusy(false);
    if (error) {
      setFeedback(`Erro ao reordenar etapas: ${error}`);
      return;
    }
    await onRefreshStages();
  };

  const handleArchive = (stage: KanbanStageRecord) => {
    if (stages.length <= 1) {
      setFeedback('O quadro precisa ter pelo menos uma coluna ativa.');
      return;
    }
    const fallback = stages.find((s) => s.slug !== stage.slug);
    if (!fallback) return;
    setStageToArchive({ stage, fallback });
  };

  const confirmArchiveStage = async () => {
    if (!stageToArchive) return;
    const { stage, fallback } = stageToArchive;
    setBusy(true);
    setFeedback(null);
    const { error } = await archiveKanbanStage(stage.slug, fallback.slug);
    setBusy(false);
    setStageToArchive(null);
    if (error) {
      setFeedback(`Erro ao arquivar etapa: ${error}`);
      return;
    }
    await onRefreshStages();
  };

  const handleCreate = async (e: FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim()) return;
    const maxOrder = stages.reduce((max, s) => Math.max(max, s.sort_order), 0);
    setBusy(true);
    setFeedback(null);
    const { error } = await createKanbanStage({
      title: newTitle.trim(),
      color_token: newColor,
      is_loss_stage: newIsLoss,
      sort_order: maxOrder + 10,
    });
    setBusy(false);
    if (error) {
      setFeedback(`Erro ao criar coluna: ${error}`);
      return;
    }
    setNewTitle('');
    setNewIsLoss(false);
    await onRefreshStages();
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/75 p-4 backdrop-blur-sm"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-3xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div>
            <h3 className="text-base font-bold text-walco-navy-900">
              Gerenciar Colunas do Quadro (Admin)
            </h3>
            <p className="text-xs text-walco-graphite-600">
              Crie, renomeie, troque cores ou reordene as etapas do fluxo comercial e de obras.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-walco-navy-900"
            aria-label="Fechar gerenciador de colunas"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {feedback && (
          <div className="mt-3 rounded-xl border border-rose-300 bg-rose-50 px-3 py-2 text-xs text-rose-900">
            {feedback}
          </div>
        )}

        <div className="mt-4 space-y-2.5">
          {stages.map((stage, idx) => {
            const dotClass =
              KANBAN_STAGE_COLOR_STYLES[stage.color_token]?.dot ?? 'bg-slate-500';
            const titleVal = editingTitles[stage.slug] ?? stage.title;
            return (
              <div
                key={stage.slug}
                className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-walco-surface p-2.5"
              >
                <div className="flex min-w-[220px] flex-1 items-center gap-2">
                  <span className={`h-3 w-3 shrink-0 rounded-full ${dotClass}`} />
                  <input
                    type="text"
                    value={titleVal}
                    onChange={(e) =>
                      setEditingTitles((prev) => ({ ...prev, [stage.slug]: e.target.value }))
                    }
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-walco-navy-900"
                  />
                  {titleVal.trim() !== stage.title && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleSaveStage(stage)}
                      className="rounded-lg bg-walco-navy-900 p-1.5 text-walco-green-400 hover:bg-walco-navy-800"
                      title="Salvar novo nome"
                    >
                      <Save className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <select
                    disabled={busy}
                    value={stage.color_token}
                    onChange={(e) =>
                      void handleChangeColor(stage.slug, e.target.value as KanbanStageColor)
                    }
                    className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-[11px] text-walco-graphite-900"
                  >
                    {COLOR_OPTIONS.map(([key, meta]) => (
                      <option key={key} value={key}>
                        {meta.label}
                      </option>
                    ))}
                  </select>

                  <label className="inline-flex cursor-pointer items-center gap-1 text-[11px] font-medium text-walco-graphite-600">
                    <input
                      type="checkbox"
                      disabled={busy}
                      checked={stage.is_loss_stage}
                      onChange={() => void handleToggleLoss(stage)}
                      className="h-3.5 w-3.5 accent-rose-600"
                    />
                    <span>Perda</span>
                  </label>

                  <button
                    type="button"
                    disabled={busy || idx === 0}
                    onClick={() => void handleMove(idx, -1)}
                    className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-walco-navy-900 disabled:opacity-40"
                    title="Mover antes"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy || idx === stages.length - 1}
                    onClick={() => void handleMove(idx, 1)}
                    className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-walco-navy-900 disabled:opacity-40"
                    title="Mover depois"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void handleArchive(stage)}
                    className="rounded border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50 disabled:opacity-40"
                    title="Arquivar coluna"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        <form
          onSubmit={(e) => void handleCreate(e)}
          className="mt-5 rounded-xl border border-slate-200 bg-white p-4"
        >
          <div className="text-xs font-bold text-walco-navy-900 uppercase">
            Adicionar Nova Coluna
          </div>
          <div className="mt-3 flex flex-wrap items-center gap-2.5">
            <input
              type="text"
              required
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="Nome da etapa (ex.: Em Vistoria)"
              className="min-w-[200px] flex-1 rounded-lg border border-slate-300 px-3 py-1.5 text-xs text-walco-graphite-900"
            />
            <select
              value={newColor}
              onChange={(e) => setNewColor(e.target.value as KanbanStageColor)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-walco-graphite-900"
            >
              {COLOR_OPTIONS.map(([key, meta]) => (
                <option key={key} value={key}>
                  {meta.label}
                </option>
              ))}
            </select>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-walco-graphite-600">
              <input
                type="checkbox"
                checked={newIsLoss}
                onChange={(e) => setNewIsLoss(e.target.checked)}
                className="h-3.5 w-3.5 accent-rose-600"
              />
              <span>Pedir motivo da perda</span>
            </label>
            <button
              type="submit"
              disabled={busy || !newTitle.trim()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-walco-navy-900 px-3.5 py-1.5 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-50"
            >
              {busy ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Plus className="h-3.5 w-3.5 text-walco-green-400" />
              )}
              <span>Criar Coluna</span>
            </button>
          </div>
        </form>

        <ConfirmDialogModal
          open={Boolean(stageToArchive)}
          title="Arquivar coluna do quadro?"
          description={
            stageToArchive
              ? `Eventuais cartões na coluna "${stageToArchive.stage.title}" serão movidos automaticamente para "${stageToArchive.fallback.title}".`
              : ''
          }
          highlightText={stageToArchive ? `Coluna: ${stageToArchive.stage.title}` : undefined}
          confirmLabel="Arquivar Coluna"
          variant="warning"
          loading={busy}
          onConfirm={() => void confirmArchiveStage()}
          onCancel={() => {
            if (!busy) setStageToArchive(null);
          }}
        />
      </div>
    </div>
  );
}
