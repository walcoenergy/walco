import { supabase } from '../../../lib/supabase';
import type { GridType } from './costTypes';

export interface InverterDatasheetModelSpec {
  model: string;
  nominalAcPowerKw: number;
  maxAcOutputCurrentA: number;
  acVoltageV: number;
  acPhases: 'monofasico' | 'bifasico' | 'trifasico';
  grid: GridType;
  mpptCount: number;
  maxDcInputCurrentPerMpptA: number;
  recommendedAcCableMm2: number;
  recommendedBreakerA: number;
}

export interface ParsedInverterDatasheet extends InverterDatasheetModelSpec {
  manufacturer: string;
  confidenceNotes: string;
  models?: InverterDatasheetModelSpec[];
}

export interface ParsedSupplierQuoteItem {
  description: string;
  unit: string;
  quantity: number;
  unitPriceBrl: number;
  totalPriceBrl: number;
  category: 'modulo' | 'inversor' | 'estrutura' | 'cabo' | 'conector' | 'outro';
}

export interface ParsedSupplierQuote {
  supplierName: string;
  quoteNumber: string;
  kitDescription: string;
  totalPriceBrl: number;
  freightBrl: number;
  items: ParsedSupplierQuoteItem[];
  moduleWp: number;
  moduleQuantity: number;
  inverters: Array<{ model: string; acPowerKw: number; quantity: number }>;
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

async function invokeTechnicalParser<T>(
  file: File,
  docType: 'inverter_datasheet' | 'supplier_quote',
  extraBody?: Record<string, unknown>
): Promise<{ data: T | null; error: string | null }> {
  if (!supabase) {
    return { data: null, error: 'Conexão Supabase não configurada neste ambiente.' };
  }

  const mimeType = inferMimeType(file);
  if (!mimeType) {
    return {
      data: null,
      error: 'Formato não suportado. Envie o documento em PDF, JPG, PNG ou WEBP.',
    };
  }

  if (file.size <= 0 || file.size > MAX_FILE_BYTES) {
    return { data: null, error: 'O arquivo deve ter tamanho até 8 MB.' };
  }

  try {
    const fileBase64 = await readFileAsBase64(file);
    const { data, error } = await supabase.functions.invoke('parse-technical-document', {
      body: {
        fileBase64,
        mimeType,
        fileName: file.name,
        docType,
        ...(extraBody ?? {}),
      },
    });

    if (error) {
      let friendly = error.message || 'Falha ao analisar documento por IA.';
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

    const payload = data as { ok?: boolean; data?: T; error?: string } | null;
    if (!payload?.ok || !payload.data) {
      return {
        data: null,
        error: payload?.error || 'Não foi possível extrair os dados do documento.',
      };
    }

    return { data: payload.data, error: null };
  } catch (err) {
    return {
      data: null,
      error: err instanceof Error ? err.message : 'Erro inesperado ao enviar documento.',
    };
  }
}

export async function parseInverterDatasheetFile(
  file: File,
  hints?: { targetPowerKw?: number; targetModelHint?: string }
): Promise<{
  data: ParsedInverterDatasheet | null;
  error: string | null;
}> {
  return invokeTechnicalParser<ParsedInverterDatasheet>(file, 'inverter_datasheet', {
    ...(hints?.targetPowerKw && hints.targetPowerKw > 0
      ? { targetPowerKw: hints.targetPowerKw }
      : {}),
    ...(hints?.targetModelHint?.trim()
      ? { targetModelHint: hints.targetModelHint.trim() }
      : {}),
  });
}

export async function parseSupplierQuoteFile(file: File): Promise<{
  data: ParsedSupplierQuote | null;
  error: string | null;
}> {
  return invokeTechnicalParser<ParsedSupplierQuote>(file, 'supplier_quote');
}
