import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL ?? '').trim();
const supabaseAnonKey = (import.meta.env.VITE_SUPABASE_ANON_KEY ?? '').trim();

export const isSupabaseConfigured = Boolean(supabaseUrl && supabaseAnonKey);

export const supabase: SupabaseClient | null = isSupabaseConfigured
  ? createClient(supabaseUrl, supabaseAnonKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

export interface AdminUsersActionResponse {
  ok?: boolean;
  userId?: string;
  error?: string;
}

export interface AdminUsersInvokeResult {
  data: AdminUsersActionResponse | null;
  errorMessage: string | null;
  functionUnavailable: boolean;
}

/**
 * Chama a Supabase Edge Function `admin-users` usando o JWT do administrador autenticado.
 * Caso a Edge Function ainda não esteja publicada no projeto Supabase, retorna `functionUnavailable: true`.
 */
export async function invokeAdminUsersFunction(
  payload: Record<string, unknown>
): Promise<AdminUsersInvokeResult> {
  if (!supabase) {
    return {
      data: null,
      errorMessage: 'Supabase não configurado neste ambiente.',
      functionUnavailable: true,
    };
  }

  try {
    const { data, error } = await supabase.functions.invoke<AdminUsersActionResponse>(
      'admin-users',
      { body: payload }
    );

    if (error) {
      const msg = error.message || 'Falha ao chamar função administrativa.';
      const looksMissing =
        /FunctionsFetchError|Failed to send a request|404|not found/i.test(msg);
      return {
        data: null,
        errorMessage: msg,
        functionUnavailable: looksMissing,
      };
    }

    if (data?.error) {
      return {
        data,
        errorMessage: data.error,
        functionUnavailable: false,
      };
    }

    return {
      data: data ?? { ok: true },
      errorMessage: null,
      functionUnavailable: false,
    };
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro inesperado na Edge Function.';
    return {
      data: null,
      errorMessage: msg,
      functionUnavailable: true,
    };
  }
}
