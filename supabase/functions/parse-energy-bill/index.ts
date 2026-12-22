import { createClient } from 'npm:@supabase/supabase-js@2';
import { GoogleGenAI, Type } from 'npm:@google/genai';

const ALLOWED_MIME_TYPES = new Set([
  'application/pdf',
  'image/jpeg',
  'image/png',
  'image/webp',
]);

const MAX_BASE64_LENGTH = 11_000_000; // ~8 MB decoded

const DEFAULT_ALLOWED_ORIGINS =
  'https://walco.com.br,https://www.walco.com.br,http://localhost:5173,http://127.0.0.1:4173,http://127.0.0.1:5173';

function getCorsHeaders(req: Request): Record<string, string> {
  const allowedList = (Deno.env.get('ALLOWED_ORIGINS') ?? DEFAULT_ALLOWED_ORIGINS)
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean);
  const requestOrigin = req.headers.get('Origin')?.trim() ?? '';
  const allowOrigin =
    requestOrigin && allowedList.includes(requestOrigin)
      ? requestOrigin
      : allowedList[0] ?? 'https://walco.com.br';

  return {
    'Access-Control-Allow-Origin': allowOrigin,
    'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    Vary: 'Origin',
  };
}

const BILL_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    clientName: {
      type: Type.STRING,
      description: 'Nome completo do titular ou razão social da unidade consumidora.',
    },
    clientDocument: {
      type: Type.STRING,
      description: 'CPF ou CNPJ do titular da fatura, se visível.',
    },
    clientAddress: {
      type: Type.STRING,
      description: 'Endereço completo da unidade consumidora.',
    },
    city: {
      type: Type.STRING,
      description: 'Nome da cidade da unidade consumidora (sem UF).',
    },
    state: {
      type: Type.STRING,
      description: 'Sigla do estado brasileiro com 2 letras maiúsculas (ex.: GO, SP, MG).',
    },
    utilityCompany: {
      type: Type.STRING,
      description: 'Nome da distribuidora de energia (ex.: Equatorial Goiás, Enel, Cemig).',
    },
    consumerUnitCode: {
      type: Type.STRING,
      description: 'Código da Unidade Consumidora (UC / Instalação / Nº Cliente).',
    },
    connectionType: {
      type: Type.STRING,
      description: 'Tipo de ligação elétrica: monofasico, bifasico ou trifasico.',
    },
    referenceMonth: {
      type: Type.STRING,
      description: 'Mês/ano de referência da fatura (ex.: 11/2026 ou NOV/2026).',
    },
    currentMonthKwh: {
      type: Type.NUMBER,
      description: 'Consumo ativo total do mês atual em kWh.',
    },
    monthlyHistoryKwh: {
      type: Type.ARRAY,
      items: { type: Type.NUMBER },
      description: 'Lista dos consumos mensais do histórico dos últimos 12 meses em kWh, se houver.',
    },
    averageMonthlyKwh: {
      type: Type.NUMBER,
      description: 'Média mensal de consumo em kWh calculada a partir do histórico.',
    },
    totalBillBrl: {
      type: Type.NUMBER,
      description: 'Valor total a pagar da fatura em reais (R$).',
    },
    effectiveTariffBrl: {
      type: Type.NUMBER,
      description: 'Tarifa média efetiva com impostos em R$/kWh.',
    },
    confidenceNotes: {
      type: Type.STRING,
      description: 'Observações breves sobre a leitura (ex.: campo ilegível ou histórico parcial).',
    },
  },
  required: ['clientName', 'connectionType', 'currentMonthKwh', 'averageMonthlyKwh', 'effectiveTariffBrl'],
};

const EXTRACTION_PROMPT = `Você é um engenheiro eletricista especialista em faturas de energia elétrica brasileiras (Grupo B e Grupo A).
Analise cuidadosamente a fatura de energia anexada (PDF ou imagem) e extraia os dados reais em formato JSON estrito.

Regras importantes:
1. Extraia o nome exato do titular/empresa, CPF/CNPJ, endereço completo, cidade, UF (2 letras), concessionária e código da Unidade Consumidora (UC).
2. Identifique o tipo de ligação: "monofasico", "bifasico" ou "trifasico". Se estiver escrito "MONO", "BI" ou "TRI", normalize para "monofasico", "bifasico" ou "trifasico". Se não for possível confirmar, use "trifasico" para demandas altas (>1000 kWh) ou "bifasico" como padrão residencial/comercial.
3. Leia o consumo do mês atual (kWh) e o quadro de histórico dos últimos 12 meses (kWh). Se o histórico estiver visível, liste os valores positivos em monthlyHistoryKwh e calcule averageMonthlyKwh como a média aritmética deles.
4. Leia o valor total da fatura (R$) e calcule effectiveTariffBrl = totalBillBrl / currentMonthKwh (quando ambos > 0) ou extraia a tarifa unitária final com tributos (TE + TUSD + ICMS/PIS/COFINS) em R$/kWh.
5. Nunca invente valores: se um campo de texto não estiver legível, retorne string vazia "".`;

function normalizeConnectionType(raw: unknown): 'monofasico' | 'bifasico' | 'trifasico' {
  const txt = String(raw ?? '').toLowerCase();
  if (txt.includes('mono')) return 'monofasico';
  if (txt.includes('tri')) return 'trifasico';
  return 'bifasico';
}

Deno.serve(async (req: Request) => {
  const corsHeaders = getCorsHeaders(req);
  const jsonResponse = (body: unknown, status = 200): Response =>
    new Response(JSON.stringify(body), {
      status,
      headers: { ...corsHeaders, 'Content-Type': 'application/json' },
    });

  if (req.method === 'OPTIONS') {
    return new Response('ok', { status: 200, headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método não permitido.' }, 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  if (!supabaseUrl || !supabaseAnonKey || !serviceRoleKey) {
    return jsonResponse({ error: 'Variáveis de ambiente do Supabase não configuradas.' }, 500);
  }

  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.startsWith('Bearer ')) {
    return jsonResponse({ error: 'Token de autenticação ausente.' }, 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });

  const {
    data: { user: caller },
    error: callerError,
  } = await userClient.auth.getUser();

  if (callerError || !caller) {
    return jsonResponse({ error: 'Sessão inválida ou expirada.' }, 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  const { data: callerProfile } = await adminClient
    .from('user_profiles')
    .select('id, role, is_active')
    .eq('id', caller.id)
    .single();

  if (
    !callerProfile ||
    !callerProfile.is_active ||
    (callerProfile.role !== 'admin' && callerProfile.role !== 'operador')
  ) {
    return jsonResponse({ error: 'Usuário inativo ou sem permissão no Portal Walco.' }, 403);
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  if (!geminiApiKey) {
    return jsonResponse(
      {
        error:
          'Chave GEMINI_API_KEY não configurada nos segredos do Supabase. Configure GEMINI_API_KEY para habilitar a leitura automática de faturas por IA.',
      },
      503
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'Corpo JSON inválido.' }, 400);
  }

  const mimeType = String(body.mimeType ?? '').trim().toLowerCase();
  const fileBase64 = String(body.fileBase64 ?? '').trim();

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonResponse(
      { error: 'Formato não suportado. Envie a fatura em PDF, JPG, PNG ou WEBP.' },
      400
    );
  }

  if (!fileBase64 || fileBase64.length > MAX_BASE64_LENGTH) {
    return jsonResponse(
      { error: 'Arquivo inválido ou acima do limite permitido (8 MB).' },
      400
    );
  }

  try {
    const ai = new GoogleGenAI({ apiKey: geminiApiKey });
    const configuredModel = Deno.env.get('GEMINI_MODEL')?.trim() || 'gemini-2.5-flash';
    const candidateModels = [configuredModel, 'gemini-3-flash-preview'].filter(
      (m, idx, arr) => arr.indexOf(m) === idx
    );

    let rawJsonText = '';
    let lastErrorMessage = '';

    for (const modelName of candidateModels) {
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: [
            {
              role: 'user',
              parts: [
                { text: EXTRACTION_PROMPT },
                { inlineData: { mimeType, data: fileBase64 } },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseJsonSchema: BILL_RESPONSE_SCHEMA,
          },
        });
        rawJsonText = response.text ?? '';
        if (rawJsonText) break;
      } catch (err) {
        lastErrorMessage = err instanceof Error ? err.message : String(err);
      }
    }

    if (!rawJsonText) {
      console.error('[parse-energy-bill] AI extraction failed:', lastErrorMessage || 'resposta vazia');
      return jsonResponse(
        { error: 'Não foi possível interpretar a fatura via IA no momento.' },
        502
      );
    }

    const parsed = JSON.parse(rawJsonText) as Record<string, unknown>;
    const historyRaw = Array.isArray(parsed.monthlyHistoryKwh)
      ? parsed.monthlyHistoryKwh
          .map((n) => Number(n))
          .filter((n) => Number.isFinite(n) && n > 0 && n < 5_000_000)
      : [];

    const currentKwh = Math.max(0, Number(parsed.currentMonthKwh) || 0);
    const historyAvg =
      historyRaw.length > 0
        ? Math.round((historyRaw.reduce((a, b) => a + b, 0) / historyRaw.length) * 10) / 10
        : 0;
    const rawAvg = Math.max(0, Number(parsed.averageMonthlyKwh) || 0);
    const averageMonthlyKwh = historyAvg > 0 ? historyAvg : rawAvg > 0 ? rawAvg : currentKwh;

    const totalBillBrl = Math.max(0, Number(parsed.totalBillBrl) || 0);
    const rawTariff = Math.max(0, Number(parsed.effectiveTariffBrl) || 0);
    let effectiveTariffBrl =
      rawTariff >= 0.3 && rawTariff <= 3.5
        ? rawTariff
        : currentKwh > 0 && totalBillBrl > 0
          ? totalBillBrl / currentKwh
          : 1.1;
    effectiveTariffBrl = Math.round(Math.max(0.4, Math.min(2.8, effectiveTariffBrl)) * 100) / 100;

    return jsonResponse({
      ok: true,
      data: {
        clientName: String(parsed.clientName ?? '').trim(),
        clientDocument: String(parsed.clientDocument ?? '').trim(),
        clientAddress: String(parsed.clientAddress ?? '').trim(),
        city: String(parsed.city ?? '').trim(),
        state: String(parsed.state ?? '').trim().toUpperCase().slice(0, 2),
        utilityCompany: String(parsed.utilityCompany ?? '').trim(),
        consumerUnitCode: String(parsed.consumerUnitCode ?? '').trim(),
        connectionType: normalizeConnectionType(parsed.connectionType),
        referenceMonth: String(parsed.referenceMonth ?? '').trim(),
        currentMonthKwh: Math.round(currentKwh),
        monthlyHistoryKwh: historyRaw,
        averageMonthlyKwh: Math.round(averageMonthlyKwh),
        totalBillBrl: Math.round(totalBillBrl * 100) / 100,
        effectiveTariffBrl,
        confidenceNotes: String(parsed.confidenceNotes ?? '').trim(),
      },
    });
  } catch (err) {
    console.error('[parse-energy-bill] unexpected error:', err);
    return jsonResponse({ error: 'Erro interno ao processar fatura.' }, 500);
  }
});
