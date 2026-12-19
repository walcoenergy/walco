import { COMPANY_CONFIG } from '../../../config/company';
import { rebrandDraftTexts } from './issuerBranding';
import type {
  IssuerCompanySnapshot,
  KanbanStageColor,
  KanbanStageRecord,
  ProposalCategory,
  ProposalCoverTheme,
  ProposalDraft,
  ProposalPricedRow,
  ProposalStatus,
  ProposalTemplateKey,
  ProposalTotals,
} from './proposalTypes';

const WALCO_BASE_BRAND: IssuerCompanySnapshot = {
  id: null,
  brandName: COMPANY_CONFIG.brandName,
  legalName: COMPANY_CONFIG.commercialIdentity,
  slogan: COMPANY_CONFIG.slogan,
  cnpj: COMPANY_CONFIG.contact.registration || '',
  address: '',
  location: COMPANY_CONFIG.contact.location,
  phoneDisplay: COMPANY_CONFIG.contact.phoneDisplay,
  whatsappDigits: COMPANY_CONFIG.contact.whatsappDigits,
  email: COMPANY_CONFIG.contact.email,
  websiteUrl: COMPANY_CONFIG.websiteUrl,
  logoLightUrl: '/brand/walco-logo-light.png',
  logoDarkUrl: '/brand/walco-logo-dark.png',
  primaryColor: '#051C3D',
  accentColor: '#6EC414',
  proposalPrefix: 'WLC',
};

export const PROPOSAL_CATEGORY_LABELS: Record<ProposalCategory, string> = {
  servicos_eletricos: 'Serviços & Instalações Elétricas',
  adequacao_rsd: 'Adequação Técnica & RSD',
  solar_bess: 'Energia Solar FV & BESS',
  projetos_laudos: 'Projetos Elétricos & Laudos',
  infraestrutura: 'Infraestrutura & Subestações',
};

export const KANBAN_STAGE_COLOR_STYLES: Record<
  KanbanStageColor,
  { badge: string; topBar: string; dot: string; label: string }
> = {
  sky: {
    badge: 'border-sky-300 bg-sky-50 text-sky-900',
    topBar: 'bg-sky-500',
    dot: 'bg-sky-500',
    label: 'Azul Céu',
  },
  indigo: {
    badge: 'border-indigo-300 bg-indigo-50 text-indigo-900',
    topBar: 'bg-indigo-500',
    dot: 'bg-indigo-500',
    label: 'Índigo',
  },
  violet: {
    badge: 'border-violet-300 bg-violet-50 text-violet-900',
    topBar: 'bg-violet-500',
    dot: 'bg-violet-500',
    label: 'Violeta',
  },
  blue: {
    badge: 'border-blue-300 bg-blue-50 text-blue-900',
    topBar: 'bg-blue-600',
    dot: 'bg-blue-600',
    label: 'Azul Real',
  },
  emerald: {
    badge: 'border-emerald-300 bg-emerald-50 text-emerald-900',
    topBar: 'bg-emerald-500',
    dot: 'bg-emerald-500',
    label: 'Esmeralda',
  },
  teal: {
    badge: 'border-teal-300 bg-teal-50 text-teal-900',
    topBar: 'bg-teal-500',
    dot: 'bg-teal-500',
    label: 'Turquesa',
  },
  cyan: {
    badge: 'border-cyan-300 bg-cyan-50 text-cyan-900',
    topBar: 'bg-cyan-500',
    dot: 'bg-cyan-500',
    label: 'Ciano',
  },
  amber: {
    badge: 'border-amber-300 bg-amber-50 text-amber-900',
    topBar: 'bg-amber-500',
    dot: 'bg-amber-500',
    label: 'Âmbar',
  },
  orange: {
    badge: 'border-orange-300 bg-orange-50 text-orange-900',
    topBar: 'bg-orange-500',
    dot: 'bg-orange-500',
    label: 'Laranja',
  },
  lime: {
    badge: 'border-walco-green-500/40 bg-walco-green-500/15 text-walco-green-800',
    topBar: 'bg-walco-green-500',
    dot: 'bg-walco-green-500',
    label: 'Verde Walco',
  },
  rose: {
    badge: 'border-rose-300 bg-rose-50 text-rose-900',
    topBar: 'bg-rose-500',
    dot: 'bg-rose-500',
    label: 'Vermelho / Perda',
  },
  slate: {
    badge: 'border-slate-300 bg-slate-100 text-walco-graphite-900',
    topBar: 'bg-slate-500',
    dot: 'bg-slate-500',
    label: 'Grafite',
  },
};

export const DEFAULT_KANBAN_STAGES: KanbanStageRecord[] = [
  { slug: 'cliente_novo', title: 'Cliente Novo', color_token: 'sky', sort_order: 10, is_loss_stage: false, is_active: true },
  { slug: 'em_orcamento', title: 'Em Orçamento', color_token: 'indigo', sort_order: 20, is_loss_stage: false, is_active: true },
  { slug: 'orcamento_feito', title: 'Orçamento Feito', color_token: 'violet', sort_order: 30, is_loss_stage: false, is_active: true },
  { slug: 'orcamento_enviado', title: 'Orçamento Enviado', color_token: 'blue', sort_order: 40, is_loss_stage: false, is_active: true },
  { slug: 'fechado', title: 'Fechado', color_token: 'emerald', sort_order: 50, is_loss_stage: false, is_active: true },
  { slug: 'faturamento', title: 'Faturamento', color_token: 'teal', sort_order: 60, is_loss_stage: false, is_active: true },
  { slug: 'em_projeto', title: 'Em Projeto', color_token: 'cyan', sort_order: 70, is_loss_stage: false, is_active: true },
  { slug: 'em_transporte', title: 'Em Transporte', color_token: 'amber', sort_order: 80, is_loss_stage: false, is_active: true },
  { slug: 'em_instalacao', title: 'Em Instalação', color_token: 'orange', sort_order: 90, is_loss_stage: false, is_active: true },
  { slug: 'homologacao', title: 'Homologação', color_token: 'lime', sort_order: 100, is_loss_stage: false, is_active: true },
  { slug: 'perdido', title: 'Perdido', color_token: 'rose', sort_order: 110, is_loss_stage: true, is_active: true },
];

export const QUICK_CHECKLIST_SUGGESTIONS: string[] = [
  'Visita técnica realizada',
  'Fatura de energia coletada',
  'Orçamento validado com cliente',
  'ART / projeto emitido',
  'Material entregue na obra',
  'Vistoria e homologação concluída',
];

export const PROPOSAL_STATUS_LABELS: Record<string, string> = Object.fromEntries(
  DEFAULT_KANBAN_STAGES.map((st) => [st.slug, st.title])
);

export const PROPOSAL_STATUS_CLASSES: Record<string, string> = Object.fromEntries(
  DEFAULT_KANBAN_STAGES.map((st) => [st.slug, KANBAN_STAGE_COLOR_STYLES[st.color_token].badge])
);

export function normalizeProposalStageSlug(raw: string | null | undefined): ProposalStatus {
  const s = (raw ?? '').trim();
  if (!s) return 'em_orcamento';
  if (s === 'rascunho' || s === 'revisao') return 'em_orcamento';
  if (s === 'enviada') return 'orcamento_enviado';
  if (s === 'aprovada') return 'fechado';
  if (s === 'cancelada') return 'perdido';
  return s;
}

export function getStageLabel(
  status: ProposalStatus,
  stages: KanbanStageRecord[] = DEFAULT_KANBAN_STAGES
): string {
  const normalized = normalizeProposalStageSlug(status);
  return (
    stages.find((s) => s.slug === normalized)?.title ??
    PROPOSAL_STATUS_LABELS[normalized] ??
    normalized
  );
}

export function getStageBadgeClass(
  status: ProposalStatus,
  stages: KanbanStageRecord[] = DEFAULT_KANBAN_STAGES
): string {
  const normalized = normalizeProposalStageSlug(status);
  const found = stages.find((s) => s.slug === normalized);
  if (found) {
    return (
      KANBAN_STAGE_COLOR_STYLES[found.color_token]?.badge ?? KANBAN_STAGE_COLOR_STYLES.slate.badge
    );
  }
  return PROPOSAL_STATUS_CLASSES[normalized] ?? KANBAN_STAGE_COLOR_STYLES.slate.badge;
}

export interface CoverThemeOption {
  key: ProposalCoverTheme;
  category: ProposalCategory;
  label: string;
  description: string;
  imagePath: string;
}

export const COVER_THEME_OPTIONS: CoverThemeOption[] = [
  // Energia Solar FV & BESS
  {
    key: 'bess-solar',
    category: 'solar_bess',
    label: 'Solar & BESS Híbrido',
    description: 'Usina fotovoltaica integrada com armazenamento de energia',
    imagePath: '/images/bess-solar.jpg',
  },
  {
    key: 'solar-usina',
    category: 'solar_bess',
    label: 'Usina Solar de Solo',
    description: 'Arranjos fotovoltaicos comerciais e industriais em solo',
    imagePath: '/images/cover-solar-usina.jpg',
  },
  {
    key: 'solar-residencial',
    category: 'solar_bess',
    label: 'Usina Solar Residencial',
    description: 'Sistema fotovoltaico em telhado residencial',
    imagePath: '/images/cover-solar-residencial.jpg',
  },
  {
    key: 'solar-telhado',
    category: 'solar_bess',
    label: 'Usina Solar em Cobertura',
    description: 'Sistema fotovoltaico em telhado corporativo e industrial',
    imagePath: '/images/cover-solar-telhado.jpg',
  },

  // Adequação Técnica & RSD
  {
    key: 'rsd-emergencia',
    category: 'adequacao_rsd',
    label: 'Botoeira de Emergência RSD',
    description: 'Acionamento externo de desligamento rápido junto aos inversores',
    imagePath: '/images/cover-rsd-emergencia.jpg',
  },
  {
    key: 'rsd-controlbox',
    category: 'adequacao_rsd',
    label: 'ControlBox & Proteção CC',
    description: 'Transmissor ControlBox e proteções integradas de desligamento',
    imagePath: '/images/cover-rsd-controlbox.jpg',
  },
  {
    key: 'rsd-arranjo',
    category: 'adequacao_rsd',
    label: 'Módulos RSD & Cabeamento',
    description: 'Adequação de arranjos em cobertura às normas NBR 16690',
    imagePath: '/images/cover-rsd-arranjo.jpg',
  },

  // Serviços & Instalações Elétricas
  {
    key: 'hero-engenharia',
    category: 'servicos_eletricos',
    label: 'Engenharia & Painéis',
    description: 'Sistemas de proteção, controle e distribuição em baixa tensão',
    imagePath: '/images/hero-engenharia.jpg',
  },
  {
    key: 'engenharia-qgbt',
    category: 'servicos_eletricos',
    label: 'QGBT Industrial',
    description: 'Quadros gerais de baixa tensão e barramentos organizados',
    imagePath: '/images/cover-engenharia-qgbt.jpg',
  },
  {
    key: 'servicos-instalacao',
    category: 'servicos_eletricos',
    label: 'Sala Técnica & Execução',
    description: 'Montagem elétrica, eletrodutos e infraestrutura corporativa',
    imagePath: '/images/cover-servicos-instalacao.jpg',
  },

  // Projetos Elétricos & Laudos
  {
    key: 'engenharia-projeto',
    category: 'projetos_laudos',
    label: 'Projetos & Diagramas',
    description: 'Diagramas unifilares, memoriais descritivos e engenharia',
    imagePath: '/images/cover-engenharia-projeto.jpg',
  },
  {
    key: 'projetos-termografia',
    category: 'projetos_laudos',
    label: 'Laudo Termográfico & NR-10',
    description: 'Inspeção termográfica, medições e laudos de conformidade',
    imagePath: '/images/cover-projetos-termografia.jpg',
  },
  {
    key: 'projetos-memorial',
    category: 'projetos_laudos',
    label: 'Estudos Técnicos & ART',
    description: 'Documentação técnica, levantamentos e memorial de cálculo',
    imagePath: '/images/cover-projetos-memorial.jpg',
  },

  // Infraestrutura & Subestações
  {
    key: 'engenharia-infra',
    category: 'infraestrutura',
    label: 'Infraestrutura Industrial',
    description: 'Instalações elétricas industriais de médio e grande porte',
    imagePath: '/images/engenharia-infra.jpg',
  },
  {
    key: 'infra-subestacao',
    category: 'infraestrutura',
    label: 'Subestação Média Tensão',
    description: 'Cabines primárias, transformadores e sistemas de proteção',
    imagePath: '/images/cover-infra-subestacao.jpg',
  },
  {
    key: 'infra-eletrocalhas',
    category: 'infraestrutura',
    label: 'Leitos & Eletrocalhas',
    description: 'Distribuição elétrica industrial e cabeamento estruturado',
    imagePath: '/images/cover-infra-eletrocalhas.jpg',
  },
];

export function getCoverThemesForCategory(category: ProposalCategory): CoverThemeOption[] {
  return COVER_THEME_OPTIONS.filter((opt) => opt.category === category);
}

export function getDefaultCoverThemeForCategory(category: ProposalCategory): ProposalCoverTheme {
  return getCoverThemesForCategory(category)[0]?.key ?? 'hero-engenharia';
}

export interface WalcoMethodologyStep {
  step: string;
  title: string;
  description: string;
}

export const WALCO_METHODOLOGY_STEPS: WalcoMethodologyStep[] = [
  {
    step: '01',
    title: 'Visita e Levantamento Técnico',
    description:
      'Inspeção em campo para medições, validação de infraestrutura existente e mapeamento de requisitos operacionais e normativos.',
  },
  {
    step: '02',
    title: 'Dimensionamento e Engenharia',
    description:
      'Especificação de equipamentos, proteções, memoriais de cálculo e diagramas técnicos alinhados às normas ABNT NBR vigentes.',
  },
  {
    step: '03',
    title: 'Conformidade e Homologação',
    description:
      'Emissão de documentação técnica, ART quando aplicável e interface junto à concessionária ou órgão responsável.',
  },
  {
    step: '04',
    title: 'Execução Segura (NR-10 / NR-35)',
    description:
      'Instalação com equipe qualificada, uso rigoroso de EPIs/EPCs certificados e cumprimento integral dos protocolos de segurança.',
  },
  {
    step: '05',
    title: 'Comissionamento e Entrega',
    description:
      'Testes funcionais, parametrização, orientações operacionais ao cliente e ativação das garantias do escopo entregue.',
  },
];

function nextId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
}

export function todayIso(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export const DEFAULT_PROPOSAL_VALIDITY_DAYS = 7;

export function addDaysIso(baseIso: string, days: number): string {
  const parsed = new Date(`${baseIso}T12:00:00`);
  if (Number.isNaN(parsed.getTime())) return todayIso();
  parsed.setDate(parsed.getDate() + days);
  const y = parsed.getFullYear();
  const m = String(parsed.getMonth() + 1).padStart(2, '0');
  const d = String(parsed.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function formatIsoDateBr(iso: string | null | undefined): string {
  if (!iso) return '—';
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso.trim());
  if (!match) return iso;
  return `${match[3]}/${match[2]}/${match[1]}`;
}

export function generateProposalNumber(seqHint = 1, prefix = 'WLC'): string {
  const now = new Date();
  const year = now.getFullYear();
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const dd = String(now.getDate()).padStart(2, '0');
  const suffix = String(Math.max(1, seqHint)).padStart(3, '0');
  const cleanPrefix = (prefix || 'WLC').trim().toUpperCase().replace(/[^A-Z]/g, '') || 'WLC';
  return `${cleanPrefix}-${year}-${mm}${dd}-${suffix}`;
}

function buildBaseProposalFromTemplate(
  templateKey: ProposalTemplateKey,
  issuerName = '',
  seqHint = 1,
  prefix = 'WLC'
): ProposalDraft {
  const issueDate = todayIso();
  const validUntil = addDaysIso(issueDate, DEFAULT_PROPOSAL_VALIDITY_DAYS);
  const baseIssuer = {
    name: issuerName.trim(),
    roleTitle: 'Responsável Técnico / Comercial',
    registration: COMPANY_CONFIG.contact.registration || '',
    companyRegistration: '',
    companyAddress: '',
  };

  if (templateKey === 'solar_bess') {
    return {
      proposalNumber: generateProposalNumber(seqHint, prefix),
      title: 'Sistema Fotovoltaico Conectado à Rede (On-Grid) e Solução Energética',
      subtitle: 'Consultoria técnica, fornecimento de equipamentos, instalação e homologação',
      category: 'solar_bess',
      status: 'em_orcamento',
      issueDate,
      validUntil,
      client: {
        name: '',
        contactName: '',
        document: '',
        phone: '',
        email: '',
        address: '',
      },
      presentationText:
        'A Walco Serviços de Energia Elétrica apresenta esta proposta técnica e comercial para fornecimento e implantação de sistema de geração solar fotovoltaica, dimensionado conforme o perfil de consumo, condições locais de instalação e normas técnicas vigentes (ABNT NBR 16690, NBR 5410 e Resolução Normativa ANEEL/Lei 14.300).',
      scopeItems: [
        {
          id: nextId('sc'),
          description: 'Módulos Fotovoltaicos N-Type Monocristalinos de Alta Eficiência',
          unit: 'un',
          quantity: '20',
          included: false,
          unitPriceBrl: 0,
          notes: 'Especificar potência (Wp) e fabricante após definição de layout',
        },
        {
          id: nextId('sc'),
          description: 'Inversor Solar On-Grid / Híbrido',
          unit: 'un',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Tensão trifásica/monofásica conforme padrão local',
        },
        {
          id: nextId('sc'),
          description: 'String Box CC/CA com DPS e Seccionamento',
          unit: 'cj',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Proteção contra surtos e seccionamento CC/CA',
        },
        {
          id: nextId('sc'),
          description: 'Cabeamento Solar 6 mm² 1,8 kV UV e Conectores MC4 Certificados',
          unit: 'cj',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Interligação completa do arranjo fotovoltaico',
        },
        {
          id: nextId('sc'),
          description: 'Estrutura de Fixação em Alumínio Anodizado e Aço Inox',
          unit: 'cj',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Adequada ao tipo de telhado ou solo',
        },
        {
          id: nextId('sc'),
          description: 'Projeto Elétrico, ART de Projeto/Execução e Homologação na Distribuidora',
          unit: 'serv',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Acompanhamento completo até a troca do medidor',
        },
        {
          id: nextId('sc'),
          description: 'Instalação Completa, Comissionamento e Configuração de Monitoramento Web/App',
          unit: 'serv',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Necessário sinal Wi-Fi/internet no local do inversor',
        },
      ],
      execution: {
        estimatedTerm: 'Até 30 dias úteis após aprovação do projeto e entrega dos materiais',
        expectedStart: 'Imediatamente após aprovação técnica e pagamento inicial',
        siteLocation: 'Conforme endereço da unidade consumidora do cliente',
        conditions:
          'Acesso seguro à cobertura/área de instalação, padrão de entrada adequado e disponibilidade de rede elétrica e internet para comissionamento.',
      },
      pricingMode: 'grouped',
      investmentItems: [
        {
          id: nextId('inv'),
          description: 'Kit Gerador Fotovoltaico (Módulos, Inversor, Estrutura e Proteções)',
          quantity: '1',
          valueBrl: 0,
        },
        {
          id: nextId('inv'),
          description: 'Materiais Elétricos Complementares e Infraestrutura de Interligação',
          quantity: '1',
          valueBrl: 0,
        },
        {
          id: nextId('inv'),
          description: 'Engenharia, ART, Homologação, Mão de Obra Especializada e Impostos',
          quantity: '1',
          valueBrl: 0,
        },
      ],
      discountType: 'brl',
      discountValue: 0,
      payment: {
        condition:
          'À vista via PIX/transferência ou financiamento bancário; parcelamento da mão de obra 50% no início e 50% na entrega técnica.',
        billingInfo: 'A informar após aceite formal da proposta.',
        showFinancingNote: true,
      },
      warrantyText:
        'Serviços de instalação com garantia de 12 meses pela Walco. Os equipamentos possuem garantia de fábrica conforme termo de cada fabricante (módulos fotovoltaicos com garantia de desempenho linear de até 25 anos e inversor conforme modelo selecionado). A garantia não cobre falhas decorrentes de mau uso, intervenções de terceiros ou descargas atmosféricas fora das proteções instaladas.',
      responsibilities: {
        walco:
          'Executar todos os itens descritos no escopo com equipe própria qualificada (NR-10 e NR-35), fornecer projeto técnico e ART, protocolar a homologação junto à distribuidora e realizar o comissionamento seguro do sistema.',
        client:
          'Garantir acesso livre e seguro ao local nos horários combinados, fornecer faturas de energia/documentação para homologação, disponibilizar ponto de internet/Wi-Fi próximo ao inversor e manter padrão de entrada conforme norma da distribuidora.',
        exclusions:
          'Não estão inclusas adequações civis, reforços estruturais de telhado, troca ou reforma do padrão de entrada da concessionária, substituição de componentes pré-existentes com defeito ou serviços não listados no escopo.',
      },
      generalNotesText:
        'Esta proposta contempla exclusivamente os itens descritos e tem validade conforme a data indicada. Eventuais alterações de escopo, quantitativos, potência ou condições encontradas em vistoria técnica serão objeto de alinhamento e aprovação prévia entre as partes. Os valores de geração e economia apresentados em eventual anexo técnico são estimativas baseadas em dados médios de irradiação e parâmetros de engenharia.',
      issuer: baseIssuer,
      closingMessage: 'Obrigado pela oportunidade. Será um prazer atender a sua empresa ou residência.',
      options: {
        includeCover: true,
        coverTheme: 'bess-solar',
        includeMethodology: true,
        includeSolarAttachment: false,
        showAmountInWords: true,
      },
      solarAttachment: null,
    };
  }

  if (templateKey === 'projetos_laudos') {
    return {
      proposalNumber: generateProposalNumber(seqHint, prefix),
      title: 'Elaboração de Projeto Elétrico, Laudo Técnico e Documentação de Engenharia',
      subtitle: 'Levantamento em campo, memoriais, diagramas técnicos e ART',
      category: 'projetos_laudos',
      status: 'em_orcamento',
      issueDate,
      validUntil,
      client: {
        name: '',
        contactName: '',
        document: '',
        phone: '',
        email: '',
        address: '',
      },
      presentationText:
        'A Walco Serviços de Energia Elétrica apresenta esta proposta para prestação de serviços de engenharia elétrica, elaboração de documentação técnica, diagramas e laudos em conformidade com as normas ABNT NBR 5410, NBR 14039, NBR 5419 e NR-10.',
      scopeItems: [
        {
          id: nextId('sc'),
          description: 'Levantamento Técnico em Campo e Mapeamento de Cargas / Quadros',
          unit: 'serv',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Vistoria presencial com registro fotográfico e medições',
        },
        {
          id: nextId('sc'),
          description: 'Elaboração de Diagrama Unifilar, Multifilar e Memorial Descritivo',
          unit: 'serv',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Entrega em PDF técnico e prancha revisada',
        },
        {
          id: nextId('sc'),
          description: 'Emissão de Laudo Técnico de Conformidade e Recomendações',
          unit: 'serv',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Relatório conclusivo com plano de adequações',
        },
        {
          id: nextId('sc'),
          description: 'Registro de Responsabilidade Técnica (ART / TRT) e Entrega Formal',
          unit: 'un',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Taxa e emissão vinculada ao escopo contratado',
        },
      ],
      execution: {
        estimatedTerm: '12 dias úteis após vistoria técnica e recebimento dos documentos base',
        expectedStart: 'Imediatamente após aceite da proposta e confirmação do agendamento',
        siteLocation: 'Conforme endereço informado pelo cliente',
        conditions:
          'Disponibilidade de acesso aos quadros elétricos, subestação/medição, plantas existentes e acompanhamento de responsável local durante a vistoria.',
      },
      pricingMode: 'itemized',
      investmentItems: [
        {
          id: nextId('inv'),
          description: 'Serviços de Engenharia, Levantamento e Documentação Técnica',
          quantity: '1',
          valueBrl: 0,
        },
      ],
      discountType: 'brl',
      discountValue: 0,
      payment: {
        condition: '50% no aceite da proposta e 50% na entrega dos documentos e ART/TRT.',
        billingInfo: 'Dados bancários / PIX informados após confirmação do pedido.',
        showFinancingNote: false,
      },
      warrantyText:
        'A Walco garante a conformidade técnica dos projetos e laudos emitidos com base nas condições observadas durante o levantamento e informações fornecidas pelo cliente, incluindo suporte para esclarecimentos técnicos referentes ao escopo entregue.',
      responsibilities: {
        walco:
          'Realizar o levantamento técnico com equipe qualificada, cumprir as normas técnicas e de segurança aplicáveis e entregar toda a documentação dentro do prazo acordado.',
        client:
          'Liberar acesso às instalações elétricas, fornecer documentos existentes (plantas, faturas, projetos anteriores) e validar eventuais desligamentos necessários para medições seguras.',
        exclusions:
          'Não estão inclusos serviços de execução física/instalação em campo, fornecimento de materiais elétricos ou correções físicas apontadas no laudo, que poderão ser orçados à parte.',
      },
      generalNotesText:
        'Esta proposta contempla exclusivamente os entregáveis descritos. Solicitações adicionais de pranchas, revisões fora do escopo inicial ou acompanhamento de execução serão orçadas mediante aprovação formal.',
      issuer: baseIssuer,
      closingMessage: 'Obrigado pela oportunidade. Será um prazer atender a sua empresa.',
      options: {
        includeCover: true,
        coverTheme: 'engenharia-projeto',
        includeMethodology: false,
        includeSolarAttachment: false,
        showAmountInWords: true,
      },
      solarAttachment: null,
    };
  }

  if (templateKey === 'servicos_eletricos') {
    return {
      proposalNumber: generateProposalNumber(seqHint, prefix),
      title: 'Execução de Serviços Elétricos, Montagem de Quadros e Adequações Normativas',
      subtitle: 'Fornecimento de materiais elétricos, infraestrutura de proteção e comissionamento',
      category: 'servicos_eletricos',
      status: 'em_orcamento',
      issueDate,
      validUntil,
      client: {
        name: '',
        contactName: '',
        document: '',
        phone: '',
        email: '',
        address: '',
      },
      presentationText:
        'A Walco Serviços de Energia Elétrica apresenta esta proposta comercial para fornecimento de materiais elétricos e execução técnica especializada em baixa tensão, assegurando confiabilidade operacional, proteção de circuitos e plena conformidade com as normas ABNT NBR 5410, NBR 5419 e NR-10.',
      scopeItems: [
        {
          id: nextId('sc'),
          description: 'Montagem / Readequação de Quadro de Distribuição (QGBT / QDC)',
          unit: 'cj',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Disjuntores, DPS, barramento e identificação técnica',
        },
        {
          id: nextId('sc'),
          description: 'Infraestrutura Elétrica, Eletrodutos, Eletrocalhas e Cabeamento',
          unit: 'cj',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Dimensionamento conforme levantamento em campo',
        },
        {
          id: nextId('sc'),
          description: 'Sistema de Aterramento, Equipotencialização e Proteção contra Surtos',
          unit: 'cj',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Testes de continuidade e resistência de aterramento',
        },
        {
          id: nextId('sc'),
          description: 'Mão de Obra Especializada (NR-10), Testes e Comissionamento',
          unit: 'serv',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Entrega técnica com relatório de inspeção e checklist',
        },
      ],
      execution: {
        estimatedTerm: '15 dias úteis após aprovação e disponibilização dos materiais',
        expectedStart: 'Imediatamente após aprovação técnica e pagamento inicial',
        siteLocation: 'Conforme endereço da unidade do cliente',
        conditions:
          'Acesso liberado às áreas técnicas e quadros elétricos, com janelas programadas de desligamento quando necessário.',
      },
      pricingMode: 'grouped',
      investmentItems: [
        {
          id: nextId('inv'),
          description: 'Materiais Elétricos, Dispositivos de Proteção e Quadros',
          quantity: '1',
          valueBrl: 0,
        },
        {
          id: nextId('inv'),
          description: 'Infraestrutura de Encaminhamento (eletrodutos, suportes e fixações)',
          quantity: '1',
          valueBrl: 0,
        },
        {
          id: nextId('inv'),
          description: 'Mão de Obra Especializada, Comissionamento e Impostos',
          quantity: '1',
          valueBrl: 0,
        },
      ],
      discountType: 'brl',
      discountValue: 0,
      payment: {
        condition:
          'Materiais à vista ou parcelamento acordado; mão de obra 50% no início e 50% na entrega técnica.',
        billingInfo: 'A informar após o aceite formal da proposta.',
        showFinancingNote: false,
      },
      warrantyText:
        'Os serviços executados possuem garantia de 12 meses a contar da entrega técnica. Materiais e equipamentos possuem garantia oficial dos respectivos fabricantes conforme condições técnicas e legislação aplicável.',
      responsibilities: {
        walco:
          'Executar os serviços descritos no escopo com equipe habilitada (NR-10 / NR-35), utilizar ferramental adequado e entregar os circuitos testados e identificados.',
        client:
          'Garantir acesso ao local, autorizações operacionais e janelas programadas de desligamento para intervenções seguras.',
        exclusions:
          'Serviços civis de alvenaria, pintura ou substituição de equipamentos pré-existentes com defeito não previstos neste escopo.',
      },
      generalNotesText:
        'Esta proposta contempla exclusivamente os itens descritos. Alterações de escopo ou quantitativos apuradas em campo serão alinhadas previamente mediante aprovação formal.',
      issuer: baseIssuer,
      closingMessage: 'Obrigado pela oportunidade. Será um prazer atender a sua empresa.',
      options: {
        includeCover: true,
        coverTheme: 'hero-engenharia',
        includeMethodology: true,
        includeSolarAttachment: false,
        showAmountInWords: true,
      },
      solarAttachment: null,
    };
  }

  if (templateKey === 'infraestrutura') {
    return {
      proposalNumber: generateProposalNumber(seqHint, prefix),
      title: 'Infraestrutura Elétrica Industrial, Leitos de Cabos e Subestação de Média Tensão',
      subtitle: 'Engenharia, montagem eletromecânica, proteção em média tensão e comissionamento',
      category: 'infraestrutura',
      status: 'em_orcamento',
      issueDate,
      validUntil,
      client: {
        name: '',
        contactName: '',
        document: '',
        phone: '',
        email: '',
        address: '',
      },
      presentationText:
        'A Walco Serviços de Energia Elétrica apresenta esta proposta técnica e comercial para implantação e adequação de infraestrutura elétrica industrial e subestações de média tensão, atendendo integralmente às normas ABNT NBR 14039, NBR 5410 e NR-10.',
      scopeItems: [
        {
          id: nextId('sc'),
          description: 'Infraestrutura Pesada com Eletrocalhas, Leitos e Eletrodutos Galvanizados',
          unit: 'cj',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Suportação estrutural e roteamento técnico',
        },
        {
          id: nextId('sc'),
          description: 'Adequação / Manutenção e Proteção de Cabine Primária e Subestação',
          unit: 'serv',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Ensaios de proteção, relés, isolação e limpeza técnica',
        },
        {
          id: nextId('sc'),
          description: 'Interligação de Alimentadores Principais e Barramentos',
          unit: 'cj',
          quantity: '1',
          included: false,
          unitPriceBrl: 0,
          notes: 'Terminais prensados, torqueamento e termografia inicial',
        },
        {
          id: nextId('sc'),
          description: 'Documentação As-Built, ART e Comissionamento Final',
          unit: 'serv',
          quantity: '1',
          included: true,
          unitPriceBrl: 0,
          notes: 'Emissão de relatório técnico de entrega',
        },
      ],
      execution: {
        estimatedTerm: '25 dias úteis após aprovação e entrega dos equipamentos principais',
        expectedStart: 'Imediatamente após aprovação técnica e cronograma de paradas',
        siteLocation: 'Planta / Unidade industrial do cliente',
        conditions:
          'Integração de segurança do trabalho, liberação de área e desligamento programado junto à operação.',
      },
      pricingMode: 'grouped',
      investmentItems: [
        {
          id: nextId('inv'),
          description: 'Equipamentos de Média/Baixa Tensão e Proteções',
          quantity: '1',
          valueBrl: 0,
        },
        {
          id: nextId('inv'),
          description: 'Materiais de Infraestrutura Industrial e Alimentadores',
          quantity: '1',
          valueBrl: 0,
        },
        {
          id: nextId('inv'),
          description: 'Engenharia, ART, Montagem Eletromecânica e Comissionamento',
          quantity: '1',
          valueBrl: 0,
        },
      ],
      discountType: 'brl',
      discountValue: 0,
      payment: {
        condition: 'Condições comerciais por medição / marcos de entrega conforme contrato.',
        billingInfo: 'A informar após o aceite formal da proposta.',
        showFinancingNote: false,
      },
      warrantyText:
        'Garantia de 12 meses para serviços executados pela Walco; equipamentos fornecidos seguem a garantia oficial dos fabricantes.',
      responsibilities: {
        walco:
          'Executar o escopo com equipe qualificada (NR-10 / SEP / NR-35), entregar documentação As-Built, ART e ensaios de comissionamento.',
        client:
          'Viabilizar liberações de segurança, janelas de desligamento programado e pontos de apoio em planta.',
        exclusions:
          'Obras civis pesadas, locação de guindastes especiais não especificados ou reparos em ativos pré-existentes defeituosos.',
      },
      generalNotesText:
        'Proposta elaborada para atendimento técnico em planta industrial, válida até a data informada.',
      issuer: baseIssuer,
      closingMessage: 'Obrigado pela oportunidade. Será um prazer atender a sua empresa.',
      options: {
        includeCover: true,
        coverTheme: 'engenharia-infra',
        includeMethodology: true,
        includeSolarAttachment: false,
        showAmountInWords: true,
      },
      solarAttachment: null,
    };
  }

  // Padrão 'adequacao_rsd' (Estrutura prática de adequação Rapid Shutdown com identidade Walco)
  return {
    proposalNumber: generateProposalNumber(seqHint, prefix),
    title: 'Instalação de Sistema de Desligamento Rápido (RSD) e Adequação Elétrica',
    subtitle: 'Fornecimento de equipamentos, infraestrutura de interligação e execução técnica',
    category: 'adequacao_rsd',
    status: 'em_orcamento',
    issueDate,
    validUntil,
    client: {
      name: '',
      contactName: '',
      document: '',
      phone: '',
      email: '',
      address: '',
    },
    presentationText:
      'A Walco Serviços de Energia Elétrica apresenta esta proposta comercial para fornecimento de materiais e execução técnica especializada, com o objetivo de entregar uma solução segura, confiável e alinhada às condições operacionais e normativas aplicáveis (ABNT NBR 5410, NBR 16690 e NR-10).',
    scopeItems: [
      {
        id: nextId('sc'),
        description: 'Receptor RSD (Rapid Shutdown)',
        unit: 'un',
        quantity: '18',
        included: false,
        unitPriceBrl: 0,
        notes: 'Especificação conforme arranjo fotovoltaico',
      },
      {
        id: nextId('sc'),
        description: 'ControlBox (Caixa Controladora RSD)',
        unit: 'un',
        quantity: '1',
        included: false,
        unitPriceBrl: 0,
        notes: 'Controladora compatível com o sistema',
      },
      {
        id: nextId('sc'),
        description: 'Botoeira de Emergência e Sinalização de Segurança',
        unit: 'un',
        quantity: '1',
        included: false,
        unitPriceBrl: 0,
        notes: 'Acionamento externo de desligamento rápido',
      },
    ],
    execution: {
      estimatedTerm: '10 dias úteis, contados a partir do início da obra/serviços',
      expectedStart: 'Imediatamente após a chegada dos materiais e confirmação do pagamento inicial',
      siteLocation: 'Conforme endereço da unidade do cliente',
      conditions:
        'Acesso liberado ao local, programação de desligamentos necessários, autorizações de segurança e demais dependências operacionais.',
    },
    pricingMode: 'grouped',
    investmentItems: [
      {
        id: nextId('inv'),
        description: 'Materiais e Equipamentos Principais (ex.: RSDs e ControlBox)',
        quantity: '1',
        valueBrl: 0,
      },
      {
        id: nextId('inv'),
        description: 'Infraestrutura Complementar (eletrodutos, fixadores, módulos e sinalizadores)',
        quantity: '1',
        valueBrl: 0,
      },
      {
        id: nextId('inv'),
        description: 'Mão de Obra Especializada, Comissionamento e Impostos',
        quantity: '1',
        valueBrl: 0,
      },
    ],
    discountType: 'brl',
    discountValue: 0,
    payment: {
      condition:
        'Material à vista ou financiamento bancário; mão de obra 50% no início e 50% na conclusão da obra/serviço.',
      billingInfo: 'A informar após o aceite formal da proposta.',
      showFinancingNote: false,
    },
    warrantyText:
      'Os serviços executados possuem garantia de 90 dias a contar da entrega. Materiais e equipamentos seguem a garantia oficial dos respectivos fabricantes conforme condições técnicas e legislação aplicável. A garantia não cobre falhas decorrentes de mau uso, intervenções de terceiros, falta de manutenção ou condições externas ao escopo contratado, quando comprovadas.',
    responsibilities: {
      walco:
        'Executar os itens descritos no escopo, disponibilizar equipe técnica qualificada e cumprir integralmente os requisitos de segurança aplicáveis (NR-10 / NR-35).',
      client:
        'Liberar acesso ao local, fornecer informações técnicas corretas e disponibilizar infraestrutura e autorizações sob sua responsabilidade.',
      exclusions:
        'Substituição de peças ou equipamentos pré-existentes com defeito. Qualquer atividade adicional fora deste escopo será objeto de orçamento complementar e aprovação prévia.',
    },
    generalNotesText:
      'Esta proposta contempla exclusivamente os itens descritos. Alterações de escopo, quantitativos, condições de campo ou solicitações adicionais poderão implicar revisão de preço e prazo, mediante aprovação formal. A execução será programada após o aceite e o atendimento das condições acordadas.',
    issuer: baseIssuer,
    closingMessage: 'Obrigado pela oportunidade. Será um prazer atender a sua empresa.',
    options: {
      includeCover: true,
      coverTheme: 'rsd-emergencia',
      includeMethodology: false,
      includeSolarAttachment: false,
      showAmountInWords: true,
    },
    solarAttachment: null,
  };
}

export function createProposalFromTemplate(
  templateKey: ProposalTemplateKey,
  issuerName = '',
  seqHint = 1,
  issuer?: IssuerCompanySnapshot | null
): ProposalDraft {
  const prefix = issuer?.proposalPrefix || 'WLC';
  const draft = buildBaseProposalFromTemplate(templateKey, issuerName, seqHint, prefix);
  if (!issuer) {
    return {
      ...draft,
      issuerCompanyId: null,
      issuerSnapshot: null,
    };
  }

  const rebranded = rebrandDraftTexts(draft, WALCO_BASE_BRAND, issuer);
  return {
    ...rebranded,
    issuerCompanyId: issuer.id ?? null,
    issuerSnapshot: issuer,
    issuer: {
      ...rebranded.issuer,
      name: issuer.defaultSignerName?.trim() || rebranded.issuer.name,
      roleTitle: issuer.defaultSignerRole?.trim() || rebranded.issuer.roleTitle,
      registration:
        issuer.defaultSignerRegistration !== undefined
          ? issuer.defaultSignerRegistration.trim()
          : rebranded.issuer.registration,
      companyRegistration: issuer.cnpj?.trim() || rebranded.issuer.companyRegistration || '',
      companyAddress: issuer.address?.trim() || rebranded.issuer.companyAddress || '',
    },
  };
}

export function parseQuantityNumber(raw: string | number | undefined | null): number {
  if (typeof raw === 'number') {
    return Number.isFinite(raw) && raw > 0 ? raw : 0;
  }
  const text = String(raw ?? '').trim().replace(/\s+/g, '');
  if (!text) return 1;
  // Normaliza separador pt-BR (1.250,5 -> 1250.5) ou ponto simples (1.5 -> 1.5)
  const normalized =
    text.includes(',') && text.includes('.')
      ? text.replace(/\./g, '').replace(',', '.')
      : text.replace(',', '.');
  const match = /-?\d+(\.\d+)?/.exec(normalized);
  if (!match) return 1;
  const parsed = Number(match[0]);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

export function computeProposalTotals(draft: ProposalDraft): ProposalTotals {
  const pricedRows: ProposalPricedRow[] = [];

  if (draft.pricingMode === 'itemized') {
    for (const item of draft.scopeItems) {
      if (item.included) {
        pricedRows.push({
          description: item.description || 'Item incluído no escopo',
          quantity: 'Incluso',
          unitPriceBrl: 0,
          valueBrl: 0,
          note: item.notes,
        });
      } else {
        const qtyNum = parseQuantityNumber(item.quantity);
        const unitPrice = Math.max(0, Number(item.unitPriceBrl) || 0);
        const rowTotal = Math.round(qtyNum * unitPrice * 100) / 100;
        const qtyDisplay = item.unit.trim()
          ? `${item.quantity.trim() || '1'} ${item.unit.trim()}`
          : item.quantity.trim() || '1';
        pricedRows.push({
          description: item.description || 'Item de escopo',
          quantity: qtyDisplay,
          unitPriceBrl: unitPrice,
          valueBrl: rowTotal,
          note: item.notes,
        });
      }
    }
  } else {
    for (const inv of draft.investmentItems) {
      const value = Math.max(0, Number(inv.valueBrl) || 0);
      pricedRows.push({
        description: inv.description || 'Bloco de investimento',
        quantity: inv.quantity.trim() || '1',
        valueBrl: Math.round(value * 100) / 100,
      });
    }
  }

  const subtotalBrl =
    Math.round(pricedRows.reduce((acc, row) => acc + row.valueBrl, 0) * 100) / 100;
  const rawDiscount = Math.max(0, Number(draft.discountValue) || 0);
  const computedDiscount =
    draft.discountType === 'percent'
      ? Math.round(subtotalBrl * (Math.min(100, rawDiscount) / 100) * 100) / 100
      : rawDiscount;
  const discountBrl = Math.min(subtotalBrl, Math.max(0, computedDiscount));
  const totalBrl = Math.max(0, Math.round((subtotalBrl - discountBrl) * 100) / 100);

  return {
    subtotalBrl,
    discountBrl,
    totalBrl,
    itemCount: pricedRows.length,
    pricedRows,
  };
}

export function formatCurrencyBrl(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Number.isFinite(value) ? value : 0);
}

const UNITS_PT = ['', 'um', 'dois', 'três', 'quatro', 'cinco', 'seis', 'sete', 'oito', 'nove'];
const TEENS_PT = [
  'dez',
  'onze',
  'doze',
  'treze',
  'quatorze',
  'quinze',
  'dezesseis',
  'dezessete',
  'dezoito',
  'dezenove',
];
const TENS_PT = [
  '',
  '',
  'vinte',
  'trinta',
  'quarenta',
  'cinquenta',
  'sessenta',
  'setenta',
  'oitenta',
  'noventa',
];
const HUNDREDS_PT = [
  '',
  'cento',
  'duzentos',
  'trezentos',
  'quatrocentos',
  'quinhentos',
  'seiscentos',
  'setecentos',
  'oitocentos',
  'novecentos',
];

function groupToWordsPt(n: number): string {
  if (n <= 0) return '';
  if (n === 100) return 'cem';
  const c = Math.floor(n / 100);
  const rest = n % 100;
  const d = Math.floor(rest / 10);
  const u = rest % 10;

  const parts: string[] = [];
  if (c > 0) parts.push(HUNDREDS_PT[c]);
  if (rest >= 10 && rest <= 19) {
    parts.push(TEENS_PT[rest - 10]);
  } else {
    if (d > 0) parts.push(TENS_PT[d]);
    if (u > 0) parts.push(UNITS_PT[u]);
  }
  return parts.join(' e ');
}

function integerToWordsPt(intVal: number): string {
  if (intVal === 0) return 'zero';

  const scales: Array<{ singular: string; plural: string }> = [
    { singular: '', plural: '' },
    { singular: 'mil', plural: 'mil' },
    { singular: 'milhão', plural: 'milhões' },
    { singular: 'bilhão', plural: 'bilhões' },
  ];

  const groups: number[] = [];
  let remaining = Math.floor(intVal);
  while (remaining > 0) {
    groups.push(remaining % 1000);
    remaining = Math.floor(remaining / 1000);
  }

  const segments: Array<{ idx: number; val: number; text: string }> = [];
  for (let i = groups.length - 1; i >= 0; i--) {
    const val = groups[i];
    if (val === 0) continue;
    if (i === 1 && val === 1) {
      segments.push({ idx: i, val, text: 'mil' });
    } else if (i === 0) {
      segments.push({ idx: i, val, text: groupToWordsPt(val) });
    } else {
      const unitWord = val === 1 ? scales[i].singular : scales[i].plural;
      segments.push({ idx: i, val, text: `${groupToWordsPt(val)} ${unitWord}` });
    }
  }

  if (segments.length === 1) return segments[0].text;

  let result = '';
  for (let i = 0; i < segments.length; i++) {
    const seg = segments[i];
    if (i === 0) {
      result = seg.text;
      continue;
    }
    const isLast = i === segments.length - 1;
    const useE =
      isLast && (seg.idx === 0 ? seg.val < 100 || seg.val % 100 === 0 : true);
    result += useE ? ` e ${seg.text}` : `, ${seg.text}`;
  }
  return result;
}

export function numberToBrlWords(value: number): string {
  const safe = Math.max(0, Math.round((Number.isFinite(value) ? value : 0) * 100) / 100);
  const totalCents = Math.round(safe * 100);
  const intPart = Math.floor(totalCents / 100);
  const cents = totalCents % 100;

  if (totalCents === 0) {
    return 'zero real';
  }

  const parts: string[] = [];

  if (intPart > 0) {
    const intWords = integerToWordsPt(intPart);
    const exactMillionPlus = intPart >= 1_000_000 && intPart % 1_000_000 === 0;
    const currencyWord = exactMillionPlus
      ? 'de reais'
      : intPart === 1
        ? 'real'
        : 'reais';
    parts.push(`${intWords} ${currencyWord}`);
  }

  if (cents > 0) {
    const centWords = groupToWordsPt(cents);
    parts.push(`${centWords} ${cents === 1 ? 'centavo' : 'centavos'}`);
  }

  return parts.join(' e ');
}

export function buildProposalWhatsappSummary(draft: ProposalDraft): string {
  const totals = computeProposalTotals(draft);
  const scopePreview = draft.scopeItems
    .slice(0, 6)
    .map((item, index) => {
      const qtyLabel = item.included
        ? 'Incluso'
        : `${item.quantity || '1'}${item.unit ? ` ${item.unit}` : ''}`;
      return `  ${String(index + 1).padStart(2, '0')}. ${item.description} (${qtyLabel})`;
    })
    .join('\n');

  const extraCount = draft.scopeItems.length > 6 ? `\n  ... e mais ${draft.scopeItems.length - 6} item(ns).` : '';

  const brandName = draft.issuerSnapshot?.brandName || COMPANY_CONFIG.brandName;
  const legalName = draft.issuerSnapshot?.legalName || COMPANY_CONFIG.commercialIdentity;
  const phone = draft.issuerSnapshot?.phoneDisplay ?? COMPANY_CONFIG.contact.phoneDisplay;
  const website = draft.issuerSnapshot?.websiteUrl ?? COMPANY_CONFIG.websiteUrl;
  const emissionContact = [draft.issuer.name || brandName, phone].filter(Boolean).join(' | ');

  const lines = [
    `*PROPOSTA COMERCIAL — ${legalName.toUpperCase()}*`,
    `Proposta Nº: *${draft.proposalNumber}* | Validade: *${formatIsoDateBr(draft.validUntil)}*`,
    `Cliente: *${draft.client.name || 'A informar'}*${draft.client.contactName ? ` (Resp.: ${draft.client.contactName})` : ''}`,
    `Objeto: *${draft.title}*`,
    '',
    '*Principais itens do escopo:*',
    scopePreview + extraCount,
    '',
    `*Investimento Total:* *${formatCurrencyBrl(totals.totalBrl)}*`,
    `_(${numberToBrlWords(totals.totalBrl)})_`,
    `Prazo estimado: ${draft.execution.estimatedTerm}`,
    `Condição de pagamento: ${draft.payment.condition}`,
    '',
    `Emissão: ${emissionContact}`,
    ...(website ? [website] : []),
  ];

  return lines.join('\n');
}
