import { supabase } from '../../lib/supabase';
import {
  addDaysIso,
  computeProposalTotals,
  createProposalFromTemplate,
  getCoverThemesForCategory,
  getDefaultCoverThemeForCategory,
  todayIso,
} from './proposalTemplates';
import type {
  ProposalCategory,
  ProposalDraft,
  ProposalStatus,
  ProposalTemplateKey,
  SavedCommercialProposal,
} from './proposalTypes';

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
    title: record.title || raw.title || base.title,
    category,
    status: record.status || raw.status || base.status,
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
  };
}

export { mergeDraftPayload };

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
    .order('updated_at', { ascending: false })
    .limit(60);

  if (error) {
    return { data: [], error: error.message };
  }

  return { data: (data ?? []) as SavedCommercialProposal[], error: null };
}

export async function saveCommercialProposal(
  userId: string,
  draft: ProposalDraft
): Promise<{ item: SavedCommercialProposal | null; error: string | null }> {
  if (!supabase) {
    return { item: null, error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const totals = computeProposalTotals(draft);
  const cleanPayload: ProposalDraft = {
    ...draft,
    id: undefined,
  };

  const row = {
    user_id: userId,
    proposal_number: draft.proposalNumber.trim() || 'WLC-SEM-NUMERO',
    title: draft.title.trim() || 'Proposta Comercial Walco',
    category: draft.category,
    status: draft.status,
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
    return { item: data, error: null };
  }

  const { data, error } = await supabase
    .from('commercial_proposals')
    .insert(row)
    .select('*')
    .single<SavedCommercialProposal>();

  if (error) {
    return { item: null, error: error.message };
  }

  return { item: data, error: null };
}

export async function duplicateCommercialProposal(
  userId: string,
  record: SavedCommercialProposal
): Promise<{ item: SavedCommercialProposal | null; error: string | null }> {
  const baseDraft = mergeDraftPayload(record);
  const issueDate = todayIso();
  const duplicatedDraft: ProposalDraft = {
    ...baseDraft,
    id: undefined,
    proposalNumber: `${record.proposal_number}-REV`,
    status: 'rascunho',
    issueDate,
    validUntil: addDaysIso(issueDate, 15),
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
    .update({ status })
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
