import { useCallback, useEffect, useRef, useState, type ChangeEvent } from 'react';
import {
  ExternalLink,
  FileText,
  Loader2,
  Paperclip,
  Trash2,
  Upload,
} from 'lucide-react';
import { ConfirmDialogModal } from '../../../components/ConfirmDialogModal';
import type { ProposalDocumentRecord, ProposalDocumentType } from './costTypes';
import {
  deleteProposalDocument,
  getDocumentSignedUrl,
  listProposalDocuments,
  PROPOSAL_DOC_TYPE_LABELS,
  uploadProposalDocument,
} from './proposalDocumentsService';

function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '—';
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1).replace('.', ',')} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2).replace('.', ',')} MB`;
}

function formatDateBr(iso: string): string {
  const dt = new Date(iso);
  if (Number.isNaN(dt.getTime())) return iso;
  return new Intl.DateTimeFormat('pt-BR', {
    dateStyle: 'short',
    timeStyle: 'short',
  }).format(dt);
}

interface ProposalDocumentsPanelProps {
  proposalId: string | undefined;
  userId: string;
  canEdit: boolean;
  onToast: (t: { type: 'ok' | 'err'; text: string }) => void;
  refreshSignal?: number;
}

export function ProposalDocumentsPanel({
  proposalId,
  userId,
  canEdit,
  onToast,
  refreshSignal = 0,
}: ProposalDocumentsPanelProps) {
  const [docs, setDocs] = useState<ProposalDocumentRecord[]>([]);
  const [loading, setLoading] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [docType, setDocType] = useState<ProposalDocumentType>('orcamento_fornecedor');
  const [docToDelete, setDocToDelete] = useState<ProposalDocumentRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [openingId, setOpeningId] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement | null>(null);

  const loadDocs = useCallback(async () => {
    if (!proposalId) {
      setDocs([]);
      return;
    }
    setLoading(true);
    const { data, error } = await listProposalDocuments(proposalId);
    setLoading(false);
    if (error) {
      onToast({ type: 'err', text: `Erro ao carregar documentos: ${error}` });
      return;
    }
    setDocs(data);
  }, [proposalId, onToast]);

  useEffect(() => {
    void loadDocs();
  }, [loadDocs, refreshSignal]);

  const handleUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !proposalId || !canEdit) return;
    setUploading(true);
    const { item, error } = await uploadProposalDocument(proposalId, file, docType, userId);
    setUploading(false);
    if (error || !item) {
      onToast({ type: 'err', text: error || 'Falha ao enviar documento.' });
      return;
    }
    setDocs((prev) => [item, ...prev]);
    onToast({ type: 'ok', text: `Documento "${item.file_name}" anexado.` });
  };

  const handleOpen = async (doc: ProposalDocumentRecord) => {
    setOpeningId(doc.id);
    const { url, error } = await getDocumentSignedUrl(doc.storage_path);
    setOpeningId(null);
    if (error || !url) {
      onToast({ type: 'err', text: error || 'Não foi possível abrir o documento.' });
      return;
    }
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  const handleConfirmDelete = async () => {
    if (!docToDelete) return;
    setDeleting(true);
    const { error } = await deleteProposalDocument(docToDelete);
    setDeleting(false);
    if (error) {
      onToast({ type: 'err', text: `Erro ao excluir documento: ${error}` });
      return;
    }
    const removed = docToDelete;
    setDocToDelete(null);
    setDocs((prev) => prev.filter((d) => d.id !== removed.id));
    onToast({ type: 'ok', text: `Documento "${removed.file_name}" removido.` });
  };

  if (!proposalId) {
    return (
      <div className="rounded-xl border border-dashed border-slate-300 bg-walco-surface p-5 text-center text-xs text-walco-graphite-600">
        <Paperclip className="mx-auto mb-1.5 h-5 w-5 text-slate-400" />
        Salve a proposta primeiro para anexar orçamentos de fornecedores, datasheets e faturas.
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {canEdit && (
        <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value as ProposalDocumentType)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900"
          >
            {Object.entries(PROPOSAL_DOC_TYPE_LABELS).map(([k, label]) => (
              <option key={k} value={k}>
                {label}
              </option>
            ))}
          </select>

          <input
            ref={fileRef}
            type="file"
            accept=".pdf,.png,.jpg,.jpeg,.webp,.csv,.xls,.xlsx"
            onChange={(e) => void handleUpload(e)}
            className="hidden"
          />

          <button
            type="button"
            disabled={uploading}
            onClick={() => fileRef.current?.click()}
            className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
          >
            {uploading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
            ) : (
              <Upload className="h-3.5 w-3.5 text-walco-green-400" />
            )}
            <span>{uploading ? 'Enviando...' : 'Anexar Documento'}</span>
          </button>
          <span className="text-[11px] text-walco-graphite-600">
            PDF, imagem, CSV ou Excel (máx. 15 MB) — privado (interno).
          </span>
        </div>
      )}

      {loading ? (
        <div className="flex items-center gap-2 py-4 text-xs text-walco-graphite-600">
          <Loader2 className="h-4 w-4 animate-spin text-walco-navy-900" />
          <span>Carregando documentos...</span>
        </div>
      ) : docs.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-200 bg-slate-50 px-4 py-5 text-center text-xs text-slate-500">
          Nenhum documento anexado a esta proposta.
        </div>
      ) : (
        <div className="divide-y divide-slate-100 rounded-xl border border-slate-200 bg-white">
          {docs.map((doc) => (
            <div
              key={doc.id}
              className="flex flex-wrap items-center justify-between gap-2 px-3.5 py-2.5 text-xs"
            >
              <div className="flex min-w-0 items-center gap-2.5">
                <FileText className="h-4 w-4 shrink-0 text-walco-navy-700" />
                <div className="min-w-0">
                  <div className="truncate font-semibold text-walco-navy-900">{doc.file_name}</div>
                  <div className="text-[10px] text-slate-500">
                    {PROPOSAL_DOC_TYPE_LABELS[doc.doc_type]} • {formatDateBr(doc.created_at)} •{' '}
                    {formatBytes(doc.size_bytes)}
                  </div>
                </div>
              </div>

              <div className="flex shrink-0 items-center gap-1.5">
                <button
                  type="button"
                  disabled={openingId === doc.id}
                  onClick={() => void handleOpen(doc)}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900 hover:bg-walco-surface disabled:opacity-60"
                >
                  {openingId === doc.id ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <ExternalLink className="h-3 w-3 text-walco-green-600" />
                  )}
                  <span>Abrir</span>
                </button>
                {canEdit && (
                  <button
                    type="button"
                    onClick={() => setDocToDelete(doc)}
                    className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                    aria-label="Excluir documento"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      )}

      <ConfirmDialogModal
        open={Boolean(docToDelete)}
        title="Excluir documento anexo?"
        description="O arquivo será removido permanentemente do armazenamento privado da proposta."
        highlightText={docToDelete?.file_name}
        confirmLabel="Excluir Arquivo"
        variant="danger"
        loading={deleting}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => {
          if (!deleting) setDocToDelete(null);
        }}
      />
    </div>
  );
}
