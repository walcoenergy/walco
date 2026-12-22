import { supabase } from '../../lib/supabase';
import { loadProposalCostSheet, upsertProposalCostSheet } from './costEngineering/costSheetService';
import {
  addDaysIso,
  computeProposalTotals,
  createProposalFromTemplate,
  DEFAULT_KANBAN_STAGES,
  DEFAULT_PROPOSAL_VALIDITY_DAYS,
  getCoverThemesForCategory,
  getDefaultCoverThemeForCategory,
  normalizeProposalStageSlug,
  PROPOSAL_CATEGORY_LABELS,
  todayIso,
} from './proposalTemplates';
import type {
  IssuerCompanySnapshot,
  KanbanStageColor,
  KanbanStageRecord,
  ProposalActivityNote,
  ProposalAssigneeOption,
  ProposalCategory,
  ProposalChecklistItem,
  ProposalDraft,
  ProposalStatus,
  ProposalTemplateKey,
  SavedCommercialProposal,
} from './proposalTypes';

function normalizeRecord(rawRec: SavedCommercialProposal): SavedCommercialProposal {
  return {
    ...rawRec,
    status: normalizeProposalStageSlug(rawRec.status),
    issuer_company_id: rawRec.issuer_company_id ?? null,
    assigned_to: rawRec.assigned_to ?? null,
    client_user_id: rawRec.client_user_id ?? null,
    stage_order: Number(rawRec.stage_order) || 0,
    loss_reason: rawRec.loss_reason ?? null,
    checklist: Array.isArray(rawRec.checklist) ? rawRec.checklist : [],
    activity_notes: Array.isArray(rawRec.activity_notes) ? rawRec.activity_notes : [],
  };
}

function mergeDraftPayload(record: SavedCommercialProposal): ProposalDraft {
  const category = (record.category || 'adequacao_rsd') as ProposalCategory;
  const templateFallback: ProposalTemplateKey = category;
  const base = createProposalFromTemplate(templateFallback, '');
  const raw = (record.payload ?? {}) as Partial<ProposalDraft>;
  const validThemesForCategory = getCoverThemesForCategory(category).map((o) => o.key);
  const rawTheme = raw.options?.coverTheme;
  const safeCoverTheme =
    rawTheme && validThemesForCategory.includes(rawTheme)
      ? rawTheme
      : getDefaultCoverThemeForCategory(category);

  return {
    ...base,
    ...raw,
    id: record.id,
    proposalNumber: record.proposal_number || raw.proposalNumber || base.proposalNumber,
    issuerCompanyId: record.issuer_company_id ?? raw.issuerCompanyId ?? null,
    issuerSnapshot: raw.issuerSnapshot ?? null,
    title: record.title || raw.title || base.title,
    category,
    status: normalizeProposalStageSlug(record.status || raw.status || base.status),
    assignedTo: record.assigned_to ?? raw.assignedTo ?? null,
    clientUserId: record.client_user_id ?? raw.clientUserId ?? null,
    lossReason: record.loss_reason ?? raw.lossReason ?? null,
    issueDate: record.issue_date || raw.issueDate || base.issueDate,
    validUntil: record.valid_until || raw.validUntil || base.validUntil,
    pricingMode: record.pricing_mode || raw.pricingMode || base.pricingMode,
    client: {
      ...base.client,
      ...(raw.client ?? {}),
      name: record.client_name || raw.client?.name || '',
      contactName: record.client_contact ?? raw.client?.contactName ?? '',
      document: record.client_document ?? raw.client?.document ?? '',
      phone: record.client_phone ?? raw.client?.phone ?? '',
      email: record.client_email ?? raw.client?.email ?? '',
      address: record.client_address ?? raw.client?.address ?? '',
    },
    execution: {
      ...base.execution,
      ...(raw.execution ?? {}),
    },
    payment: {
      ...base.payment,
      ...(raw.payment ?? {}),
    },
    responsibilities: {
      ...base.responsibilities,
      ...(raw.responsibilities ?? {}),
    },
    issuer: {
      ...base.issuer,
      ...(raw.issuer ?? {}),
    },
    options: {
      ...base.options,
      ...(raw.options ?? {}),
      coverTheme: safeCoverTheme,
    },
    scopeItems: Array.isArray(raw.scopeItems) ? raw.scopeItems : base.scopeItems,
    investmentItems: Array.isArray(raw.investmentItems)
      ? raw.investmentItems
      : base.investmentItems,
    solarAttachment: raw.solarAttachment ?? null,
    costSheet: null, // Isolado de payload — carregado via loadProposalCostSheet
  };
}

export { mergeDraftPayload };

// ---------------------------------------------------------------------------
// ETAPAS DO KANBAN ESTILO TRELLO (Dinâmicas por Admin)
// ---------------------------------------------------------------------------
export async function listKanbanStages(): Promise<{
  data: KanbanStageRecord[];
  error: string | null;
}> {
  if (!supabase) {
    return { data: DEFAULT_KANBAN_STAGES, error: null };
  }

  const { data, error } = await supabase
    .from('proposal_kanban_stages')
    .select('slug, title, color_token, sort_order, is_loss_stage, is_active')
    .eq('is_active', true)
    .order('sort_order', { ascending: true });

  if (error || !data || data.length === 0) {
    return {
      data: DEFAULT_KANBAN_STAGES,
      error: error ? error.message : null,
    };
  }

  return { data: data as KanbanStageRecord[], error: null };
}

function makeStageSlug(title: string): string {
  const base = title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 32);
  const rand = Math.random().toString(36).slice(2, 6);
  return `${base || 'etapa'}_${rand}`;
}

export async function createKanbanStage(input: {
  title: string;
  color_token: KanbanStageColor;
  is_loss_stage: boolean;
  sort_order: number;
}): Promise<{ item: KanbanStageRecord | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada.' };
  }

  const slug = makeStageSlug(input.title);
  const { data, error } = await supabase
    .from('proposal_kanban_stages')
    .insert({
      slug,
      title: input.title.trim(),
      color_token: input.color_token,
      is_loss_stage: input.is_loss_stage,
      sort_order: input.sort_order,
      is_active: true,
    })
    .select('slug, title, color_token, sort_order, is_loss_stage, is_active')
    .single<KanbanStageRecord>();

  return { item: data ?? null, error: error?.message ?? null };
}

export async function updateKanbanStage(
  slug: string,
  patch: Partial<Pick<KanbanStageRecord, 'title' | 'color_token' | 'is_loss_stage' | 'sort_order' | 'is_active'>>
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada.' };
  }

  const { error } = await supabase
    .from('proposal_kanban_stages')
    .update(patch)
    .eq('slug', slug);

  return { error: error?.message ?? null };
}

export async function reorderKanbanStages(orderedSlugs: string[]): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada.' };
  }

  const updates = orderedSlugs.map((slug, idx) =>
    supabase!
      .from('proposal_kanban_stages')
      .update({ sort_order: (idx + 1) * 10 })
      .eq('slug', slug)
  );
  const results = await Promise.all(updates);
  const failed = results.find((r) => r.error);
  return { error: failed?.error?.message ?? null };
}

export async function archiveKanbanStage(
  slug: string,
  fallbackSlug: string
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada.' };
  }

  // Move eventuais cartões para a coluna de destino antes de desativar a etapa
  const { error: moveErr } = await supabase
    .from('commercial_proposals')
    .update({ status: fallbackSlug })
    .eq('status', slug);

  if (moveErr) {
    return { error: moveErr.message };
  }

  const { error } = await supabase
    .from('proposal_kanban_stages')
    .update({ is_active: false })
    .eq('slug', slug);

  return { error: error?.message ?? null };
}

// ---------------------------------------------------------------------------
// RESPONSÁVEIS INTERNOS (Usuários ativos do Portal)
// ---------------------------------------------------------------------------
export async function listProposalAssignees(): Promise<{
  data: ProposalAssigneeOption[];
  error: string | null;
}> {
  if (!supabase) {
    return { data: [], error: null };
  }

  const { data, error } = await supabase.rpc('list_proposal_assignees');
  if (error) {
    return { data: [], error: error.message };
  }

  return { data: (data ?? []) as ProposalAssigneeOption[], error: null };
}

export async function listPortalClients(): Promise<{
  data: Array<{ id: string; full_name: string; email: string }>;
  error: string | null;
}> {
  if (!supabase) {
    return { data: [], error: null };
  }

  const { data, error } = await supabase.rpc('list_portal_clients');
  if (error) {
    return { data: [], error: error.message };
  }

  return {
    data: (data ?? []) as Array<{ id: string; full_name: string; email: string }>,
    error: null,
  };
}

export async function allocateProposalNumber(
  issuerCompanyId?: string | null
): Promise<{ proposalNumber: string | null; error: string | null }> {
  if (!supabase) {
    return { proposalNumber: null, error: 'Conexão Supabase não configurada.' };
  }

  const { data, error } = await supabase.rpc('allocate_proposal_number', {
    p_issuer_company_id: issuerCompanyId ?? null,
  });

  if (error || typeof data !== 'string' || !data.trim()) {
    return {
      proposalNumber: null,
      error: error?.message ?? 'Não foi possível gerar número sequencial.',
    };
  }

  return { proposalNumber: data.trim(), error: null };
}

// ---------------------------------------------------------------------------
// PROPOSTAS E CARTÕES DO KANBAN
// ---------------------------------------------------------------------------
export async function listCommercialProposals(): Promise<{
  data: SavedCommercialProposal[];
  error: string | null;
}> {
  if (!supabase) {
    return { data: [], error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const { data, error } = await supabase
    .from('commercial_proposals')
    .select('*')
    .order('stage_order', { ascending: true })
    .order('updated_at', { ascending: false })
    .limit(200);

  if (error) {
    return { data: [], error: error.message };
  }

  return {
    data: ((data ?? []) as SavedCommercialProposal[]).map(normalizeRecord),
    error: null,
  };
}

export async function createQuickProposalCard(input: {
  userId: string;
  stageSlug: ProposalStatus;
  clientName: string;
  clientPhone: string;
  category: ProposalCategory;
  assignedTo: string | null;
  initialNote: string;
  authorName: string;
  seqHint: number;
  issuer?: IssuerCompanySnapshot | null;
}): Promise<{ item: SavedCommercialProposal | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const base = createProposalFromTemplate(
    input.category,
    input.authorName,
    input.seqHint,
    input.issuer
  );
  const { proposalNumber: allocatedNumber } = await allocateProposalNumber(input.issuer?.id ?? null);
  const finalProposalNumber = allocatedNumber || base.proposalNumber;
  const draftTitle = `${PROPOSAL_CATEGORY_LABELS[input.category]} — ${input.clientName.trim()}`;
  const { costSheet: _ignoredCostSheet, ...baseWithoutCostSheet } = base;
  void _ignoredCostSheet;
  const cleanPayload: ProposalDraft = {
    ...baseWithoutCostSheet,
    id: undefined,
    proposalNumber: finalProposalNumber,
    status: input.stageSlug,
    assignedTo: input.assignedTo,
    issuerCompanyId: input.issuer?.id ?? null,
    issuerSnapshot: input.issuer ?? null,
    title: draftTitle,
    client: {
      ...base.client,
      name: input.clientName.trim(),
      phone: input.clientPhone.trim(),
    },
  };

  const notes: ProposalActivityNote[] = [];
  if (input.initialNote.trim()) {
    notes.push({
      id: `note-${Date.now().toString(36)}`,
      authorId: input.userId,
      authorName: input.authorName || `Equipe ${input.issuer?.brandName || 'Walco'}`,
      text: input.initialNote.trim(),
      createdAt: new Date().toISOString(),
      kind: 'note',
    });
  }

  const { data, error } = await supabase
    .from('commercial_proposals')
    .insert({
      user_id: input.userId,
      issuer_company_id: input.issuer?.id ?? null,
      assigned_to: input.assignedTo || input.userId,
      proposal_number: finalProposalNumber,
      title: draftTitle,
      category: input.category,
      status: input.stageSlug,
      client_name: input.clientName.trim(),
      client_phone: input.clientPhone.trim() || null,
      issue_date: base.issueDate,
      valid_until: base.validUntil,
      pricing_mode: base.pricingMode,
      subtotal_brl: 0,
      discount_brl: 0,
      total_brl: 0,
      checklist: [],
      activity_notes: notes,
      payload: cleanPayload,
    })
    .select('*')
    .single<SavedCommercialProposal>();

  if (error) {
    return { item: null, error: error.message };
  }

  return { item: normalizeRecord(data), error: null };
}

export async function saveCommercialProposal(
  userId: string,
  draft: ProposalDraft
): Promise<{ item: SavedCommercialProposal | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const totals = computeProposalTotals(draft);
  const normalizedStatus = normalizeProposalStageSlug(draft.status);
  // NUNCA persistir costSheet dentro de commercial_proposals.payload (visível ao cliente via RLS)
  const { costSheet, ...draftWithoutCostSheet } = draft;
  const cleanPayload: ProposalDraft = {
    ...draftWithoutCostSheet,
    status: normalizedStatus,
    id: undefined,
  };

  const prefix = draft.issuerSnapshot?.proposalPrefix || 'WLC';
  const brandFallback = draft.issuerSnapshot?.brandName || 'Walco';

  const row = {
    user_id: userId,
    issuer_company_id: draft.issuerCompanyId ?? null,
    assigned_to: draft.assignedTo ?? userId,
    client_user_id: draft.clientUserId ?? null,
    loss_reason: draft.lossReason?.trim() || null,
    proposal_number: draft.proposalNumber.trim() || `${prefix}-SEM-NUMERO`,
    title: draft.title.trim() || `Proposta Comercial ${brandFallback}`,
    category: draft.category,
    status: normalizedStatus,
    client_name: draft.client.name.trim(),
    client_contact: draft.client.contactName.trim() || null,
    client_document: draft.client.document.trim() || null,
    client_phone: draft.client.phone.trim() || null,
    client_email: draft.client.email.trim() || null,
    client_address: draft.client.address.trim() || null,
    issue_date: draft.issueDate || todayIso(),
    valid_until: draft.validUntil || null,
    pricing_mode: draft.pricingMode,
    subtotal_brl: totals.subtotalBrl,
    discount_brl: totals.discountBrl,
    total_brl: totals.totalBrl,
    payload: cleanPayload,
  };

  if (draft.id) {
    const { data, error } = await supabase
      .from('commercial_proposals')
      .update({
        issuer_company_id: row.issuer_company_id,
        assigned_to: row.assigned_to,
        client_user_id: row.client_user_id,
        loss_reason: row.loss_reason,
        proposal_number: row.proposal_number,
        title: row.title,
        category: row.category,
        status: row.status,
        client_name: row.client_name,
        client_contact: row.client_contact,
        client_document: row.client_document,
        client_phone: row.client_phone,
        client_email: row.client_email,
        client_address: row.client_address,
        issue_date: row.issue_date,
        valid_until: row.valid_until,
        pricing_mode: row.pricing_mode,
        subtotal_brl: row.subtotal_brl,
        discount_brl: row.discount_brl,
        total_brl: row.total_brl,
        payload: row.payload,
      })
      .eq('id', draft.id)
      .select('*')
      .single<SavedCommercialProposal>();

    if (error) {
      return { item: null, error: error.message };
    }
    const saved = normalizeRecord(data);
    if (costSheet) {
      const { error: sheetErr } = await upsertProposalCostSheet(saved.id, costSheet, userId);
      if (sheetErr) {
        return { item: saved, error: `Proposta salva, mas falhou ao salvar planilha de custos: ${sheetErr}` };
      }
    }
    return { item: saved, error: null };
  }

  const { data, error } = await supabase
    .from('commercial_proposals')
    .insert(row)
    .select('*')
    .single<SavedCommercialProposal>();

  if (error) {
    return { item: null, error: error.message };
  }

  const saved = normalizeRecord(data);
  if (costSheet) {
    const { error: sheetErr } = await upsertProposalCostSheet(saved.id, costSheet, userId);
    if (sheetErr) {
      return { item: saved, error: `Proposta salva, mas falhou ao salvar planilha de custos: ${sheetErr}` };
    }
  }
  return { item: saved, error: null };
}

export async function updateProposalCardMeta(
  id: string,
  patch: {
    status?: ProposalStatus;
    assigned_to?: string | null;
    stage_order?: number;
    loss_reason?: string | null;
    checklist?: ProposalChecklistItem[];
    activity_notes?: ProposalActivityNote[];
  }
): Promise<{ item: SavedCommercialProposal | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const { data, error } = await supabase
    .from('commercial_proposals')
    .update(patch)
    .eq('id', id)
    .select('*')
    .single<SavedCommercialProposal>();

  if (error || !data) {
    return { item: null, error: error?.message ?? 'Falha ao atualizar cartão.' };
  }

  return { item: normalizeRecord(data), error: null };
}

export async function duplicateCommercialProposal(
  userId: string,
  record: SavedCommercialProposal
): Promise<{ item: SavedCommercialProposal | null; error: string | null }> {
  const baseDraft = mergeDraftPayload(record);
  const { sheet: sourceSheet, error: sheetErr } = await loadProposalCostSheet(record.id);
  if (sheetErr) {
    return {
      item: null,
      error: `Não foi possível carregar a planilha de custos para duplicar: ${sheetErr}`,
    };
  }
  const issueDate = todayIso();
  const { proposalNumber: nextNumber, error: allocErr } = await allocateProposalNumber(
    record.issuer_company_id ?? baseDraft.issuerCompanyId ?? null
  );
  if (allocErr || !nextNumber) {
    return {
      item: null,
      error: allocErr || 'Não foi possível alocar um novo número sequencial para a cópia.',
    };
  }
  const duplicatedDraft: ProposalDraft = {
    ...baseDraft,
    id: undefined,
    proposalNumber: nextNumber,
    status: 'em_orcamento',
    assignedTo: record.assigned_to ?? userId,
    lossReason: null,
    issueDate,
    validUntil: addDaysIso(issueDate, DEFAULT_PROPOSAL_VALIDITY_DAYS),
    costSheet: sourceSheet,
  };

  return saveCommercialProposal(userId, duplicatedDraft);
}

export async function updateProposalStatus(
  id: string,
  status: ProposalStatus
): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const { error } = await supabase
    .from('commercial_proposals')
    .update({ status: normalizeProposalStageSlug(status) })
    .eq('id', id);

  return { error: error?.message ?? null };
}

export async function deleteCommercialProposal(id: string): Promise<{ error: string | null }> {
  if (!supabase) {
    return { error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const { error } = await supabase.from('commercial_proposals').delete().eq('id', id);
  return { error: error?.message ?? null };
}
