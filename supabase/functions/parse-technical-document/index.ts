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

function posNum(raw: unknown): number {
  const n = Number(raw);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

const INVERTER_DATASHEET_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    manufacturer: { type: Type.STRING, description: 'Fabricante do inversor.' },
    models: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          model: { type: Type.STRING, description: 'Modelo exato da coluna do inversor.' },
          nominalAcPowerKw: { type: Type.NUMBER, description: 'Potência nominal de saída CA em kW.' },
          maxAcOutputCurrentA: {
            type: Type.NUMBER,
            description: 'Corrente máxima de saída CA em Ampères (A).',
          },
          acVoltageV: {
            type: Type.NUMBER,
            description: 'Tensão nominal de saída CA em Volts (ex.: 220 ou 380).',
          },
          acPhases: {
            type: Type.STRING,
            description: 'Configuração de fases CA: monofasico, bifasico ou trifasico.',
          },
          mpptCount: { type: Type.NUMBER, description: 'Quantidade de entradas MPPT.' },
          maxDcInputCurrentPerMpptA: {
            type: Type.NUMBER,
            description: 'Corrente máxima de entrada CC por MPPT em Ampères (0 se não informado).',
          },
          recommendedAcCableMm2: {
            type: Type.NUMBER,
            description: 'Seção/bitola mínima ou recomendada do cabo CA em mm² pelo fabricante (0 se não informado).',
          },
          recommendedBreakerA: {
            type: Type.NUMBER,
            description: 'Disjuntor CA recomendado pelo fabricante em Ampères (0 se não informado).',
          },
        },
        required: ['model', 'nominalAcPowerKw', 'maxAcOutputCurrentA', 'acPhases'],
      },
      description: 'Lista COMPLETA com todos os modelos/colunas de inversores presentes no datasheet.',
    },
    confidenceNotes: {
      type: Type.STRING,
      description: 'Observações curtas sobre a leitura das colunas do datasheet.',
    },
  },
  required: ['models'],
};

const INVERTER_DATASHEET_PROMPT = `Você é um engenheiro eletricista especialista em sistemas solares fotovoltaicos.
Analise o datasheet de inversor anexado (PDF ou imagem) e extraia TODOS os modelos/colunas de saída CA em JSON estrito.

Regras:
1. Leia cuidadosamente a tabela de "Dados de Saída (CA / AC Output)" e a tabela de "Dados de Entrada (CC / DC Input)".
2. Quando o datasheet contiver múltiplos modelos em colunas (ex.: 30K, 40K, 50K, 60K, 70K), extraia TODOS os modelos separadamente no array "models" — NUNCA retorne apenas o maior modelo nem misture colunas.
3. Para cada modelo, extraia o nome exato da coluna, a potência nominal CA (kW), a corrente MÁXIMA de saída CA (Max. AC Output Current) em Ampères, tensão nominal CA (acVoltageV, ex.: 220 ou 380) e acPhases ("monofasico", "bifasico" ou "trifasico").
4. Extraia também o número de MPPTs (mpptCount). Se bitola recomendada (recommendedAcCableMm2), disjuntor recomendado (recommendedBreakerA) ou corrente CC por MPPT não estiverem explícitos, retorne 0.
5. Nunca invente valores: para textos ilegíveis retorne "".`;

const SUPPLIER_QUOTE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    supplierName: { type: Type.STRING, description: 'Nome do fornecedor / distribuidor.' },
    quoteNumber: { type: Type.STRING, description: 'Número da cotação / proposta do fornecedor.' },
    kitDescription: { type: Type.STRING, description: 'Descrição resumida do kit completo.' },
    totalPriceBrl: {
      type: Type.NUMBER,
      description: 'Valor total dos produtos/kit em reais (R$), sem o frete se separado.',
    },
    freightBrl: { type: Type.NUMBER, description: 'Valor do frete em reais (0 se incluso ou ausente).' },
    moduleWp: { type: Type.NUMBER, description: 'Potência unitária do módulo solar em Wp (0 se ausente).' },
    moduleQuantity: { type: Type.NUMBER, description: 'Quantidade total de módulos solares.' },
    items: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          description: { type: Type.STRING },
          unit: { type: Type.STRING },
          quantity: { type: Type.NUMBER },
          unitPriceBrl: { type: Type.NUMBER },
          totalPriceBrl: { type: Type.NUMBER },
          category: {
            type: Type.STRING,
            description: 'Uma de: modulo, inversor, estrutura, cabo, conector, outro.',
          },
        },
        required: ['description', 'quantity'],
      },
      description: 'Lista de itens que compõem o kit/orçamento.',
    },
    inverters: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          model: { type: Type.STRING },
          acPowerKw: { type: Type.NUMBER },
          quantity: { type: Type.NUMBER },
        },
        required: ['model', 'acPowerKw', 'quantity'],
      },
      description: 'Lista de inversores identificados no orçamento.',
    },
    confidenceNotes: { type: Type.STRING, description: 'Observações sobre a leitura.' },
  },
  required: ['totalPriceBrl', 'items'],
};

const SUPPLIER_QUOTE_PROMPT = `Você é um engenheiro orçamentista especialista em energia solar fotovoltaica, sistemas de desligamento rápido (RSD), projetos e serviços elétricos no Brasil.
Analise o orçamento/cotação de fornecedor anexado (PDF ou imagem JPG/PNG) e extraia os dados em JSON estrito.

Regras:
1. Extraia fornecedor, número da cotação, descrição geral do orçamento/kit, valor total dos produtos (totalPriceBrl) e frete separado (freightBrl, 0 se incluso/não informado).
2. Liste TODOS os itens presentes na cotação (módulos, inversores, dispositivos RSD, quadros, disjuntores, DPS, cabos, conectores, eletrodutos, estruturas, acessórios e outros materiais).
3. Para cada item, extraia com máxima precisão o valor unitário (unitPriceBrl) e o valor total da linha (totalPriceBrl) quando estiverem informados no documento.
4. Identifique potência unitária do módulo em Wp (moduleWp) e quantidade total (moduleQuantity) — retorne 0 quando não se tratar de kit solar fotovoltaico.
5. Identifique os inversores com modelo, potência nominal CA em kW e quantidade — retorne [] quando não houver inversores no orçamento.
6. Nunca invente preços ou quantidades: se não estiver legível ou ausente, retorne 0 ou "".`;

function normalizePhases(raw: unknown): 'monofasico' | 'bifasico' | 'trifasico' {
  const txt = String(raw ?? '').toLowerCase();
  if (txt.includes('tri') || txt.includes('3p') || txt.includes('3f')) return 'trifasico';
  if (txt.includes('bi') || txt.includes('2p') || txt.includes('2f')) return 'bifasico';
  return 'monofasico';
}

function mapGrid(
  phases: 'monofasico' | 'bifasico' | 'trifasico',
  voltageV: number
): 'mono_220' | 'bi_220' | 'tri_220' | 'tri_380' {
  if (phases === 'trifasico') return voltageV >= 300 ? 'tri_380' : 'tri_220';
  if (phases === 'bifasico') return 'bi_220';
  return 'mono_220';
}

function normalizeItemCategory(
  raw: unknown
): 'modulo' | 'inversor' | 'estrutura' | 'cabo' | 'conector' | 'outro' {
  const txt = String(raw ?? '').toLowerCase();
  if (txt.includes('mod')) return 'modulo';
  if (txt.includes('inv')) return 'inversor';
  if (txt.includes('est')) return 'estrutura';
  if (txt.includes('cab')) return 'cabo';
  if (txt.includes('con') || txt.includes('mc4')) return 'conector';
  return 'outro';
}

interface NormalizedModel {
  model: string;
  nominalAcPowerKw: number;
  maxAcOutputCurrentA: number;
  acVoltageV: number;
  acPhases: 'monofasico' | 'bifasico' | 'trifasico';
  grid: 'mono_220' | 'bi_220' | 'tri_220' | 'tri_380';
  mpptCount: number;
  maxDcInputCurrentPerMpptA: number;
  recommendedAcCableMm2: number;
  recommendedBreakerA: number;
}

function selectBestModel(
  models: NormalizedModel[],
  targetPowerKw: number,
  targetModelHint: string
): NormalizedModel {
  const hintClean = targetModelHint.trim().toLowerCase();
  if (hintClean) {
    const exactMatch = models.find((m) => {
      const mLower = m.model.toLowerCase();
      return mLower && (hintClean.includes(mLower) || mLower.includes(hintClean));
    });
    if (exactMatch) return exactMatch;

    const tokenMatch = models.find((m) => {
      const kwNum = Math.round(m.nominalAcPowerKw);
      if (kwNum <= 0) return false;
      const re = new RegExp(`\\b${kwNum}\\s*(k|kw)\\b`, 'i');
      return re.test(hintClean);
    });
    if (tokenMatch) return tokenMatch;
  }

  if (targetPowerKw > 0) {
    let best = models[0];
    let bestDiff = Math.abs(best.nominalAcPowerKw - targetPowerKw);
    for (let i = 1; i < models.length; i++) {
      const diff = Math.abs(models[i].nominalAcPowerKw - targetPowerKw);
      if (diff < bestDiff) {
        best = models[i];
        bestDiff = diff;
      }
    }
    return best;
  }

  return models[0];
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
    return jsonResponse(
      { error: 'Permissão negada. Apenas administradores e operadores podem analisar documentos técnicos.' },
      403
    );
  }

  const geminiApiKey = Deno.env.get('GEMINI_API_KEY')?.trim() ?? '';
  if (!geminiApiKey) {
    return jsonResponse(
      {
        error:
          'Chave GEMINI_API_KEY não configurada nos segredos do Supabase. Configure GEMINI_API_KEY para habilitar a leitura automática de documentos por IA.',
      },
      503
    );
  }

  const body = await req.json().catch(() => null);
  if (!body || typeof body !== 'object') {
    return jsonResponse({ error: 'Corpo JSON inválido.' }, 400);
  }

  const docType = String(body.docType ?? '').trim();
  if (docType !== 'inverter_datasheet' && docType !== 'supplier_quote') {
    return jsonResponse({ error: 'Tipo de documento inválido (use inverter_datasheet ou supplier_quote).' }, 400);
  }

  const mimeType = String(body.mimeType ?? '').trim().toLowerCase();
  const fileBase64 = String(body.fileBase64 ?? '').trim();
  const targetPowerKw = posNum(body.targetPowerKw);
  const targetModelHint = String(body.targetModelHint ?? '').trim();

  if (!ALLOWED_MIME_TYPES.has(mimeType)) {
    return jsonResponse(
      { error: 'Formato não suportado. Envie o documento em PDF, JPG, PNG ou WEBP.' },
      400
    );
  }

  if (!fileBase64 || fileBase64.length > MAX_BASE64_LENGTH) {
    return jsonResponse(
      { error: 'Arquivo inválido ou acima do limite permitido (8 MB).' },
      400
    );
  }

  const isDatasheet = docType === 'inverter_datasheet';
  const prompt = isDatasheet ? INVERTER_DATASHEET_PROMPT : SUPPLIER_QUOTE_PROMPT;
  const schema = isDatasheet ? INVERTER_DATASHEET_SCHEMA : SUPPLIER_QUOTE_SCHEMA;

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
                { text: prompt },
                { inlineData: { mimeType, data: fileBase64 } },
              ],
            },
          ],
          config: {
            responseMimeType: 'application/json',
            responseJsonSchema: schema,
          },
        });
        rawJsonText = response.text ?? '';
        if (rawJsonText) break;
      } catch (err) {
        lastErrorMessage = err instanceof Error ? err.message : String(err);
      }
    }

    if (!rawJsonText) {
      console.error('[parse-technical-document] AI extraction failed:', lastErrorMessage || 'resposta vazia');
      return jsonResponse(
        { error: 'Não foi possível interpretar o documento via IA no momento.' },
        502
      );
    }

    const parsed = JSON.parse(rawJsonText) as Record<string, unknown>;

    if (isDatasheet) {
      const manufacturer = String(parsed.manufacturer ?? '').trim();
      const rawModels = Array.isArray(parsed.models) ? parsed.models : [];
      const models: NormalizedModel[] = rawModels
        .filter((entry) => entry && typeof entry === 'object')
        .map((entry) => {
          const obj = entry as Record<string, unknown>;
          const acPhases = normalizePhases(obj.acPhases);
          const acVoltageV = posNum(obj.acVoltageV) || (acPhases === 'trifasico' ? 380 : 220);
          return {
            model: String(obj.model ?? '').trim(),
            nominalAcPowerKw: posNum(obj.nominalAcPowerKw),
            maxAcOutputCurrentA: posNum(obj.maxAcOutputCurrentA),
            acVoltageV,
            acPhases,
            grid: mapGrid(acPhases, acVoltageV),
            mpptCount: Math.max(1, Math.round(posNum(obj.mpptCount) || 2)),
            maxDcInputCurrentPerMpptA: posNum(obj.maxDcInputCurrentPerMpptA),
            recommendedAcCableMm2: posNum(obj.recommendedAcCableMm2),
            recommendedBreakerA: posNum(obj.recommendedBreakerA),
          };
        })
        .filter((m) => m.nominalAcPowerKw > 0 || m.maxAcOutputCurrentA > 0 || m.model.length > 0);

      if (models.length === 0) {
        return jsonResponse(
          { error: 'Nenhum modelo de inversor legível foi encontrado neste datasheet.' },
          422
        );
      }

      const selected = selectBestModel(models, targetPowerKw, targetModelHint);

      return jsonResponse({
        ok: true,
        docType,
        data: {
          manufacturer,
          ...selected,
          confidenceNotes: String(parsed.confidenceNotes ?? '').trim(),
          models,
        },
      });
    }

    const rawItems = Array.isArray(parsed.items) ? parsed.items : [];
    const items = rawItems
      .filter((it) => it && typeof it === 'object')
      .map((it) => {
        const obj = it as Record<string, unknown>;
        return {
          description: String(obj.description ?? '').trim(),
          unit: String(obj.unit ?? 'un').trim() || 'un',
          quantity: posNum(obj.quantity) || 1,
          unitPriceBrl: posNum(obj.unitPriceBrl),
          totalPriceBrl: posNum(obj.totalPriceBrl),
          category: normalizeItemCategory(obj.category),
        };
      })
      .filter((it) => it.description.length > 0);

    const rawInverters = Array.isArray(parsed.inverters) ? parsed.inverters : [];
    const inverters = rawInverters
      .filter((inv) => inv && typeof inv === 'object')
      .map((inv) => {
        const obj = inv as Record<string, unknown>;
        return {
          model: String(obj.model ?? '').trim(),
          acPowerKw: posNum(obj.acPowerKw),
          quantity: Math.max(1, Math.round(posNum(obj.quantity) || 1)),
        };
      })
      .filter((inv) => inv.acPowerKw > 0 || inv.model.length > 0);

    return jsonResponse({
      ok: true,
      docType,
      data: {
        supplierName: String(parsed.supplierName ?? '').trim(),
        quoteNumber: String(parsed.quoteNumber ?? '').trim(),
        kitDescription: String(parsed.kitDescription ?? '').trim(),
        totalPriceBrl: Math.round(posNum(parsed.totalPriceBrl) * 100) / 100,
        freightBrl: Math.round(posNum(parsed.freightBrl) * 100) / 100,
        moduleWp: posNum(parsed.moduleWp),
        moduleQuantity: Math.round(posNum(parsed.moduleQuantity)),
        items,
        inverters,
        confidenceNotes: String(parsed.confidenceNotes ?? '').trim(),
      },
    });
  } catch (err) {
    console.error('[parse-technical-document] unexpected error:', err);
    return jsonResponse({ error: 'Erro interno ao processar documento.' }, 500);
  }
});
