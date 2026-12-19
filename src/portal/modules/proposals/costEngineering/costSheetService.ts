import { supabase } from '../../../lib/supabase';
import type { ProposalCostSheet } from './costTypes';

export async function loadProposalCostSheet(
  proposalId: string
): Promise<{ sheet: ProposalCostSheet | null; error: string | null }> {
  if (!supabase || !proposalId) {
    return { sheet: null, error: null };
  }

  const { data, error } = await supabase
    .from('proposal_cost_sheets')
    .select('data')
    .eq('proposal_id', proposalId)
    .maybeSingle();

  if (error) {
    return { sheet: null, error: error.message };
  }

  const raw = data?.data as ProposalCostSheet | undefined;
  if (!raw || typeof raw !== 'object' || raw.version !== 1) {
    return { sheet: null, error: null };
  }

  return { sheet: raw, error: null };
}

export async function upsertProposalCostSheet(
  proposalId: string,
  sheet: ProposalCostSheet,
  userId: string
): Promise<{ error: string | null }> {
  if (!supabase || !proposalId) {
    return { error: 'Conexão Supabase não configurada ou proposta não salva.' };
  }

  const clean: ProposalCostSheet = {
    ...sheet,
    version: 1,
    updatedAt: new Date().toISOString(),
  };

  const { error } = await supabase
    .from('proposal_cost_sheets')
    .upsert(
      {
        proposal_id: proposalId,
        data: clean,
        updated_by: userId,
      },
      { onConflict: 'proposal_id' }
    );

  return { error: error?.message ?? null };
}
