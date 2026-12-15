import { supabase } from '../../lib/supabase';
import type { ConnectionPhase } from './proposalAutoSizing';

export interface ParsedEnergyBill {
  clientName: string;
  clientDocument: string;
  clientAddress: string;
  city: string;
  state: string;
  utilityCompany: string;
  consumerUnitCode: string;
  connectionType: ConnectionPhase;
  referenceMonth: string;
  currentMonthKwh: number;
  monthlyHistoryKwh: number[];
  averageMonthlyKwh: number;
  totalBillBrl: number;
  effectiveTariffBrl: number;
  confidenceNotes: string;
}

const ACCEPTED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_FILE_BYTES = 8 * 1024 * 1024; // 8 MB

function inferMimeType(file: File): string {
  if (file.type && ACCEPTED_MIME_TYPES.has(file.type.toLowerCase())) {
    return file.type.toLowerCase();
  }
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf')) return 'application/pdf';
  if (lower.endsWith('.png')) return 'image/png';
  if (lower.endsWith('.webp')) return 'image/webp';
  if (lower.endsWith('.jpg') || lower.endsWith('.jpeg')) return 'image/jpeg';
  return '';
}

function readFileAsBase64(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(new Error('Não foi possível ler o arquivo selecionado.'));
    reader.readAsDataURL(file);
  });
}

export async function parseEnergyBillFile(file: File): Promise<{
  data: ParsedEnergyBill | null;
  error: string | null;
}> {
  if (!supabase) {
    return { data: null, error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const mimeType = inferMimeType(file);
  if (!mimeType) {
    return {
      data: null,
      error: 'Formato não suportado. Envie a fatura em PDF, JPG, PNG ou WEBP.',
    };
  }

  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return {
      data: null,
      error: 'O arquivo deve ter tamanho até 8 MB.',
    };
  }

  try {
    const fileBase64 = await readFileAsBase64(file);
    const { data, error } = await supabase.functions.invoke('parse-energy-bill', {
      body: {
        fileBase64,
        mimeType,
        fileName: file.name,
      },
    });

    if (error) {
      let friendly = error.message || 'Falha ao analisar fatura por IA.';
      const errWithCtx = error as { context?: Response };
      if (errWithCtx.context && typeof errWithCtx.context.json === 'function') {
        try {
          const payload = (await errWithCtx.context.json()) as { error?: string };
          if (payload?.error) friendly = payload.error;
        } catch {
          // Mantém mensagem padrão se o corpo não for JSON
        }
      }
      return { data: null, error: friendly };
    }

    const payload = data as { ok?: boolean; data?: ParsedEnergyBill; error?: string } | null;
    if (!payload?.ok || !payload.data) {
      return {
        data: null,
        error: payload?.error || 'Não foi possível extrair os dados da fatura.',
      };
    }

    return { data: payload.data, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Erro inesperado ao enviar fatura.',
    };
  }
}
