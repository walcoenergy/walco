import { supabase } from '../../../lib/supabase';
import type { ProposalDocumentRecord, ProposalDocumentType } from './costTypes';

const BUCKET = 'proposal-documents';
const MAX_DOC_BYTES = 15 * 1024 * 1024; // 15 MB

const ALLOWED_DOC_MIMES = new Set([
  'application/pdf',
  'image/png',
  'image/jpeg',
  'image/webp',
  'text/csv',
  'application/vnd.ms-excel',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
]);

export const PROPOSAL_DOC_TYPE_LABELS: Record<ProposalDocumentType, string> = {
  orcamento_fornecedor: 'Orçamento de Fornecedor',
  datasheet: 'Datasheet de Equipamento',
  fatura: 'Fatura de Energia',
  levantamento: 'Levantamento de Campo / Fotos',
  outro: 'Outro Documento',
};

function inferDocMimeType(file: File): string {
  if (file.type && ALLOWED_DOC_MIMES.has(file.type.toLowerCase())) {
    return file.type.toLowerCase();
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.csv')) return 'text/csv';
  if (lower.endsWith('.xls')) return 'application/vnd.ms-excel';
  if (lower.endsWith('.xlsx')) {
    return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
  }
  return '';
}

function sanitizeFileName(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9._-]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 80) || 'documento'
  );
}

export async function listProposalDocuments(
  proposalId: string
): Promise<{ data: ProposalDocumentRecord[]; error: string | null }> {
  if (!supabase || !proposalId) {
    return { data: [], error: null };
  }

  const { data, error } = await supabase
    .from('proposal_documents')
    .select('*')
    .eq('proposal_id', proposalId)
    .order('created_at', { ascending: false });

  if (error) {
    return { data: [], error: error.message };
  }

  return { data: (data ?? []) as ProposalDocumentRecord[], error: null };
}

export async function uploadProposalDocument(
  proposalId: string,
  file: File,
  docType: ProposalDocumentType,
  userId: string
): Promise<{ item: ProposalDocumentRecord | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada.' };
  }

  const mimeType = inferDocMimeType(file);
  if (!mimeType) {
    return {
      item: null,
      error: 'Formato não suportado. Envie PDF, PNG, JPG, WEBP, CSV, XLS ou XLSX.',
    };
  }

  if (file.size <= 0 || file.size > MAX_DOC_BYTES) {
    return { item: null, error: 'O arquivo deve ter tamanho até 15 MB.' };
  }

  const storagePath = `${proposalId}/${Date.now()}-${sanitizeFileName(file.name)}`;

  const { error: uploadErr } = await supabase.storage
    .from(BUCKET)
    .upload(storagePath, file, { contentType: mimeType, upsert: false });

  if (uploadErr) {
    return { item: null, error: uploadErr.message };
  }

  const { data, error: insertErr } = await supabase
    .from('proposal_documents')
    .insert({
      proposal_id: proposalId,
      uploaded_by: userId,
      doc_type: docType,
      file_name: file.name,
      storage_path: storagePath,
      mime_type: mimeType,
      size_bytes: file.size,
    })
    .select('*')
    .single<ProposalDocumentRecord>();

  if (insertErr || !data) {
    await supabase.storage.from(BUCKET).remove([storagePath]);
    return { item: null, error: insertErr?.message ?? 'Falha ao registrar documento.' };
  }

  return { item: data, error: null };
}

export async function getDocumentSignedUrl(
  storagePath: string
): Promise<{ url: string | null; error: string | null }> {
  if (!supabase) {
    return { url: null, error: 'Conexão Supabase não configurada.' };
  }

  const { data, error } = await supabase.storage.from(BUCKET).createSignedUrl(storagePath, 120);
  if (error || !data?.signedUrl) {
    return { url: null, error: error?.message ?? 'Não foi possível gerar link de download.' };
  }

  return { url: data.signedUrl, error: null };
}

export async function deleteProposalDocument(
  doc: ProposalDocumentRecord
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada.' };
  }

  const { error: storageErr } = await supabase.storage.from(BUCKET).remove([doc.storage_path]);
  if (storageErr) {
    return { error: storageErr.message };
  }

  const { error: dbErr } = await supabase
    .from('proposal_documents')
    .delete()
    .eq('id', doc.id);

  return { error: dbErr?.message ?? null };
}
