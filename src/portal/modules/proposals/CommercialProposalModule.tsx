import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Building2,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Columns3,
  Download,
  Eye,
  EyeOff,
  FileText,
  FileUp,
  Kanban,
  Layers,
  LayoutGrid,
  List,
  Loader2,
  MessageSquareShare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Sparkles,
  StretchHorizontal,
  Sun,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { ConfirmDialogModal } from '../../components/ConfirmDialogModal';
import { useAuth } from '../../context/AuthContext';
import {
  getDefaultIssuer,
  listIssuerCompanies,
  recordToSnapshot,
  WALCO_DEFAULT_ISSUER,
} from '../../shared/issuerCompaniesService';
import { rebrandDraftTexts, swapProposalNumberPrefix } from './issuerBranding';
import {
  CUSTOM_CITY_KEY,
  findBestMatchingCityKey,
  SOLAR_CITIES,
  SOLAR_ORIENTATIONS,
  type SolarOrientation,
} from '../solar-calculator/solarCities';
import { calculateSolarEstimate } from '../solar-calculator/solarMath';
import {
  calculateSolarPayback,
  DEFAULT_PAYBACK_CONFIG,
  type PaybackConfig,
} from '../solar-calculator/solarPaybackMath';
import {
  listSolarSimulations,
  saveSolarSimulation,
  type SolarSimulationRecord,
} from '../solar-calculator/solarSimulationsService';
import { parseEnergyBillFile, type ParsedEnergyBill } from './billParserService';
import { CostEngineeringPanel } from './costEngineering/CostEngineeringPanel';
import { computeCostSheetTotals, kwpFromSheet } from './costEngineering/costMath';
import { loadProposalCostSheet } from './costEngineering/costSheetService';
import { KanbanStagesManagerModal } from './KanbanStagesManagerModal';
import {
  calculateAutoSolarBudget,
  CONNECTION_PHASE_LABELS,
  type ConnectionPhase,
} from './proposalAutoSizing';
import { ProposalCardModal } from './ProposalCardModal';
import {
  ProposalKanbanBoard,
  ProposalListView,
  type KanbanBoardLayout,
  type QuickAddCardPayload,
} from './ProposalKanbanBoard';
import { exportCommercialProposalPdf } from './proposalPdfExporter';
import {
  DEFAULT_SOLAR_PRICING_CONFIG,
  loadSolarPricingConfig,
  readLocalSolarPricingConfig,
  saveSolarPricingConfig,
  type SolarPricingConfig,
} from './proposalPricingService';
import {
  allocateProposalNumber,
  createQuickProposalCard,
  deleteCommercialProposal,
  duplicateCommercialProposal,
  listCommercialProposals,
  listKanbanStages,
  listPortalClients,
  listProposalAssignees,
  mergeDraftPayload,
  saveCommercialProposal,
  updateProposalCardMeta,
} from './proposalsService';
import {
  addDaysIso,
  buildProposalWhatsappSummary,
  computeProposalTotals,
  createProposalFromTemplate,
  DEFAULT_KANBAN_STAGES,
  DEFAULT_PROPOSAL_VALIDITY_DAYS,
  formatCurrencyBrl,
  formatIsoDateBr,
  getCoverThemesForCategory,
  getDefaultCoverThemeForCategory,
  getStageBadgeClass,
  getStageLabel,
  numberToBrlWords,
  PROPOSAL_CATEGORY_LABELS,
} from './proposalTemplates';
import type {
  IssuerCompanyRecord,
  IssuerCompanySnapshot,
  KanbanStageRecord,
  ProposalActivityNote,
  ProposalAssigneeOption,
  ProposalCategory,
  ProposalChecklistItem,
  ProposalDraft,
  ProposalScopeItem,
  ProposalStatus,
  ProposalTemplateKey,
  SavedCommercialProposal,
} from './proposalTypes';

const DRAFT_STORAGE_KEY = 'walco_commercial_proposal_draft_v1';
const VIEW_STORAGE_KEY = 'walco_commercial_proposal_view_v1';
const BOARD_LAYOUT_STORAGE_KEY = 'walco_proposals_board_layout_v1';
const STAGE_PHASE_STORAGE_KEY = 'walco_proposals_stage_phase_v1';

type ModuleViewMode = 'board' | 'list' | 'editor';
type EditorStep = 0 | 1 | 2 | 3 | 4 | 5;
type StagePhaseFilter = 'all' | 'comercial' | 'operacional';

const COMERCIAL_STAGE_SLUGS = new Set([
  'cliente_novo',
  'em_orcamento',
  'orcamento_feito',
  'orcamento_enviado',
  'fechado',
  'perdido',
]);

const OPERATIONAL_STAGE_SLUGS = new Set([
  'fechado',
  'faturamento',
  'em_projeto',
  'em_transporte',
  'em_instalacao',
  'homologacao',
]);

function matchesStagePhase(stage: KanbanStageRecord, phase: StagePhaseFilter): boolean {
  if (phase === 'all') return true;
  if (phase === 'comercial') {
    return COMERCIAL_STAGE_SLUGS.has(stage.slug) || stage.is_loss_stage || stage.sort_order <= 45;
  }
  return (
    OPERATIONAL_STAGE_SLUGS.has(stage.slug) ||
    (!stage.is_loss_stage && !COMERCIAL_STAGE_SLUGS.has(stage.slug) && stage.sort_order >= 50)
  );
}

const EDITOR_STEPS: Array<{ step: EditorStep; title: string; short: string; internal?: boolean }> = [
  { step: 0, title: '0. Engenharia de Custos (Interno)', short: 'Custos (Interno)', internal: true },
  { step: 1, title: '1. Cliente & Capa', short: 'Cliente & Capa' },
  { step: 2, title: '2. Escopo & Prazo', short: 'Escopo & Prazo' },
  { step: 3, title: '3. Investimento & Pagamento', short: 'Investimento' },
  { step: 4, title: '4. Garantia & Termos', short: 'Termos' },
  { step: 5, title: '5. Geração & Payback', short: 'Geração & Payback' },
];

const QUICK_TEMPLATE_BUTTONS: Array<{ key: ProposalTemplateKey; label: string }> = [
  { key: 'servicos_eletricos', label: 'Serviços Elétricos' },
  { key: 'adequacao_rsd', label: 'Adequação RSD' },
  { key: 'solar_bess', label: 'Usina Solar FV / BESS' },
  { key: 'projetos_laudos', label: 'Projetos Elétricos & Laudos' },
  { key: 'infraestrutura', label: 'Infraestrutura & Subestações' },
];

function readInitialDraft(issuerName: string): ProposalDraft {
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw) as ProposalDraft;
      if (parsed && typeof parsed === 'object' && Array.isArray(parsed.scopeItems)) {
        const category = parsed.category || 'adequacao_rsd';
        const validKeys = getCoverThemesForCategory(category).map((c) => c.key);
        const safeTheme = validKeys.includes(parsed.options?.coverTheme)
          ? parsed.options.coverTheme
          : getDefaultCoverThemeForCategory(category);
        const migratedValidUntil =
          !parsed.id &&
          parsed.issueDate &&
          parsed.validUntil === addDaysIso(parsed.issueDate, 15)
            ? addDaysIso(parsed.issueDate, DEFAULT_PROPOSAL_VALIDITY_DAYS)
            : parsed.validUntil;
        return {
          ...parsed,
          validUntil: migratedValidUntil,
          category,
          options: {
            ...parsed.options,
            coverTheme: safeTheme,
          },
        };
      }
    }
  } catch {
    // Ignora falha no sessionStorage
  }
  return createProposalFromTemplate('adequacao_rsd', issuerName);
}

function parseFlexibleDecimal(raw: string): number {
  const clean = raw.replace(/\s+/g, '').replace(/[^0-9.,]/g, '');
  if (!clean) return 0;
  let normalized = clean;
  if (clean.includes(',') && clean.includes('.')) {
    normalized = clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes(',')) {
    normalized = clean.replace(',', '.');
  }
  const parsed = Number(normalized);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
}

function formatDecimalInputValue(num: number): string {
  return Number.isFinite(num) && num > 0 ? String(num).replace('.', ',') : '';
}

function DecimalValueInput({
  value,
  onChange,
  disabled = false,
  placeholder,
  className,
}: {
  value: number;
  onChange: (num: number) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [rawText, setRawText] = useState<string>(() => formatDecimalInputValue(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setRawText(formatDecimalInputValue(value));
    }
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      placeholder={placeholder}
      value={disabled ? '' : rawText}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9.,]/g, '');
        setRawText(cleaned);
        onChange(parseFlexibleDecimal(cleaned));
      }}
      onBlur={() => {
        focusedRef.current = false;
        const num = parseFlexibleDecimal(rawText);
        setRawText(formatDecimalInputValue(num));
      }}
      className={className}
    />
  );
}

function readInitialViewMode(): ModuleViewMode {
  try {
    const raw = window.sessionStorage.getItem(VIEW_STORAGE_KEY);
    if (raw === 'board' || raw === 'list' || raw === 'editor') return raw;
  } catch {
    // noop
  }
  return 'board';
}

function readInitialBoardLayout(): KanbanBoardLayout {
  try {
    const raw = window.sessionStorage.getItem(BOARD_LAYOUT_STORAGE_KEY);
    if (raw === 'horizontal' || raw === 'grid') return raw;
  } catch {
    // noop
  }
  return 'horizontal';
}

function readInitialStagePhase(): StagePhaseFilter {
  try {
    const raw = window.sessionStorage.getItem(STAGE_PHASE_STORAGE_KEY);
    if (raw === 'all' || raw === 'comercial' || raw === 'operacional') return raw;
  } catch {
    // noop
  }
  return 'all';
}

function parseTiltDegrees(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return 15;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 15;
}

function makeItemId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function CommercialProposalModule() {
  const { profile, canAccessModule } = useAuth();
  const isClient = profile?.role === 'cliente';
  const canEdit = canAccessModule('propostas', 'edit') && !isClient;
  const isAdmin = profile?.role === 'admin';

  const [viewMode, setViewMode] = useState<ModuleViewMode>(() =>
    isClient ? 'list' : readInitialViewMode()
  );
  const [editorStep, setEditorStep] = useState<EditorStep>(1);
  const [editorSessionKey, setEditorSessionKey] = useState(0);
  const [boardLayout, setBoardLayout] = useState<KanbanBoardLayout>(() => readInitialBoardLayout());
  const [stagePhaseFilter, setStagePhaseFilter] = useState<StagePhaseFilter>(() =>
    readInitialStagePhase()
  );
  const [hideEmptyStages, setHideEmptyStages] = useState(false);

  const [draft, setDraft] = useState<ProposalDraft>(() =>
    readInitialDraft(profile?.full_name ?? '')
  );

  useEffect(() => {
    try {
      window.sessionStorage.setItem(VIEW_STORAGE_KEY, viewMode);
    } catch {
      // noop
    }
  }, [viewMode]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(BOARD_LAYOUT_STORAGE_KEY, boardLayout);
    } catch {
      // noop
    }
  }, [boardLayout]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(STAGE_PHASE_STORAGE_KEY, stagePhaseFilter);
    } catch {
      // noop
    }
  }, [stagePhaseFilter]);

  useEffect(() => {
    if (profile?.full_name && !draft.issuer.name.trim()) {
      setDraft((prev) => ({
        ...prev,
        issuer: { ...prev.issuer, name: profile.full_name },
      }));
    }
  }, [profile?.full_name, draft.issuer.name]);

  useEffect(() => {
    try {
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // noop
    }
  }, [draft]);

  // Estado do Kanban Trello & Filtros
  const [stages, setStages] = useState<KanbanStageRecord[]>(DEFAULT_KANBAN_STAGES);
  const [issuers, setIssuers] = useState<IssuerCompanyRecord[]>([]);
  const [assignees, setAssignees] = useState<ProposalAssigneeOption[]>([]);
  const [portalClients, setPortalClients] = useState<
    Array<{ id: string; full_name: string; email: string }>
  >([]);
  const [proposalToDelete, setProposalToDelete] = useState<SavedCommercialProposal | null>(null);
  const [deletingProposal, setDeletingProposal] = useState(false);
  const [history, setHistory] = useState<SavedCommercialProposal[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);

  const [historySearch, setHistorySearch] = useState('');
  const [assigneeFilter, setAssigneeFilter] = useState<'all' | 'mine' | string>('all');
  const [categoryFilter, setCategoryFilter] = useState<'all' | ProposalCategory>('all');
  const [issuerFilter, setIssuerFilter] = useState<'all' | string>('all');

  const [selectedCardId, setSelectedCardId] = useState<string | null>(null);
  const [stagesModalOpen, setStagesModalOpen] = useState(false);

  // Confirmação de motivo de perda ao mover para coluna de perda
  const [pendingLossMove, setPendingLossMove] = useState<{
    record: SavedCommercialProposal;
    targetSlug: string;
    reason: string;
  } | null>(null);
  const [savingLossMove, setSavingLossMove] = useState(false);

  // Simulações & Anexo Técnico
  const [solarSims, setSolarSims] = useState<SolarSimulationRecord[]>([]);
  const [annexMode, setAnnexMode] = useState<'saved' | 'quick'>('quick');
  const [quickDcKwp, setQuickDcKwp] = useState('');
  const [quickAcKw, setQuickAcKw] = useState('');
  const [quickCityKey, setQuickCityKey] = useState(SOLAR_CITIES[0].key);
  const [quickCustomHsp, setQuickCustomHsp] = useState('5.40');
  const [quickOrientation, setQuickOrientation] = useState<SolarOrientation>('norte');
  const [quickTiltDegrees, setQuickTiltDegrees] = useState('15');
  const [quickPrPercent, setQuickPrPercent] = useState('79');
  const [quickTariffBrl, setQuickTariffBrl] = useState('1.10');
  const [savingQuickAnnex, setSavingQuickAnnex] = useState(false);

  // Assistente Inteligente Solar
  const [assistantOpen, setAssistantOpen] = useState(false);
  const [autoConsumptionKwh, setAutoConsumptionKwh] = useState('');
  const [autoPhase, setAutoPhase] = useState<ConnectionPhase>('bifasico');
  const [autoSubtractAvailability, setAutoSubtractAvailability] = useState(true);
  const [autoCityKey, setAutoCityKey] = useState(SOLAR_CITIES[0].key);
  const [autoOrientation, setAutoOrientation] = useState<SolarOrientation>('norte');
  const [autoTiltDegrees, setAutoTiltDegrees] = useState('15');
  const [autoTariffBrl, setAutoTariffBrl] = useState('1.10');
  const [applyingAutoBudget, setApplyingAutoBudget] = useState(false);

  const [pricingConfig, setPricingConfig] = useState<SolarPricingConfig>(() =>
    readLocalSolarPricingConfig()
  );
  const [pricingModalOpen, setPricingModalOpen] = useState(false);
  const [pricingDraft, setPricingDraft] = useState<SolarPricingConfig>(() =>
    readLocalSolarPricingConfig()
  );
  const [savingPricing, setSavingPricing] = useState(false);

  const billFileInputRef = useRef<HTMLInputElement | null>(null);
  const allocatedNumbersRef = useRef<Set<string>>(new Set());
  const draftRequestSeqRef = useRef(0);
  const [parsingBill, setParsingBill] = useState(false);
  const [billParseError, setBillParseError] = useState<string | null>(null);
  const [parsedBill, setParsedBill] = useState<ParsedEnergyBill | null>(null);
  const [confirmReplaceWithBill, setConfirmReplaceWithBill] = useState<boolean | null>(null);

  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  // Auto-oculta notificações após 15 segundos
  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 15_000);
    return () => window.clearTimeout(timer);
  }, [toast]);

  // Rola suavemente para o topo ao trocar de etapa no editor
  useEffect(() => {
    if (viewMode === 'editor') {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, [editorStep, viewMode]);

  // Garante modo somente lista para clientes ou usuários sem permissão de edição no editor
  useEffect(() => {
    if (isClient && viewMode !== 'list') {
      setViewMode('list');
    } else if (!canEdit && viewMode === 'editor') {
      setViewMode('list');
    }
  }, [isClient, canEdit, viewMode]);

  const loadStages = useCallback(async () => {
    const { data } = await listKanbanStages();
    setStages(data);
  }, []);

  const loadHistory = useCallback(async () => {
    setHistoryLoading(true);
    setHistoryError(null);
    const { data, error } = await listCommercialProposals();
    if (error) {
      setHistoryError(error);
    }
    setHistory(data);
    setHistoryLoading(false);
  }, []);

  const defaultIssuer = useMemo(() => getDefaultIssuer(issuers), [issuers]);

  const activeIssuerSnapshot = useMemo<IssuerCompanySnapshot>(() => {
    if (draft.issuerSnapshot) return draft.issuerSnapshot;
    const matched = draft.issuerCompanyId
      ? issuers.find((c) => c.id === draft.issuerCompanyId)
      : defaultIssuer;
    return matched ? recordToSnapshot(matched) : WALCO_DEFAULT_ISSUER;
  }, [draft.issuerSnapshot, draft.issuerCompanyId, issuers, defaultIssuer]);

  useEffect(() => {
    void loadStages();
    void loadHistory();
    void listIssuerCompanies().then(({ data }) => {
      setIssuers(data);
      const def = getDefaultIssuer(data);
      if (def) {
        const snap = recordToSnapshot(def);
        setDraft((prev) => {
          if (prev.id || prev.issuerCompanyId || prev.issuerSnapshot) return prev;
          return {
            ...prev,
            issuerCompanyId: snap.id,
            issuerSnapshot: snap,
            issuer: {
              ...prev.issuer,
              name: snap.defaultSignerName?.trim() || prev.issuer.name,
              roleTitle: snap.defaultSignerRole?.trim() || prev.issuer.roleTitle,
              registration:
                snap.defaultSignerRegistration !== undefined &&
                !prev.issuer.registration.trim()
                  ? snap.defaultSignerRegistration.trim()
                  : prev.issuer.registration,
              companyRegistration: prev.issuer.companyRegistration || snap.cnpj || '',
              companyAddress: prev.issuer.companyAddress || snap.address || '',
            },
          };
        });
      }
    });
    void listProposalAssignees().then(({ data }) => setAssignees(data));
    if (canEdit) {
      void listPortalClients().then(({ data }) => setPortalClients(data));
    }
    void listSolarSimulations(false).then(({ data }) => setSolarSims(data));
    void loadSolarPricingConfig().then(({ config }) => {
      setPricingConfig(config);
      setPricingDraft(config);
    });
  }, [loadStages, loadHistory, canEdit]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((item) => {
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;
      if (issuerFilter !== 'all' && item.issuer_company_id !== issuerFilter) return false;
      if (assigneeFilter === 'mine' && profile?.id) {
        if (item.assigned_to !== profile.id && item.user_id !== profile.id) return false;
      } else if (assigneeFilter !== 'all' && assigneeFilter !== 'mine') {
        if (item.assigned_to !== assigneeFilter) return false;
      }
      if (!q) return true;
      return (
        item.proposal_number.toLowerCase().includes(q) ||
        item.client_name.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q)
      );
    });
  }, [history, historySearch, categoryFilter, issuerFilter, assigneeFilter, profile?.id]);

  const selectedCard = useMemo(
    () => (selectedCardId ? history.find((h) => h.id === selectedCardId) ?? null : null),
    [history, selectedCardId]
  );

  const displayedStages = useMemo(() => {
    const matched = stages.filter((st) => matchesStagePhase(st, stagePhaseFilter));
    return matched.length > 0 ? matched : stages;
  }, [stages, stagePhaseFilter]);

  const comercialCardCount = useMemo(() => {
    const slugs = new Set(
      stages.filter((st) => matchesStagePhase(st, 'comercial')).map((st) => st.slug)
    );
    return filteredHistory.filter((item) => slugs.has(item.status)).length;
  }, [stages, filteredHistory]);

  const operationalCardCount = useMemo(() => {
    const slugs = new Set(
      stages.filter((st) => matchesStagePhase(st, 'operacional')).map((st) => st.slug)
    );
    return filteredHistory.filter((item) => slugs.has(item.status)).length;
  }, [stages, filteredHistory]);

  const quickHsp = useMemo(() => {
    if (quickCityKey === CUSTOM_CITY_KEY) {
      return Number(quickCustomHsp.replace(',', '.')) || 0;
    }
    return SOLAR_CITIES.find((c) => c.key === quickCityKey)?.hsp ?? SOLAR_CITIES[0].hsp;
  }, [quickCityKey, quickCustomHsp]);

  const quickCityLabel = useMemo(() => {
    if (quickCityKey === CUSTOM_CITY_KEY) {
      return `Personalizado (${quickHsp.toFixed(2).replace('.', ',')} HSP)`;
    }
    return SOLAR_CITIES.find((c) => c.key === quickCityKey)?.label ?? SOLAR_CITIES[0].label;
  }, [quickCityKey, quickHsp]);

  const quickSolarPreview = useMemo(() => {
    return calculateSolarEstimate({
      dcPowerKwp: Number(quickDcKwp.replace(',', '.')) || 0,
      acPowerKw: Number(quickAcKw.replace(',', '.')) || 0,
      hsp: quickHsp,
      prPercent: Number(quickPrPercent.replace(',', '.')) || 79,
      tariffBrl: Number(quickTariffBrl.replace(',', '.')) || 1.1,
      cityKey: quickCityKey,
      orientation: quickOrientation,
      tiltDegrees: parseTiltDegrees(quickTiltDegrees),
    });
  }, [
    quickDcKwp,
    quickAcKw,
    quickHsp,
    quickPrPercent,
    quickTariffBrl,
    quickCityKey,
    quickOrientation,
    quickTiltDegrees,
  ]);

  const autoBudgetPreview = useMemo(() => {
    return calculateAutoSolarBudget({
      monthlyConsumptionKwh: Number(autoConsumptionKwh.replace(',', '.')) || 0,
      connectionPhase: autoPhase,
      subtractAvailabilityCost: autoSubtractAvailability,
      cityKey: autoCityKey,
      orientation: autoOrientation,
      tiltDegrees: parseTiltDegrees(autoTiltDegrees),
      prPercent: 79,
      tariffBrl: Number(autoTariffBrl.replace(',', '.')) || 1.1,
      pricing: pricingConfig,
    });
  }, [
    autoConsumptionKwh,
    autoPhase,
    autoSubtractAvailability,
    autoCityKey,
    autoOrientation,
    autoTiltDegrees,
    autoTariffBrl,
    pricingConfig,
  ]);

  const categoryCoverOptions = useMemo(
    () => getCoverThemesForCategory(draft.category),
    [draft.category]
  );

  const totals = useMemo(() => computeProposalTotals(draft), [draft]);
  const amountInWords = useMemo(() => numberToBrlWords(totals.totalBrl), [totals.totalBrl]);

  const resolvedPaybackConfig = useMemo(
    () => ({
      ...DEFAULT_PAYBACK_CONFIG,
      ...(draft.paybackConfig ?? {}),
    }),
    [draft.paybackConfig]
  );

  const paybackPreview = useMemo(() => {
    if (draft.category !== 'solar_bess' || !draft.solarAttachment || totals.totalBrl <= 0) {
      return null;
    }
    return calculateSolarPayback({
      investmentBrl: totals.totalBrl,
      year1AnnualKwh: draft.solarAttachment.annualKwh,
      tariffBrl: draft.solarAttachment.tariffBrl,
      config: resolvedPaybackConfig,
    });
  }, [draft.category, draft.solarAttachment, totals.totalBrl, resolvedPaybackConfig]);

  const updatePaybackConfig = (patch: Partial<PaybackConfig>) => {
    setDraft((prev) => ({
      ...prev,
      paybackConfig: {
        ...DEFAULT_PAYBACK_CONFIG,
        ...(prev.paybackConfig ?? {}),
        ...patch,
      },
    }));
  };

  // ---------------------------------------------------------------------------
  // AÇÕES DO QUADRO TRELLO
  // ---------------------------------------------------------------------------
  const executeMoveStage = async (
    record: SavedCommercialProposal,
    targetSlug: ProposalStatus,
    lossReason?: string
  ) => {
    const fromTitle = getStageLabel(record.status, stages);
    const toTitle = getStageLabel(targetSlug, stages);
    const changeNote: ProposalActivityNote = {
      id: makeItemId('log'),
      authorId: profile?.id ?? '',
      authorName: profile?.full_name || 'Sistema',
      text: lossReason?.trim()
        ? `Movido de "${fromTitle}" para "${toTitle}". Motivo: ${lossReason.trim()}`
        : `Movido de "${fromTitle}" para "${toTitle}".`,
      createdAt: new Date().toISOString(),
      kind: 'stage_change',
    };
    const nextNotes = [changeNote, ...record.activity_notes];

    // Atualização otimista
    setHistory((prev) =>
      prev.map((item) =>
        item.id === record.id
          ? {
              ...item,
              status: targetSlug,
              loss_reason:
                lossReason !== undefined ? lossReason.trim() || null : item.loss_reason,
              activity_notes: nextNotes,
            }
          : item
      )
    );

    const { error } = await updateProposalCardMeta(record.id, {
      status: targetSlug,
      ...(lossReason !== undefined ? { loss_reason: lossReason.trim() || null } : {}),
      activity_notes: nextNotes,
    });

    if (error) {
      setToast({ type: 'err', text: `Erro ao mover cartão: ${error}` });
      await loadHistory();
      return;
    }

    if (draft.id === record.id) {
      setDraft((prev) => ({
        ...prev,
        status: targetSlug,
        lossReason: lossReason !== undefined ? lossReason.trim() || null : prev.lossReason,
      }));
    }
  };

  const handleMoveCardStage = (record: SavedCommercialProposal, targetSlug: ProposalStatus) => {
    if (!canEdit || record.status === targetSlug) return;
    const targetStage = stages.find((s) => s.slug === targetSlug);
    if (targetStage?.is_loss_stage) {
      setPendingLossMove({
        record,
        targetSlug,
        reason: record.loss_reason ?? '',
      });
      return;
    }
    void executeMoveStage(record, targetSlug);
  };

  const handleConfirmLossMove = async () => {
    if (!pendingLossMove) return;
    setSavingLossMove(true);
    await executeMoveStage(
      pendingLossMove.record,
      pendingLossMove.targetSlug,
      pendingLossMove.reason
    );
    setSavingLossMove(false);
    setPendingLossMove(null);
  };

  const handleQuickCreateCard = async (payload: QuickAddCardPayload): Promise<boolean> => {
    if (!canEdit || !profile) return false;
    const issuerRec = payload.issuerCompanyId
      ? issuers.find((c) => c.id === payload.issuerCompanyId) ?? defaultIssuer
      : defaultIssuer;
    const issuerSnapshot = issuerRec ? recordToSnapshot(issuerRec) : null;
    const { item, error } = await createQuickProposalCard({
      userId: profile.id,
      stageSlug: payload.stageSlug,
      clientName: payload.clientName,
      clientPhone: payload.clientPhone,
      category: payload.category,
      assignedTo: payload.assignedTo,
      initialNote: payload.initialNote,
      authorName: profile.full_name,
      seqHint: history.length + 1,
      issuer: issuerSnapshot,
    });
    if (error || !item) {
      setToast({ type: 'err', text: `Erro ao criar cartão: ${error ?? 'falha'}` });
      return false;
    }
    setHistory((prev) => [item, ...prev]);
    setToast({
      type: 'ok',
      text: `Cartão "${item.client_name}" criado em ${getStageLabel(item.status, stages)}.`,
    });
    return true;
  };

  const handleUpdateCardMeta = async (
    id: string,
    patch: {
      assigned_to?: string | null;
      loss_reason?: string | null;
      checklist?: ProposalChecklistItem[];
      activity_notes?: ProposalActivityNote[];
    }
  ) => {
    setHistory((prev) =>
      prev.map((item) => (item.id === id ? { ...item, ...patch } : item))
    );
    const { error } = await updateProposalCardMeta(id, patch);
    if (error) {
      setToast({ type: 'err', text: `Erro ao atualizar cartão: ${error}` });
      await loadHistory();
      return;
    }
    if (draft.id === id && patch.assigned_to !== undefined) {
      setDraft((prev) => ({ ...prev, assignedTo: patch.assigned_to }));
    }
  };

  // ---------------------------------------------------------------------------
  // EDITOR DE PROPOSTAS (5 ETAPAS)
  // ---------------------------------------------------------------------------
  const handleCategoryChange = (nextCategory: ProposalCategory) => {
    const validThemes = getCoverThemesForCategory(nextCategory).map((t) => t.key);
    setDraft((prev) => ({
      ...prev,
      category: nextCategory,
      options: {
        ...prev.options,
        coverTheme: validThemes.includes(prev.options.coverTheme)
          ? prev.options.coverTheme
          : getDefaultCoverThemeForCategory(nextCategory),
      },
    }));
  };

  const handleChangeIssuer = (targetId: string) => {
    const rec = issuers.find((c) => c.id === targetId);
    if (!rec) return;
    const from = draft.issuerSnapshot ?? WALCO_DEFAULT_ISSUER;
    const to = recordToSnapshot(rec);
    const isNewDraft = !draft.id;
    setDraft((prev) => ({
      ...rebrandDraftTexts(prev, from, to),
      proposalNumber: swapProposalNumberPrefix(
        prev.proposalNumber,
        from.proposalPrefix,
        to.proposalPrefix
      ),
      issuerCompanyId: to.id,
      issuerSnapshot: to,
      issuer: {
        name: to.defaultSignerName?.trim() || '',
        roleTitle: to.defaultSignerRole?.trim() || '',
        registration: to.defaultSignerRegistration?.trim() || '',
        companyRegistration: to.cnpj?.trim() || '',
        companyAddress: to.address?.trim() || '',
      },
    }));
    if (isNewDraft && to.id) {
      void allocateProposalNumber(to.id).then(({ proposalNumber }) => {
        if (!proposalNumber) return;
        allocatedNumbersRef.current.add(proposalNumber);
        setDraft((prev) =>
          !prev.id && prev.issuerCompanyId === to.id ? { ...prev, proposalNumber } : prev
        );
      });
    }
    setToast({
      type: 'ok',
      text: `Empresa emissora alterada para "${rec.brand_name}". Textos, assinatura, capa e numeração atualizados.`,
    });
  };

  const handleApplyTemplate = (key: ProposalTemplateKey) => {
    const fresh = createProposalFromTemplate(
      key,
      profile?.full_name ?? draft.issuer.name,
      history.length + 1,
      activeIssuerSnapshot
    );
    const hasCostSheet = Boolean(draft.costSheet);
    const hasSyncedBudget = hasCostSheet && computeProposalTotals(draft).totalBrl > 0;

    setDraft((prev) => ({
      ...fresh,
      id: prev.id,
      status: prev.id ? prev.status : 'em_orcamento',
      assignedTo: prev.assignedTo ?? profile?.id ?? null,
      clientUserId: prev.clientUserId,
      proposalNumber: prev.proposalNumber || fresh.proposalNumber,
      issuerCompanyId: prev.issuerCompanyId ?? fresh.issuerCompanyId,
      issuerSnapshot: prev.issuerSnapshot ?? fresh.issuerSnapshot,
      client: prev.client.name.trim() ? { ...prev.client } : fresh.client,
      costSheet: prev.costSheet ?? null,
      pricingMode: hasSyncedBudget ? prev.pricingMode : fresh.pricingMode,
      scopeItems: hasSyncedBudget ? prev.scopeItems : fresh.scopeItems,
      investmentItems: hasSyncedBudget ? prev.investmentItems : fresh.investmentItems,
      solarAttachment: prev.solarAttachment ?? fresh.solarAttachment,
    }));
    setToast({
      type: 'ok',
      text: hasCostSheet
        ? `Modelo "${PROPOSAL_CATEGORY_LABELS[fresh.category]}" aplicado preservando sua planilha da Etapa 0.`
        : `Modelo "${PROPOSAL_CATEGORY_LABELS[fresh.category]}" carregado com capas exclusivas da categoria.`,
    });
  };

  const resetAuxEditorStates = () => {
    setQuickDcKwp('');
    setQuickAcKw('');
    setQuickCityKey(SOLAR_CITIES[0].key);
    setQuickCustomHsp('5.40');
    setQuickOrientation('norte');
    setQuickTiltDegrees('15');
    setQuickPrPercent('79');
    setQuickTariffBrl('1.10');
    setAnnexMode('quick');

    setAutoConsumptionKwh('');
    setAutoPhase('bifasico');
    setAutoSubtractAvailability(true);
    setAutoCityKey(SOLAR_CITIES[0].key);
    setAutoOrientation('norte');
    setAutoTiltDegrees('15');
    setAutoTariffBrl('1.10');
    setAssistantOpen(false);

    setParsedBill(null);
    setBillParseError(null);
    setConfirmReplaceWithBill(null);
    setSelectedCardId(null);
    setToast(null);
  };

  const handleStartNewProposalEditor = () => {
    if (!canEdit) return;
    try {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // noop
    }

    resetAuxEditorStates();
    const reqSeq = ++draftRequestSeqRef.current;
    setEditorSessionKey((k) => k + 1);

    const defaultSnap = defaultIssuer ? recordToSnapshot(defaultIssuer) : WALCO_DEFAULT_ISSUER;
    const base = createProposalFromTemplate(
      'adequacao_rsd',
      profile?.full_name ?? '',
      history.length + 1,
      defaultSnap
    );
    const fresh: ProposalDraft = {
      ...base,
      id: undefined,
      title: '',
      subtitle: '',
      client: {
        name: '',
        contactName: '',
        document: '',
        phone: '',
        email: '',
        address: '',
      },
      scopeItems: [],
      investmentItems: [],
      discountValue: 0,
      costSheet: undefined,
      solarAttachment: null,
      paybackConfig: undefined,
      status: 'em_orcamento',
      assignedTo: profile?.id ?? null,
    };
    setDraft(fresh);
    setEditorStep(1);
    setViewMode('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });

    void allocateProposalNumber(defaultSnap.id).then(({ proposalNumber }) => {
      if (!proposalNumber || draftRequestSeqRef.current !== reqSeq) return;
      allocatedNumbersRef.current.add(proposalNumber);
      setDraft((prev) => (!prev.id ? { ...prev, proposalNumber } : prev));
    });
  };

  const handleLoadRecordInEditor = (record: SavedCommercialProposal) => {
    if (!canEdit) {
      setSelectedCardId(record.id);
      return;
    }
    resetAuxEditorStates();
    const reqSeq = ++draftRequestSeqRef.current;
    setEditorSessionKey((k) => k + 1);
    setDraft(mergeDraftPayload(record));
    setSelectedCardId(null);
    setEditorStep(1);
    setViewMode('editor');
    window.scrollTo({ top: 0, behavior: 'smooth' });
    void loadProposalCostSheet(record.id).then(({ sheet }) => {
      if (!sheet || draftRequestSeqRef.current !== reqSeq) return;
      setDraft((prev) => (prev.id === record.id ? { ...prev, costSheet: sheet } : prev));
    });
  };

  const handleAddScopeItem = (included: boolean) => {
    const newItem: ProposalScopeItem = {
      id: makeItemId('sc'),
      description: included ? 'Instalação / Documentação Técnica / Comissionamento' : '',
      unit: included ? 'serv' : 'un',
      quantity: '1',
      included,
      unitPriceBrl: 0,
      notes: '',
    };
    setDraft((prev) => ({ ...prev, scopeItems: [...prev.scopeItems, newItem] }));
  };

  const handleMoveScopeItem = (index: number, dir: -1 | 1) => {
    const target = index + dir;
    if (target < 0 || target >= draft.scopeItems.length) return;
    setDraft((prev) => {
      const next = [...prev.scopeItems];
      const [moved] = next.splice(index, 1);
      next.splice(target, 0, moved);
      return { ...prev, scopeItems: next };
    });
  };

  const handleUpdateScopeItem = (id: string, patch: Partial<ProposalScopeItem>) => {
    setDraft((prev) => ({
      ...prev,
      scopeItems: prev.scopeItems.map((it) => (it.id === id ? { ...it, ...patch } : it)),
    }));
  };

  const handleRemoveScopeItem = (id: string) => {
    setDraft((prev) => ({
      ...prev,
      scopeItems: prev.scopeItems.filter((it) => it.id !== id),
    }));
  };

  const handleAddInvestmentItem = () => {
    setDraft((prev) => ({
      ...prev,
      investmentItems: [
        ...prev.investmentItems,
        {
          id: makeItemId('inv'),
          description: '',
          quantity: '1',
          valueBrl: 0,
        },
      ],
    }));
  };

  const handleSelectSolarSimulation = (simId: string) => {
    if (!simId) {
      setDraft((prev) => ({
        ...prev,
        solarAttachment: null,
        options: { ...prev.options, includeSolarAttachment: false },
      }));
      return;
    }
    const sim = solarSims.find((s) => s.id === simId);
    if (!sim) return;
    setDraft((prev) => ({
      ...prev,
      options: { ...prev.options, includeSolarAttachment: true },
      solarAttachment: {
        simulationId: sim.id,
        projectName: sim.project_name,
        cityKey: sim.city_key,
        cityLabel: sim.city_label,
        hsp: Number(sim.hsp),
        dcPowerKwp: Number(sim.dc_power_kwp),
        acPowerKw: Number(sim.ac_power_kw),
        modulePowerWp: sim.module_power_wp ? Number(sim.module_power_wp) : null,
        moduleQuantity: sim.module_quantity ? Number(sim.module_quantity) : null,
        inverterUnitKw: sim.inverter_unit_kw ? Number(sim.inverter_unit_kw) : null,
        inverterQuantity: sim.inverter_quantity ? Number(sim.inverter_quantity) : null,
        prPercent: Number(sim.pr_percent),
        tariffBrl: Number(sim.tariff_brl),
        dailyKwh: Number(sim.daily_kwh),
        monthlyKwh: Number(sim.monthly_kwh),
        annualKwh: Number(sim.annual_kwh),
        monthlySavingsBrl: Number(sim.monthly_savings_brl),
        annualSavingsBrl: Number(sim.annual_savings_brl),
        regulatoryClass: sim.regulatory_class,
      },
    }));
  };

  const handleBillFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsingBill(true);
    setBillParseError(null);
    const { data, error } = await parseEnergyBillFile(file);
    setParsingBill(false);

    if (error || !data) {
      setBillParseError(error ?? 'Não foi possível ler a fatura.');
      return;
    }

    setParsedBill(data);
    const matchedCity = findBestMatchingCityKey(data.city, data.state);
    setAutoCityKey(matchedCity);
    setAutoPhase(data.connectionType);
    if (data.averageMonthlyKwh > 0) {
      setAutoConsumptionKwh(String(data.averageMonthlyKwh));
    }
    if (data.effectiveTariffBrl > 0) {
      setAutoTariffBrl(data.effectiveTariffBrl.toFixed(2));
    }
    setToast({
      type: 'ok',
      text: `Fatura lida com IA (${data.utilityCompany || 'Concessionária'}): média ${data.averageMonthlyKwh} kWh/mês.`,
    });
  };

  const handleApplyBillClientAndTariffOnly = () => {
    if (!parsedBill) return;
    const matchedCityKey = findBestMatchingCityKey(parsedBill.city, parsedBill.state);
    const cityMeta = SOLAR_CITIES.find((c) => c.key === matchedCityKey) ?? SOLAR_CITIES[0];
    const effectiveTariff =
      parsedBill.effectiveTariffBrl > 0
        ? parsedBill.effectiveTariffBrl
        : Number(autoTariffBrl.replace(',', '.')) || 1.1;

    setAutoCityKey(matchedCityKey);
    setAutoPhase(parsedBill.connectionType);
    if (parsedBill.averageMonthlyKwh > 0) {
      setAutoConsumptionKwh(String(parsedBill.averageMonthlyKwh));
    }
    setAutoTariffBrl(effectiveTariff.toFixed(2));
    setQuickCityKey(matchedCityKey);
    setQuickTariffBrl(effectiveTariff.toFixed(2));

    setDraft((prev) => {
      const nextClient = { ...prev.client };
      if (parsedBill.clientName) nextClient.name = parsedBill.clientName;
      if (parsedBill.clientDocument) nextClient.document = parsedBill.clientDocument;
      const addrParts = [
        parsedBill.clientAddress,
        parsedBill.city && parsedBill.state
          ? `${parsedBill.city}/${parsedBill.state}`
          : parsedBill.city,
        parsedBill.consumerUnitCode ? `UC ${parsedBill.consumerUnitCode}` : '',
      ].filter(Boolean);
      if (addrParts.length > 0) nextClient.address = addrParts.join(' • ');

      const sheetKwp = prev.costSheet ? kwpFromSheet(prev.costSheet) : 0;
      const targetDc = sheetKwp > 0 ? sheetKwp : prev.solarAttachment?.dcPowerKwp ?? 0;
      const sheetAc = prev.costSheet
        ? prev.costSheet.electrical.inverters.reduce(
            (s, i) =>
              s + Math.max(0, Number(i.acPowerKw) || 0) * Math.max(1, Math.round(i.quantity || 1)),
            0
          )
        : 0;
      const targetAc = sheetAc > 0 ? sheetAc : prev.solarAttachment?.acPowerKw ?? targetDc;

      let nextSolarAttachment = prev.solarAttachment;
      let nextOptions = prev.options;

      if (targetDc > 0 && prev.category === 'solar_bess') {
        const orientation = prev.solarAttachment?.orientation || autoOrientation;
        const tiltDegrees =
          prev.solarAttachment?.tiltDegrees ?? parseTiltDegrees(autoTiltDegrees);
        const prPercent = prev.solarAttachment?.prPercent ?? 79;
        const est = calculateSolarEstimate({
          dcPowerKwp: targetDc,
          acPowerKw: targetAc,
          hsp: cityMeta.hsp,
          prPercent,
          tariffBrl: effectiveTariff,
          cityKey: matchedCityKey,
          orientation,
          tiltDegrees,
        });
        if (est.isValid) {
          nextOptions = { ...prev.options, includeSolarAttachment: true };
          nextSolarAttachment = {
            simulationId: prev.solarAttachment?.simulationId || `bill-sync-${Date.now()}`,
            projectName: nextClient.name.trim()
              ? `${prev.proposalNumber} — ${nextClient.name.trim()}`
              : prev.solarAttachment?.projectName || `UFV ${targetDc.toFixed(2)} kWp`,
            cityKey: matchedCityKey,
            cityLabel: cityMeta.label,
            hsp: cityMeta.hsp,
            orientation,
            tiltDegrees,
            dataSourceLabel: est.dataSourceLabel,
            dcPowerKwp: targetDc,
            acPowerKw: targetAc,
            modulePowerWp:
              prev.costSheet?.kit.moduleWp && prev.costSheet.kit.moduleWp > 0
                ? prev.costSheet.kit.moduleWp
                : prev.solarAttachment?.modulePowerWp ?? null,
            moduleQuantity:
              prev.costSheet?.kit.moduleQuantity && prev.costSheet.kit.moduleQuantity > 0
                ? prev.costSheet.kit.moduleQuantity
                : prev.solarAttachment?.moduleQuantity ?? null,
            inverterUnitKw: prev.solarAttachment?.inverterUnitKw ?? null,
            inverterQuantity: prev.solarAttachment?.inverterQuantity ?? null,
            prPercent,
            tariffBrl: effectiveTariff,
            dailyKwh: est.dailyKwh,
            monthlyKwh: est.monthlyKwh,
            annualKwh: est.annualKwh,
            monthlySavingsBrl: est.monthlySavingsBrl,
            annualSavingsBrl: est.annualSavingsBrl,
            regulatoryClass: est.regulatoryClass,
          };
        }
      }

      return {
        ...prev,
        client: nextClient,
        execution: {
          ...prev.execution,
          siteLocation: nextClient.address.trim() || prev.execution.siteLocation,
        },
        options: nextOptions,
        solarAttachment: nextSolarAttachment,
      };
    });

    setToast({
      type: 'ok',
      text: `Dados do cliente, cidade (${cityMeta.label}) e tarifa (${formatCurrencyBrl(effectiveTariff)}/kWh) aplicados mantendo 100% do orçamento da Etapa 0.`,
    });
  };

  const requestApplyAutoBudget = (applyBillClientFields: boolean) => {
    const existingTotal = computeProposalTotals(draft).totalBrl;
    const hasExistingBudget = Boolean(draft.costSheet) || existingTotal > 0;
    if (hasExistingBudget) {
      setConfirmReplaceWithBill(applyBillClientFields);
      return;
    }
    void handleApplyAutoBudgetAndClient(applyBillClientFields);
  };

  const handleApplyAutoBudgetAndClient = async (applyBillClientFields: boolean) => {
    if (!autoBudgetPreview.isValid) {
      setToast({
        type: 'err',
        text: 'Informe o consumo médio em kWh/mês para gerar o orçamento automático.',
      });
      return;
    }

    setApplyingAutoBudget(true);
    const baseSolar = createProposalFromTemplate(
      'solar_bess',
      profile?.full_name ?? draft.issuer.name,
      history.length + 1
    );

    const nextClient = { ...draft.client };
    if (applyBillClientFields && parsedBill) {
      if (parsedBill.clientName) nextClient.name = parsedBill.clientName;
      if (parsedBill.clientDocument) nextClient.document = parsedBill.clientDocument;
      const addrParts = [
        parsedBill.clientAddress,
        parsedBill.city && parsedBill.state
          ? `${parsedBill.city}/${parsedBill.state}`
          : parsedBill.city,
        parsedBill.consumerUnitCode ? `UC ${parsedBill.consumerUnitCode}` : '',
      ].filter(Boolean);
      if (addrParts.length > 0) nextClient.address = addrParts.join(' • ');
    }

    const projectLabel = nextClient.name.trim()
      ? `${draft.id ? draft.proposalNumber : baseSolar.proposalNumber} — ${nextClient.name.trim()}`
      : `Usina ${autoBudgetPreview.dcPowerKwp.toFixed(2).replace('.', ',')} kWp (${autoBudgetPreview.cityLabel})`;

    let simulationId = `local-${Date.now()}`;
    const tiltVal = parseTiltDegrees(autoTiltDegrees);
    const tariffVal = Number(autoTariffBrl.replace(',', '.')) || 1.1;

    if (profile?.id && canEdit) {
      const { item, error } = await saveSolarSimulation({
        previewMode: false,
        userId: profile.id,
        projectName: projectLabel,
        clientName: nextClient.name.trim() || undefined,
        cityKey: autoCityKey,
        cityLabel: autoBudgetPreview.cityLabel,
        isCustomHsp: false,
        input: {
          dcPowerKwp: autoBudgetPreview.dcPowerKwp,
          acPowerKw: autoBudgetPreview.acPowerKw,
          hsp: autoBudgetPreview.effectiveHsp,
          prPercent: 79,
          tariffBrl: tariffVal,
          cityKey: autoCityKey,
          orientation: autoOrientation,
          tiltDegrees: tiltVal,
        },
        equipment: {
          modulePowerWp: autoBudgetPreview.moduleWp,
          moduleQuantity: autoBudgetPreview.moduleQuantity,
          inverterUnitKw: autoBudgetPreview.inverterUnitKw,
          inverterQuantity: autoBudgetPreview.inverterQuantity,
        },
        result: autoBudgetPreview.solarResult,
      });

      if (item && !error) {
        simulationId = item.id;
        void listSolarSimulations(false).then(({ data }) => setSolarSims(data));
      }
    }

    const attachment = autoBudgetPreview.buildAutoSolarAttachment(projectLabel, simulationId);
    const scopeItems = autoBudgetPreview.buildAutoScopeItems();
    const investmentItems = autoBudgetPreview.buildAutoInvestmentItems();

    setDraft((prev) => ({
      ...baseSolar,
      id: prev.id,
      proposalNumber: prev.id ? prev.proposalNumber : baseSolar.proposalNumber,
      issuerCompanyId: prev.issuerCompanyId,
      issuerSnapshot: prev.issuerSnapshot,
      clientUserId: prev.clientUserId,
      costSheet: prev.costSheet,
      issueDate: prev.issueDate || baseSolar.issueDate,
      validUntil: prev.validUntil || baseSolar.validUntil,
      status: prev.id ? prev.status : 'orcamento_feito',
      assignedTo: prev.assignedTo ?? profile?.id ?? null,
      client: nextClient,
      title: `Sistema Fotovoltaico ${autoBudgetPreview.dcPowerKwp.toFixed(2).replace('.', ',')} kWp (${autoBudgetPreview.moduleQuantity} Módulos ${autoBudgetPreview.moduleWp} Wp)`,
      execution: {
        ...baseSolar.execution,
        siteLocation: nextClient.address.trim() || baseSolar.execution.siteLocation,
      },
      scopeItems,
      investmentItems,
      pricingMode: 'grouped',
      issuer: prev.issuer.name ? prev.issuer : baseSolar.issuer,
      options: {
        ...baseSolar.options,
        includeSolarAttachment: true,
        coverTheme: prev.category === 'solar_bess' ? prev.options.coverTheme : 'solar-telhado',
      },
      solarAttachment: attachment,
    }));

    setQuickDcKwp(String(autoBudgetPreview.dcPowerKwp));
    setQuickAcKw(String(autoBudgetPreview.acPowerKw));
    setQuickCityKey(autoCityKey);
    setQuickOrientation(autoOrientation);
    setQuickTiltDegrees(autoTiltDegrees);
    setQuickTariffBrl(autoTariffBrl);

    setApplyingAutoBudget(false);
    setToast({
      type: 'ok',
      text: `Orçamento automático aplicado: ${autoBudgetPreview.moduleQuantity}×${autoBudgetPreview.moduleWp} Wp (${autoBudgetPreview.dcPowerKwp.toFixed(2)} kWp), inversor ${autoBudgetPreview.acPowerKw} kW e Anexo Técnico anexado!`,
    });
  };

  const handleSavePricingConfig = async () => {
    setSavingPricing(true);
    const { config, savedRemote, error } = await saveSolarPricingConfig(profile?.id, pricingDraft);
    setSavingPricing(false);
    setPricingConfig(config);
    setPricingDraft(config);
    setPricingModalOpen(false);
    if (error) {
      setToast({
        type: 'err',
        text: `Tabela salva localmente, mas falhou ao sincronizar no Supabase: ${error}`,
      });
    } else {
      setToast({
        type: 'ok',
        text: savedRemote
          ? 'Tabela de preços atualizada e salva no Supabase.'
          : 'Tabela de preços salva localmente.',
      });
    }
  };

  const handleSaveProposal = async () => {
    if (!canEdit || !profile) {
      setToast({
        type: 'err',
        text: 'Seu perfil possui apenas permissão de visualização neste módulo.',
      });
      return;
    }
    if (!draft.client.name.trim()) {
      setToast({
        type: 'err',
        text: 'Informe o nome do Cliente / Empresa (Etapa 1) antes de salvar a proposta.',
      });
      setEditorStep(1);
      return;
    }
    if (!draft.title.trim()) {
      setToast({
        type: 'err',
        text: 'Informe o título / objeto da proposta.',
      });
      setEditorStep(1);
      return;
    }

    setSaving(true);
    setToast(null);
    let draftToSave = draft;
    if (!draft.id && !allocatedNumbersRef.current.has(draft.proposalNumber)) {
      const { proposalNumber: freshNumber } = await allocateProposalNumber(
        draft.issuerCompanyId ?? activeIssuerSnapshot.id ?? null
      );
      if (freshNumber) {
        allocatedNumbersRef.current.add(freshNumber);
        draftToSave = { ...draft, proposalNumber: freshNumber };
      }
    }
    const { item, error } = await saveCommercialProposal(profile.id, draftToSave);
    setSaving(false);

    if (error || !item) {
      if (item) {
        setDraft((prev) => ({ ...prev, id: item.id }));
      }
      setToast({
        type: 'err',
        text: `Não foi possível salvar a proposta: ${error ?? 'erro desconhecido'}`,
      });
      return;
    }

    setDraft({ ...mergeDraftPayload(item), costSheet: draftToSave.costSheet ?? null });
    setToast({
      type: 'ok',
      text: `Proposta ${item.proposal_number} salva no quadro (${getStageLabel(item.status, stages)}).`,
    });
    await loadHistory();
  };

  const handleGenerateAndAttachQuickSolar = async () => {
    const dc = Number(quickDcKwp.replace(',', '.'));
    const ac = Number(quickAcKw.replace(',', '.'));
    const pr = Number(quickPrPercent.replace(',', '.')) || 79;
    const tariff = Number(quickTariffBrl.replace(',', '.')) || 1.1;
    const tilt = parseTiltDegrees(quickTiltDegrees);

    if (!Number.isFinite(dc) || dc <= 0 || !Number.isFinite(ac) || ac <= 0) {
      setToast({
        type: 'err',
        text: 'Informe valores válidos maiores que zero para kWp dos Módulos e kW do Inversor.',
      });
      return;
    }

    const input = {
      dcPowerKwp: dc,
      acPowerKw: ac,
      hsp: quickHsp,
      prPercent: pr,
      tariffBrl: tariff,
      cityKey: quickCityKey,
      orientation: quickOrientation,
      tiltDegrees: tilt,
    };
    const result = calculateSolarEstimate(input);
    const projectLabel = draft.client.name.trim()
      ? `${draft.proposalNumber} — ${draft.client.name.trim()}`
      : draft.title.trim() || draft.proposalNumber;

    let simulationId = `local-${Date.now()}`;

    if (profile?.id && canEdit) {
      setSavingQuickAnnex(true);
      const { item, error } = await saveSolarSimulation({
        previewMode: false,
        userId: profile.id,
        projectName: projectLabel,
        clientName: draft.client.name.trim() || undefined,
        cityKey: quickCityKey,
        cityLabel: quickCityLabel,
        isCustomHsp: quickCityKey === CUSTOM_CITY_KEY,
        input,
        result,
      });
      setSavingQuickAnnex(false);

      if (item && !error) {
        simulationId = item.id;
        void listSolarSimulations(false).then(({ data }) => setSolarSims(data));
      }
    }

    setDraft((prev) => ({
      ...prev,
      options: { ...prev.options, includeSolarAttachment: true },
      solarAttachment: {
        simulationId,
        projectName: projectLabel,
        cityKey: quickCityKey,
        cityLabel: quickCityLabel,
        hsp: quickHsp,
        orientation: quickOrientation,
        tiltDegrees: tilt,
        dataSourceLabel: result.dataSourceLabel,
        dcPowerKwp: dc,
        acPowerKw: ac,
        modulePowerWp: null,
        moduleQuantity: null,
        inverterUnitKw: null,
        inverterQuantity: null,
        prPercent: pr,
        tariffBrl: tariff,
        dailyKwh: result.dailyKwh,
        monthlyKwh: result.monthlyKwh,
        annualKwh: result.annualKwh,
        monthlySavingsBrl: result.monthlySavingsBrl,
        annualSavingsBrl: result.annualSavingsBrl,
        regulatoryClass: result.regulatoryClass,
      },
    }));

    setToast({
      type: 'ok',
      text: `Anexo Técnico gerado (${dc.toFixed(2)} kWp / ${ac.toFixed(2)} kW) e anexado na última página da proposta!`,
    });
  };

  const handleExportPdf = async (targetDraft: ProposalDraft = draft) => {
    const isSolarCategory = targetDraft.category === 'solar_bess';
    const targetTotals = computeProposalTotals(targetDraft);

    if (!targetDraft.client.name.trim()) {
      setToast({
        type: 'err',
        text: 'Preencha o Nome do Cliente (Etapa 1) antes de gerar o PDF da proposta.',
      });
      if (viewMode === 'editor') setEditorStep(1);
      return;
    }

    if (!targetDraft.title.trim()) {
      setToast({
        type: 'err',
        text: 'Informe o Título / Objeto da proposta (Etapa 1) ou selecione um Modelo Pronto antes de gerar o PDF.',
      });
      if (viewMode === 'editor') setEditorStep(1);
      return;
    }

    const hasScopeContent = targetDraft.scopeItems.some((it) => it.description.trim().length > 0);
    if (!hasScopeContent) {
      setToast({
        type: 'err',
        text: 'Adicione pelo menos um item no Escopo (Etapa 2) ou aplique a Etapa 0 antes de gerar o PDF.',
      });
      if (viewMode === 'editor') setEditorStep(2);
      return;
    }

    if (targetTotals.totalBrl <= 0) {
      setToast({
        type: 'err',
        text: isSolarCategory
          ? 'Informe o Valor de Investimento (Etapa 3) maior que zero para gerar a Estimativa de Payback obrigatória nas propostas solares.'
          : 'Informe um Valor de Investimento maior que R$ 0,00 (Etapa 3 ou Etapa 0 → Aplicar na proposta) antes de gerar o PDF.',
      });
      if (viewMode === 'editor') setEditorStep(3);
      return;
    }

    if (isSolarCategory && !targetDraft.solarAttachment) {
      setToast({
        type: 'err',
        text: 'Propostas de Energia Solar FV/BESS exigem o Anexo Técnico de Geração (Etapa 5) antes de gerar o PDF.',
      });
      if (viewMode === 'editor') setEditorStep(5);
      return;
    }

    const effectiveDraft: ProposalDraft = {
      ...targetDraft,
      options: {
        ...targetDraft.options,
        includeSolarAttachment: isSolarCategory,
      },
    };

    setExportingPdf(true);
    setToast(null);
    try {
      const fileName = await exportCommercialProposalPdf(effectiveDraft);
      setToast({
        type: 'ok',
        text: `PDF gerado com sucesso: ${fileName}`,
      });
    } catch (err) {
      setToast({
        type: 'err',
        text:
          err instanceof Error
            ? `Erro ao gerar PDF: ${err.message}`
            : 'Erro inesperado ao gerar PDF da proposta.',
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleCopyWhatsapp = async () => {
    try {
      await navigator.clipboard.writeText(buildProposalWhatsappSummary(draft));
      setToast({
        type: 'ok',
        text: 'Resumo comercial copiado para a área de transferência.',
      });
    } catch {
      setToast({
        type: 'err',
        text: 'Não foi possível copiar automaticamente. Verifique as permissões do navegador.',
      });
    }
  };

  const handleDuplicateRecord = async (record: SavedCommercialProposal) => {
    if (!canEdit || !profile) return;
    const { item, error } = await duplicateCommercialProposal(profile.id, record);
    if (error || !item) {
      setToast({ type: 'err', text: `Erro ao duplicar: ${error ?? 'falha'}` });
      return;
    }
    setSelectedCardId(null);
    setDraft(mergeDraftPayload(item));
    setEditorStep(1);
    setViewMode('editor');
    void loadProposalCostSheet(item.id).then(({ sheet }) => {
      if (!sheet) return;
      setDraft((prev) => (prev.id === item.id ? { ...prev, costSheet: sheet } : prev));
    });
    setToast({
      type: 'ok',
      text: `Cópia ${item.proposal_number} criada e aberta para edição.`,
    });
    await loadHistory();
  };

  const handleDeleteRecord = (record: SavedCommercialProposal) => {
    const canDelete = isAdmin || (canEdit && record.user_id === profile?.id);
    if (!canDelete) return;
    setProposalToDelete(record);
  };

  const confirmDeleteRecord = async () => {
    if (!proposalToDelete) return;
    const record = proposalToDelete;
    setDeletingProposal(true);
    const { error } = await deleteCommercialProposal(record.id);
    setDeletingProposal(false);
    setProposalToDelete(null);
    if (error) {
      setToast({ type: 'err', text: `Erro ao excluir: ${error}` });
      return;
    }
    if (selectedCardId === record.id) setSelectedCardId(null);
    if (draft.id === record.id) {
      setDraft((prev) => ({ ...prev, id: undefined }));
    }
    setToast({ type: 'ok', text: `Cartão ${record.proposal_number} excluído.` });
    await loadHistory();
  };

  return (
    <div className="space-y-4">
      {/* ===================================================================== */}
      {/* MODO QUADRO ESTILO TRELLO / LISTA                                     */}
      {/* ===================================================================== */}
      {viewMode !== 'editor' && (
        <>
          <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm sm:p-4">
            <div className="flex flex-col justify-between gap-3 lg:flex-row lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="inline-flex items-center gap-1.5 rounded-full bg-walco-navy-900 px-3 py-1 text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
                    {isClient ? (
                      <FileText className="h-3.5 w-3.5" />
                    ) : (
                      <Kanban className="h-3.5 w-3.5" />
                    )}
                    <span>
                      {isClient ? 'Minhas Propostas' : 'Quadro de Negócios & Propostas'}
                    </span>
                  </span>
                  <span className="rounded-full border border-slate-200 bg-walco-surface px-2.5 py-0.5 text-[11px] font-semibold text-walco-navy-900">
                    {filteredHistory.length}{' '}
                    {isClient ? 'proposta(s) disponível(is)' : 'cartão(ões) visível(is)'}
                  </span>
                </div>
                <h2 className="mt-2 text-lg font-bold text-walco-navy-900 sm:text-xl">
                  {isClient
                    ? 'Propostas Comerciais Disponíveis'
                    : 'Funil Comercial, Projetos e Obras Walco'}
                </h2>
                <p className="text-xs text-walco-graphite-600">
                  {isClient
                    ? 'Consulte os detalhes das propostas liberadas para sua conta e baixe ou imprima o PDF quando desejar.'
                    : 'Arraste os cartões entre colunas, adicione clientes rapidamente ou clique para abrir detalhes, checklist e o editor completo da proposta.'}
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {!isClient && (
                  <div className="inline-flex rounded-xl border border-slate-200 bg-walco-surface p-1 text-xs font-bold">
                    <button
                      type="button"
                      onClick={() => setViewMode('board')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                        viewMode === 'board'
                          ? 'bg-walco-navy-900 text-white shadow-xs'
                          : 'text-walco-graphite-600 hover:text-walco-navy-900'
                      }`}
                    >
                      <Kanban className="h-3.5 w-3.5 text-walco-green-400" />
                      <span>Quadro</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setViewMode('list')}
                      className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 transition-colors ${
                        viewMode === 'list'
                          ? 'bg-walco-navy-900 text-white shadow-xs'
                          : 'text-walco-graphite-600 hover:text-walco-navy-900'
                      }`}
                    >
                      <List className="h-3.5 w-3.5" />
                      <span>Lista</span>
                    </button>
                  </div>
                )}

                {isAdmin && (
                  <button
                    type="button"
                    onClick={() => setStagesModalOpen(true)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                  >
                    <Columns3 className="h-3.5 w-3.5 text-walco-navy-600" />
                    <span>Gerenciar Colunas</span>
                  </button>
                )}

                {canEdit && (
                  <button
                    type="button"
                    onClick={handleStartNewProposalEditor}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 shadow-sm hover:bg-walco-green-400"
                  >
                    <Plus className="h-4 w-4" />
                    <span>Nova Proposta Completa</span>
                  </button>
                )}
              </div>
            </div>

            {/* Filtros compactos */}
            <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-slate-100 pt-3.5">
              <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
                <input
                  type="text"
                  value={historySearch}
                  onChange={(e) => setHistorySearch(e.target.value)}
                  placeholder="Buscar cliente, nº ou objeto..."
                  className="w-full rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              {!isClient && (
                <select
                  value={assigneeFilter}
                  onChange={(e) => setAssigneeFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-walco-graphite-900"
                >
                  <option value="all">Todos os responsáveis</option>
                  <option value="mine">Meus cartões</option>
                  {assignees.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.full_name}
                    </option>
                  ))}
                </select>
              )}

              <select
                value={categoryFilter}
                onChange={(e) => setCategoryFilter(e.target.value as 'all' | ProposalCategory)}
                className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-walco-graphite-900"
              >
                <option value="all">Todas as categorias</option>
                {Object.entries(PROPOSAL_CATEGORY_LABELS).map(([k, label]) => (
                  <option key={k} value={k}>
                    {label}
                  </option>
                ))}
              </select>

              {issuers.length > 1 && (
                <select
                  value={issuerFilter}
                  onChange={(e) => setIssuerFilter(e.target.value)}
                  className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-walco-graphite-900"
                >
                  <option value="all">Todas as empresas</option>
                  {issuers.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.brand_name} ({emp.proposal_prefix})
                    </option>
                  ))}
                </select>
              )}

              <button
                type="button"
                onClick={() => void loadHistory()}
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
              >
                <RefreshCw className="h-3.5 w-3.5" />
                <span>Atualizar</span>
              </button>
            </div>

            {viewMode === 'board' && (
              <div className="mt-3 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-3">
                {/* Filtro por macro-fase do funil */}
                <div className="inline-flex flex-wrap items-center gap-1 rounded-xl border border-slate-200 bg-walco-surface p-1 text-[11px] font-bold">
                  <button
                    type="button"
                    onClick={() => setStagePhaseFilter('all')}
                    className={`rounded-lg px-2.5 py-1 transition-colors ${
                      stagePhaseFilter === 'all'
                        ? 'bg-walco-navy-900 text-white shadow-xs'
                        : 'text-walco-graphite-600 hover:text-walco-navy-900'
                    }`}
                  >
                    Todas ({stages.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setStagePhaseFilter('comercial')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors ${
                      stagePhaseFilter === 'comercial'
                        ? 'bg-walco-navy-900 text-white shadow-xs'
                        : 'text-walco-graphite-600 hover:text-walco-navy-900'
                    }`}
                  >
                    <span>Comercial</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        stagePhaseFilter === 'comercial'
                          ? 'bg-walco-green-500/20 text-walco-green-400'
                          : 'bg-white text-walco-navy-900'
                      }`}
                    >
                      {comercialCardCount}
                    </span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStagePhaseFilter('operacional')}
                    className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1 transition-colors ${
                      stagePhaseFilter === 'operacional'
                        ? 'bg-walco-navy-900 text-white shadow-xs'
                        : 'text-walco-graphite-600 hover:text-walco-navy-900'
                    }`}
                  >
                    <span>Projetos &amp; Obra</span>
                    <span
                      className={`rounded-full px-1.5 py-0.2 text-[10px] ${
                        stagePhaseFilter === 'operacional'
                          ? 'bg-walco-green-500/20 text-walco-green-400'
                          : 'bg-white text-walco-navy-900'
                      }`}
                    >
                      {operationalCardCount}
                    </span>
                  </button>
                </div>

                {/* Controles de encaixe do quadro: Ocultar vazias + Modo Fluxo / Grade */}
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setHideEmptyStages((prev) => !prev)}
                    className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 text-[11px] font-bold transition-colors ${
                      hideEmptyStages
                        ? 'border-walco-green-500 bg-walco-green-500/15 text-walco-navy-900'
                        : 'border-slate-300 bg-white text-walco-graphite-600 hover:bg-walco-surface hover:text-walco-navy-900'
                    }`}
                    title="Ocultar colunas sem cartões (ao arrastar um cartão, todas reaparecem para soltura)"
                  >
                    {hideEmptyStages ? (
                      <Eye className="h-3.5 w-3.5 text-walco-green-700" />
                    ) : (
                      <EyeOff className="h-3.5 w-3.5 text-slate-400" />
                    )}
                    <span>Ocultar vazias</span>
                  </button>

                  <div className="inline-flex rounded-xl border border-slate-200 bg-walco-surface p-1 text-[11px] font-bold">
                    <button
                      type="button"
                      onClick={() => setBoardLayout('horizontal')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                        boardLayout === 'horizontal'
                          ? 'bg-walco-navy-900 text-white shadow-xs'
                          : 'text-walco-graphite-600 hover:text-walco-navy-900'
                      }`}
                      title="Colunas lado a lado em linha contínua (estilo Trello)"
                    >
                      <StretchHorizontal className="h-3.5 w-3.5" />
                      <span>Fluxo</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setBoardLayout('grid')}
                      className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1 transition-colors ${
                        boardLayout === 'grid'
                          ? 'bg-walco-navy-900 text-white shadow-xs'
                          : 'text-walco-graphite-600 hover:text-walco-navy-900'
                      }`}
                      title="Ajustar todas as colunas na tela sem barra horizontal"
                    >
                      <LayoutGrid className="h-3.5 w-3.5" />
                      <span>Grade</span>
                    </button>
                  </div>
                </div>
              </div>
            )}
          </section>

          {toast && (
            <div
              role="status"
              className={`flex items-start justify-between gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm sm:text-sm ${
                toast.type === 'ok'
                  ? 'border-walco-green-500/40 bg-walco-green-500/10 text-walco-navy-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {toast.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-400 hover:text-walco-navy-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {historyError && (
            <div className="rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
              Erro ao consultar cartões: {historyError}
            </div>
          )}

          {historyLoading ? (
            <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-16 text-xs text-walco-graphite-600">
              <Loader2 className="mr-2 h-5 w-5 animate-spin text-walco-navy-900" />
              <span>Carregando quadro de negócios...</span>
            </div>
          ) : viewMode === 'board' ? (
            <ProposalKanbanBoard
              stages={displayedStages}
              proposals={filteredHistory}
              assignees={assignees}
              issuers={issuers}
              defaultIssuerId={defaultIssuer?.id ?? null}
              currentUserId={profile?.id ?? null}
              canEdit={canEdit}
              boardLayout={boardLayout}
              hideEmptyStages={hideEmptyStages}
              onCardClick={(rec) => setSelectedCardId(rec.id)}
              onMoveCardStage={handleMoveCardStage}
              onQuickCreateCard={handleQuickCreateCard}
            />
          ) : (
            <ProposalListView
              stages={stages}
              proposals={filteredHistory}
              assignees={assignees}
              canEdit={canEdit}
              readOnlyClient={isClient}
              onCardClick={(rec) => setSelectedCardId(rec.id)}
              onOpenEditor={handleLoadRecordInEditor}
              onExportPdf={(rec) => void handleExportPdf(mergeDraftPayload(rec))}
              onMoveCardStage={handleMoveCardStage}
            />
          )}
        </>
      )}

      {/* ===================================================================== */}
      {/* MODO EDITOR COMPLETO EM 5 ETAPAS (VISUAL RENOVADO + PDF PRESERVADO)   */}
      {/* ===================================================================== */}
      {viewMode === 'editor' && (
        <div className="mx-auto max-w-7xl space-y-5">
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
            <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setViewMode('board')}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-walco-surface px-2.5 py-1 text-xs font-bold text-walco-navy-900 hover:bg-slate-200/70"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                    <span>Voltar ao Quadro</span>
                  </button>

                  <span className="inline-flex items-center gap-1.5 rounded-full bg-walco-navy-900 px-3 py-1 text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
                    <FileText className="h-3.5 w-3.5" />
                    <span>{draft.proposalNumber}</span>
                  </span>

                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${getStageBadgeClass(
                      draft.status,
                      stages
                    )}`}
                  >
                    {getStageLabel(draft.status, stages)}
                  </span>
                </div>

                <h2 className="mt-2 text-lg font-bold text-walco-navy-900 sm:text-xl">
                  Editor de Proposta Comercial &amp; Técnica
                </h2>
                <p className="text-xs text-walco-graphite-600">
                  Preencha em 5 etapas organizadas e gere o PDF executivo oficial Walco.
                </p>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={handleStartNewProposalEditor}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  <span>Nova</span>
                </button>

                <button
                  type="button"
                  onClick={() => void handleCopyWhatsapp()}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                >
                  <MessageSquareShare className="h-3.5 w-3.5 text-walco-green-600" />
                  <span>Copiar WhatsApp</span>
                </button>

                {canEdit && (
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSaveProposal()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-walco-navy-900 bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
                  >
                    {saving ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
                    ) : (
                      <Save className="h-3.5 w-3.5 text-walco-green-400" />
                    )}
                    <span>{draft.id ? 'Atualizar Cartão' : 'Salvar no Quadro'}</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={exportingPdf}
                  onClick={() => void handleExportPdf()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 shadow-sm hover:bg-walco-green-400 disabled:opacity-60"
                >
                  {exportingPdf ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Download className="h-3.5 w-3.5" />
                  )}
                  <span>Gerar PDF</span>
                </button>
              </div>
            </div>

            {/* Stepper Horizontal em 6 Etapas (0 Interna + 1 a 5 Cliente) */}
            <nav
              aria-label="Etapas do editor"
              className="mt-4 grid grid-cols-2 gap-2 border-t border-slate-100 pt-4 sm:grid-cols-3 lg:grid-cols-6"
            >
              {EDITOR_STEPS.map((st) => {
                const active = editorStep === st.step;
                return (
                  <button
                    key={st.step}
                    type="button"
                    onClick={() => setEditorStep(st.step)}
                    className={`rounded-xl border px-3 py-2 text-left text-xs font-bold transition-all ${
                      active
                        ? 'border-walco-green-500 bg-walco-navy-900 text-white shadow-sm'
                        : st.internal
                          ? 'border-amber-200 bg-amber-50/70 text-walco-navy-900 hover:border-amber-400'
                          : 'border-slate-200 bg-walco-surface text-walco-navy-900 hover:border-walco-navy-600/40'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span
                        className={`text-[10px] font-bold uppercase ${
                          active ? 'text-walco-green-400' : 'text-slate-400'
                        }`}
                      >
                        Etapa 0{st.step}
                      </span>
                      {st.internal && (
                        <span
                          className={`rounded px-1 py-0.2 text-[9px] font-extrabold uppercase ${
                            active ? 'bg-amber-400 text-walco-navy-950' : 'bg-amber-200 text-amber-900'
                          }`}
                        >
                          Interno
                        </span>
                      )}
                    </div>
                    <div className="truncate">{st.short}</div>
                  </button>
                );
              })}
            </nav>
          </section>

          {toast && (
            <div
              role="status"
              className={`flex items-start justify-between gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm sm:text-sm ${
                toast.type === 'ok'
                  ? 'border-walco-green-500/40 bg-walco-green-500/10 text-walco-navy-900'
                  : 'border-rose-300 bg-rose-50 text-rose-900'
              }`}
            >
              <div className="flex items-start gap-2">
                {toast.type === 'ok' ? (
                  <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
                ) : (
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
                )}
                <span>{toast.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setToast(null)}
                className="text-slate-400 hover:text-walco-navy-900"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          )}

          {/* Grid Editor (8 cols) + Prévia Executiva (4 cols) */}
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            <div key={editorSessionKey} className="space-y-6 lg:col-span-8">
              {/* ================= ETAPA 1: CLIENTE & CAPA ================= */}
              {/* ================= ETAPA 0: ENGENHARIA DE CUSTOS (INTERNO) ================= */}
              {editorStep === 0 && profile && (
                <CostEngineeringPanel
                  key={editorSessionKey}
                  draft={draft}
                  setDraft={setDraft}
                  profileId={profile.id}
                  canEdit={canEdit}
                  brandName={activeIssuerSnapshot.brandName}
                  onToast={setToast}
                />
              )}

              {/* ================= ETAPA 1: CLIENTE & CAPA ================= */}
              {editorStep === 1 && (
                <>
                  {/* Seletor de Empresa Emissora */}
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-4 shadow-sm sm:p-5">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="flex items-center gap-3">
                        <div className="flex h-11 w-24 shrink-0 items-center justify-center rounded-xl border border-slate-200 bg-walco-surface p-1.5">
                          {activeIssuerSnapshot.logoLightUrl || activeIssuerSnapshot.logoDarkUrl ? (
                            <img
                              src={
                                activeIssuerSnapshot.logoLightUrl ||
                                activeIssuerSnapshot.logoDarkUrl
                              }
                              alt={activeIssuerSnapshot.brandName}
                              className="max-h-full max-w-full object-contain"
                            />
                          ) : (
                            <Building2 className="h-5 w-5 text-walco-navy-900" />
                          )}
                        </div>
                        <div>
                          <label className="block text-[11px] font-bold tracking-wider text-walco-navy-900 uppercase">
                            Empresa Emissora da Proposta
                          </label>
                          <p className="text-[11px] text-walco-graphite-600">
                            Define logo, razão social, contatos, prefixo e textos enviados ao
                            cliente.
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <select
                          value={
                            draft.issuerCompanyId ||
                            issuers.find(
                              (c) =>
                                c.proposal_prefix === activeIssuerSnapshot.proposalPrefix ||
                                c.brand_name === activeIssuerSnapshot.brandName
                            )?.id ||
                            ''
                          }
                          onChange={(e) => handleChangeIssuer(e.target.value)}
                          disabled={issuers.length <= 1}
                          className="min-w-[220px] rounded-xl border border-slate-300 bg-white px-3 py-2 text-xs font-bold text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none disabled:bg-walco-surface"
                        >
                          {issuers.length > 0 ? (
                            issuers.map((emp) => (
                              <option key={emp.id} value={emp.id}>
                                {emp.brand_name} ({emp.proposal_prefix}) — {emp.legal_name}
                              </option>
                            ))
                          ) : (
                            <option value="">
                              {activeIssuerSnapshot.brandName} ({activeIssuerSnapshot.proposalPrefix}
                              )
                            </option>
                          )}
                        </select>

                        {isAdmin && (
                          <a
                            href="#/empresas"
                            className="rounded-xl border border-slate-300 bg-walco-surface px-3 py-2 text-[11px] font-bold text-walco-navy-900 hover:bg-slate-200/70"
                          >
                            Gerenciar Empresas
                          </a>
                        )}
                      </div>
                    </div>
                  </section>

                  {/* Modelos Rápidos */}
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                        <Sparkles className="h-3.5 w-3.5 text-walco-green-600" />
                        <span>Modelos Prontos:</span>
                      </span>
                      {QUICK_TEMPLATE_BUTTONS.map((btn) => {
                        const active = draft.category === btn.key;
                        return (
                          <button
                            key={btn.key}
                            type="button"
                            onClick={() => handleApplyTemplate(btn.key)}
                            className={`rounded-full border px-3 py-1 text-xs font-semibold transition-colors ${
                              active
                                ? 'border-walco-green-500 bg-walco-navy-900 text-white'
                                : 'border-slate-300 bg-walco-surface text-walco-navy-900 hover:border-walco-green-500 hover:bg-walco-green-500/10'
                            }`}
                          >
                            {btn.label}
                          </button>
                        );
                      })}
                    </div>
                  </section>

                  {/* Assistente Inteligente Solar */}
                  <section className="overflow-hidden rounded-2xl border border-walco-navy-900/15 bg-white shadow-sm">
                    <button
                      type="button"
                      onClick={() => setAssistantOpen((v) => !v)}
                      className="flex w-full items-center justify-between gap-3 bg-gradient-to-r from-walco-navy-950 via-walco-navy-900 to-walco-navy-800 px-5 py-3.5 text-left text-white transition-colors hover:from-walco-navy-900"
                    >
                      <div className="flex items-center gap-3">
                        <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-walco-green-500/15 text-walco-green-400">
                          <Zap className="h-4 w-4" />
                        </span>
                        <div>
                          <div className="text-xs font-bold tracking-wide text-white sm:text-sm">
                            Assistente Inteligente Solar — Leitura de Fatura (IA) &amp; Orçamento
                            Automático
                          </div>
                          <div className="text-[11px] text-slate-300">
                            Importe a conta em PDF/foto ou informe o consumo (kWh/mês) para preencher
                            a proposta em 1 clique.
                          </div>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-walco-green-400">
                        <span>{assistantOpen ? 'Recolher' : 'Abrir'}</span>
                        <ChevronDown
                          className={`h-3.5 w-3.5 transition-transform ${
                            assistantOpen ? 'rotate-180' : ''
                          }`}
                        />
                      </span>
                    </button>

                    {assistantOpen && (
                      <div className="grid grid-cols-1 gap-5 p-5 lg:grid-cols-12">
                        <div className="space-y-3 rounded-xl border border-slate-200 bg-walco-surface p-4 lg:col-span-5">
                          <h4 className="flex items-center gap-1.5 text-xs font-bold text-walco-navy-900 uppercase">
                            <FileUp className="h-4 w-4 text-walco-green-600" />
                            <span>Importar Fatura (IA)</span>
                          </h4>
                          <input
                            ref={billFileInputRef}
                            type="file"
                            accept="application/pdf,image/jpeg,image/png,image/webp"
                            onChange={(e) => void handleBillFileSelected(e)}
                            className="hidden"
                          />
                          <button
                            type="button"
                            disabled={parsingBill}
                            onClick={() => billFileInputRef.current?.click()}
                            className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-walco-navy-600/35 bg-white px-4 py-4 text-xs font-bold text-walco-navy-900 hover:border-walco-green-500 disabled:opacity-60"
                          >
                            {parsingBill ? (
                              <>
                                <Loader2 className="h-4 w-4 animate-spin text-walco-green-600" />
                                <span>Lendo fatura...</span>
                              </>
                            ) : (
                              <>
                                <FileUp className="h-4 w-4 text-walco-green-600" />
                                <span>Selecionar PDF / Foto (até 8 MB)</span>
                              </>
                            )}
                          </button>
                          {billParseError && (
                            <div className="rounded-xl border border-rose-300 bg-rose-50 p-3 text-xs text-rose-900">
                              {billParseError}
                            </div>
                          )}
                          {parsedBill && (
                            <div className="space-y-2 rounded-xl border border-walco-green-500/40 bg-white p-3 text-xs">
                              <div className="font-bold text-walco-navy-900">
                                {parsedBill.clientName || 'Titular identificado'}
                              </div>
                              <div className="text-[11px] text-walco-graphite-600">
                                Média: {parsedBill.averageMonthlyKwh} kWh/mês • Tarifa:{' '}
                                {formatCurrencyBrl(parsedBill.effectiveTariffBrl)}/kWh
                              </div>
                              <button
                                type="button"
                                onClick={handleApplyBillClientAndTariffOnly}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-walco-green-500 px-3 py-2 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
                              >
                                <CheckCircle2 className="h-3.5 w-3.5" />
                                <span>
                                  {draft.costSheet
                                    ? 'Usar Somente Cliente & Tarifa (Manter Orçamento Etapa 0)'
                                    : 'Usar Somente Dados do Cliente & Tarifa'}
                                </span>
                              </button>
                              <button
                                type="button"
                                disabled={applyingAutoBudget || !autoBudgetPreview.isValid}
                                onClick={() => requestApplyAutoBudget(true)}
                                className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-[11px] font-bold text-walco-navy-900 hover:bg-walco-surface disabled:opacity-50"
                              >
                                <Sparkles className="h-3 w-3 text-walco-navy-700" />
                                <span>
                                  Substituir pelo Dimensionamento da Fatura (
                                  {autoBudgetPreview.dcPowerKwp.toFixed(2).replace('.', ',')} kWp)
                                </span>
                              </button>
                            </div>
                          )}
                        </div>

                        <div className="space-y-3 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <h4 className="flex items-center gap-1.5 text-xs font-bold text-walco-navy-900 uppercase">
                              <Calculator className="h-4 w-4 text-walco-green-600" />
                              <span>Orçamento Automático por Consumo (kWh/mês)</span>
                            </h4>
                            <button
                              type="button"
                              onClick={() => {
                                setPricingDraft(pricingConfig);
                                setPricingModalOpen(true);
                              }}
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-walco-surface px-2.5 py-1 text-[11px] font-bold text-walco-navy-900"
                            >
                              <Settings2 className="h-3.5 w-3.5 text-walco-green-600" />
                              <span>Tabela de Preços</span>
                            </button>
                          </div>

                          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            <div>
                              <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                                Consumo (kWh/mês)
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={autoConsumptionKwh}
                                onChange={(e) => setAutoConsumptionKwh(e.target.value)}
                                placeholder="Ex.: 950"
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm font-semibold text-walco-navy-900"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                                Ligação
                              </label>
                              <select
                                value={autoPhase}
                                onChange={(e) => setAutoPhase(e.target.value as ConnectionPhase)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {Object.entries(CONNECTION_PHASE_LABELS).map(([k, label]) => (
                                  <option key={k} value={k}>
                                    {label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                                Cidade (CRESESB)
                              </label>
                              <select
                                value={autoCityKey}
                                onChange={(e) => setAutoCityKey(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {SOLAR_CITIES.map((c) => (
                                  <option key={c.key} value={c.key}>
                                    {c.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                                Orientação
                              </label>
                              <select
                                value={autoOrientation}
                                onChange={(e) =>
                                  setAutoOrientation(e.target.value as SolarOrientation)
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                              >
                                {SOLAR_ORIENTATIONS.map((o) => (
                                  <option key={o.key} value={o.key}>
                                    {o.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                                Inclinação (°)
                              </label>
                              <input
                                type="number"
                                min={0}
                                max={45}
                                value={autoTiltDegrees}
                                onChange={(e) => setAutoTiltDegrees(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                              />
                            </div>
                            <div>
                              <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                                Tarifa (R$/kWh)
                              </label>
                              <input
                                type="text"
                                inputMode="decimal"
                                value={autoTariffBrl}
                                onChange={(e) => setAutoTariffBrl(e.target.value)}
                                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm"
                              />
                            </div>
                          </div>

                          <label className="inline-flex cursor-pointer items-center gap-2 text-xs text-walco-graphite-600">
                            <input
                              type="checkbox"
                              checked={autoSubtractAvailability}
                              onChange={(e) => setAutoSubtractAvailability(e.target.checked)}
                              className="h-3.5 w-3.5 accent-walco-navy-900"
                            />
                            <span>Descontar custo de disponibilidade ANEEL</span>
                          </label>

                          {autoBudgetPreview.isValid && (
                            <div className="space-y-2.5 rounded-xl border border-walco-green-500/35 bg-walco-surface p-3 text-xs">
                              <div className="flex flex-wrap items-center justify-between gap-2">
                                <span>
                                  <strong>
                                    {autoBudgetPreview.moduleQuantity}× {autoBudgetPreview.moduleWp}W
                                  </strong>{' '}
                                  ({autoBudgetPreview.dcPowerKwp.toFixed(2)} kWp / Inv.{' '}
                                  {autoBudgetPreview.acPowerKw} kW) • Est.{' '}
                                  <strong>
                                    {Math.round(autoBudgetPreview.solarResult.monthlyKwh)}{' '}
                                    kWh/mês
                                  </strong>
                                </span>
                                <strong className="text-sm text-walco-navy-900">
                                  {formatCurrencyBrl(autoBudgetPreview.totalBrl)}
                                </strong>
                              </div>
                              <button
                                type="button"
                                disabled={applyingAutoBudget}
                                onClick={() => requestApplyAutoBudget(Boolean(parsedBill))}
                                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-walco-navy-800"
                              >
                                <Sparkles className="h-3.5 w-3.5 text-walco-green-400" />
                                <span>Gerar Orçamento Completo + Anexo Técnico</span>
                              </button>
                            </div>
                          )}
                        </div>
                      </div>
                    )}
                  </section>

                  {/* Identificação & Dados do Cliente */}
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                      Identificação da Proposta e Cliente
                    </h3>

                    <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Nº da Proposta *
                        </label>
                        <input
                          type="text"
                          value={draft.proposalNumber}
                          onChange={(e) =>
                            setDraft((p) => ({ ...p, proposalNumber: e.target.value }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Categoria
                        </label>
                        <select
                          value={draft.category}
                          onChange={(e) =>
                            handleCategoryChange(e.target.value as ProposalCategory)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900"
                        >
                          {Object.entries(PROPOSAL_CATEGORY_LABELS).map(([k, label]) => (
                            <option key={k} value={k}>
                              {label}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Etapa no Quadro
                        </label>
                        <select
                          value={draft.status}
                          onChange={(e) => setDraft((p) => ({ ...p, status: e.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900"
                        >
                          {stages.map((st) => (
                            <option key={st.slug} value={st.slug}>
                              {st.title}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Responsável Interno
                        </label>
                        <select
                          value={draft.assignedTo ?? ''}
                          onChange={(e) =>
                            setDraft((p) => ({ ...p, assignedTo: e.target.value || null }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900"
                        >
                          <option value="">Responsável padrão</option>
                          {assignees.map((u) => (
                            <option key={u.id} value={u.id}>
                              {u.full_name}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Data de Emissão
                        </label>
                        <input
                          type="date"
                          value={draft.issueDate}
                          onChange={(e) => {
                            const nextIssue = e.target.value;
                            setDraft((p) => ({
                              ...p,
                              issueDate: nextIssue,
                              validUntil: nextIssue
                                ? addDaysIso(nextIssue, DEFAULT_PROPOSAL_VALIDITY_DAYS)
                                : p.validUntil,
                            }));
                          }}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Validade
                        </label>
                        <input
                          type="date"
                          value={draft.validUntil}
                          onChange={(e) => setDraft((p) => ({ ...p, validUntil: e.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <div className="mt-4 space-y-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Título / Objeto da Proposta *
                        </label>
                        <input
                          type="text"
                          value={draft.title}
                          onChange={(e) => setDraft((p) => ({ ...p, title: e.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Subtítulo Técnico (Capa)
                        </label>
                        <input
                          type="text"
                          value={draft.subtitle}
                          onChange={(e) => setDraft((p) => ({ ...p, subtitle: e.target.value }))}
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>

                    <hr className="my-5 border-slate-100" />

                    <div className="space-y-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Cliente / Razão Social *
                        </label>
                        <input
                          type="text"
                          value={draft.client.name}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              client: { ...p.client, name: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Responsável / Contato
                        </label>
                        <input
                          type="text"
                          value={draft.client.contactName}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              client: { ...p.client, contactName: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            CPF / CNPJ (opcional)
                          </label>
                          <input
                            type="text"
                            value={draft.client.document}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                client: { ...p.client, document: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            Telefone / WhatsApp
                          </label>
                          <input
                            type="text"
                            value={draft.client.phone}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                client: { ...p.client, phone: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          E-mail
                        </label>
                        <input
                          type="email"
                          value={draft.client.email}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              client: { ...p.client, email: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      {canEdit && portalClients.length > 0 && (
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            Vincular a Cliente do Portal (opcional)
                          </label>
                          <select
                            value={draft.clientUserId ?? ''}
                            onChange={(e) => {
                              const selectedId = e.target.value || null;
                              const clientAccount = selectedId
                                ? portalClients.find((c) => c.id === selectedId)
                                : null;
                              setDraft((p) => ({
                                ...p,
                                clientUserId: selectedId,
                                client: {
                                  ...p.client,
                                  email:
                                    !p.client.email.trim() && clientAccount?.email
                                      ? clientAccount.email
                                      : p.client.email,
                                },
                              }));
                            }}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900"
                          >
                            <option value="">Sem vínculo direto (ou vínculo automático por e-mail)</option>
                            {portalClients.map((c) => (
                              <option key={c.id} value={c.id}>
                                {c.full_name} ({c.email})
                              </option>
                            ))}
                          </select>
                          <p className="mt-1 text-[11px] text-walco-graphite-600">
                            Contas com papel <strong>Cliente</strong> também enxergam automaticamente
                            as propostas cujo e-mail acima coincida com o login.
                          </p>
                        </div>
                      )}
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Endereço do Cliente / Obra
                        </label>
                        <input
                          type="text"
                          value={draft.client.address}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              client: { ...p.client, address: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </section>

                  {/* Apresentação e Capas Filtradas */}
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                      Apresentação, Opções Visuais &amp; Capa do PDF
                    </h3>

                    <div className="mt-3">
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Texto de Apresentação e Objetivo
                      </label>
                      <textarea
                        rows={3}
                        value={draft.presentationText}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, presentationText: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-walco-surface p-3">
                        <input
                          type="checkbox"
                          checked={draft.options.includeCover}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              options: { ...p.options, includeCover: e.target.checked },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-walco-navy-900"
                        />
                        <div className="text-xs">
                          <div className="font-bold text-walco-navy-900">
                            Incluir Capa Executiva Moderna
                          </div>
                          <div className="text-walco-graphite-600">
                            Página inicial com imagem corporativa e destaque nº/validade.
                          </div>
                        </div>
                      </label>

                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-walco-surface p-3">
                        <input
                          type="checkbox"
                          checked={draft.options.includeMethodology}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              options: { ...p.options, includeMethodology: e.target.checked },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-walco-navy-900"
                        />
                        <div className="text-xs">
                          <div className="font-bold text-walco-navy-900">
                            Incluir Metodologia Walco (5 Etapas)
                          </div>
                          <div className="text-walco-graphite-600">
                            Vistoria, Projeto, Homologação, Execução NR-10/NR-35 e Entrega.
                          </div>
                        </div>
                      </label>

                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-walco-surface p-3">
                        <input
                          type="checkbox"
                          checked={draft.options.showAmountInWords}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              options: { ...p.options, showAmountInWords: e.target.checked },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-walco-navy-900"
                        />
                        <div className="text-xs">
                          <div className="font-bold text-walco-navy-900">
                            Exibir Valor por Extenso
                          </div>
                          <div className="text-walco-graphite-600">
                            Mostra o valor total por extenso abaixo do total.
                          </div>
                        </div>
                      </label>

                      <label className="flex cursor-pointer items-start gap-2.5 rounded-xl border border-slate-200 bg-walco-surface p-3">
                        <input
                          type="checkbox"
                          checked={draft.payment.showFinancingNote}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              payment: { ...p.payment, showFinancingNote: e.target.checked },
                            }))
                          }
                          className="mt-0.5 h-4 w-4 accent-walco-navy-900"
                        />
                        <div className="text-xs">
                          <div className="font-bold text-walco-navy-900">
                            Nota de Financiamento
                          </div>
                          <div className="text-walco-graphite-600">
                            Menciona compatibilidade bancária na Seção 5.
                          </div>
                        </div>
                      </label>
                    </div>

                    {draft.options.includeCover && (
                      <div className="mt-4 space-y-2.5">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-walco-navy-900 uppercase">
                            Imagem da Capa — {PROPOSAL_CATEGORY_LABELS[draft.category]} (
                            {categoryCoverOptions.length} opções)
                          </span>
                        </div>
                        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                          {categoryCoverOptions.map((opt) => {
                            const selected = draft.options.coverTheme === opt.key;
                            return (
                              <button
                                key={opt.key}
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    options: { ...p.options, coverTheme: opt.key },
                                  }))
                                }
                                className={`overflow-hidden rounded-xl border text-left transition-all ${
                                  selected
                                    ? 'border-walco-green-500 ring-2 ring-walco-green-500/30'
                                    : 'border-slate-200 hover:border-slate-300'
                                }`}
                              >
                                <img
                                  src={opt.imagePath}
                                  alt={opt.label}
                                  className="h-24 w-full object-cover"
                                />
                                <div className="p-2.5">
                                  <div className="text-xs font-bold text-walco-navy-900">
                                    {opt.label}
                                  </div>
                                  <div className="text-[11px] leading-snug text-walco-graphite-600">
                                    {opt.description}
                                  </div>
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </section>
                </>
              )}

              {/* ================= ETAPA 2: ESCOPO & PRAZO ================= */}
              {editorStep === 2 && (
                <>
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                          Escopo dos Serviços e Produtos
                        </h3>
                        <p className="text-xs text-walco-graphite-600">
                          {draft.pricingMode === 'itemized'
                            ? 'Modo Por Item ativo: informe o valor unitário em cada linha.'
                            : 'Modo Por Bloco ativo: defina os valores consolidados na Etapa 3.'}
                        </p>
                      </div>

                      <div className="flex shrink-0 flex-nowrap items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleAddScopeItem(false)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg bg-walco-navy-900 px-3 py-1.5 text-xs font-bold text-white hover:bg-walco-navy-800"
                        >
                          <Plus className="h-3.5 w-3.5 text-walco-green-400" />
                          <span>Novo Item</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleAddScopeItem(true)}
                          className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-walco-green-500/40 bg-walco-green-500/10 px-3 py-1.5 text-xs font-bold text-walco-green-800 hover:bg-walco-green-500/20"
                        >
                          <Plus className="h-3.5 w-3.5" />
                          <span>Item Incluso</span>
                        </button>
                      </div>
                    </div>

                    <div className="mt-4 space-y-3">
                      {draft.scopeItems.map((item, idx) => (
                        <div
                          key={item.id}
                          className="rounded-xl border border-slate-200 bg-walco-surface p-3.5"
                        >
                          <div className="flex flex-wrap items-center justify-between gap-2 pb-2">
                            <span className="inline-flex items-center gap-2 text-xs font-bold text-walco-navy-900">
                              <span className="rounded bg-walco-navy-900 px-2 py-0.5 text-[11px] text-walco-green-400">
                                {String(idx + 1).padStart(2, '0')}
                              </span>
                              <label className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-walco-graphite-600">
                                <input
                                  type="checkbox"
                                  checked={item.included}
                                  onChange={(e) =>
                                    handleUpdateScopeItem(item.id, { included: e.target.checked })
                                  }
                                  className="h-3.5 w-3.5 accent-walco-green-600"
                                />
                                <span>Marcar como &quot;Incluso&quot;</span>
                              </label>
                            </span>

                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => handleMoveScopeItem(idx, -1)}
                                disabled={idx === 0}
                                className="rounded border border-slate-200 bg-white p-1 text-slate-600 disabled:opacity-40"
                                aria-label="Mover item para cima"
                              >
                                <ArrowUp className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleMoveScopeItem(idx, 1)}
                                disabled={idx === draft.scopeItems.length - 1}
                                className="rounded border border-slate-200 bg-white p-1 text-slate-600 disabled:opacity-40"
                                aria-label="Mover item para baixo"
                              >
                                <ArrowDown className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => handleRemoveScopeItem(item.id)}
                                className="rounded border border-rose-200 bg-white p-1 text-rose-600"
                                aria-label="Remover item"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </div>
                          </div>

                          <div className="space-y-3">
                            <div>
                              <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                Descrição do Produto / Serviço
                              </label>
                              <input
                                type="text"
                                value={item.description}
                                onChange={(e) =>
                                  handleUpdateScopeItem(item.id, { description: e.target.value })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                              />
                            </div>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                              <div>
                                <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                  Unidade
                                </label>
                                <input
                                  type="text"
                                  disabled={item.included}
                                  value={item.included ? 'Incluso' : item.unit}
                                  onChange={(e) =>
                                    handleUpdateScopeItem(item.id, { unit: e.target.value })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                />
                              </div>
                              <div>
                                <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                  Quantidade
                                </label>
                                <input
                                  type="text"
                                  disabled={item.included}
                                  value={item.included ? 'Incluso' : item.quantity}
                                  onChange={(e) =>
                                    handleUpdateScopeItem(item.id, { quantity: e.target.value })
                                  }
                                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm disabled:bg-slate-100"
                                />
                              </div>
                              {draft.pricingMode === 'itemized' && (
                                <div>
                                  <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                    Valor Unit. (R$)
                                  </label>
                                  <DecimalValueInput
                                    disabled={item.included}
                                    value={item.included ? 0 : item.unitPriceBrl}
                                    placeholder={item.included ? 'Incluso' : 'Ex.: 1250,00'}
                                    onChange={(num) =>
                                      handleUpdateScopeItem(item.id, {
                                        unitPriceBrl: num,
                                      })
                                    }
                                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm placeholder:text-slate-400 disabled:bg-slate-100"
                                  />
                                </div>
                              )}
                            </div>
                            <div>
                              <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                Observação Técnica do Item
                              </label>
                              <input
                                type="text"
                                value={item.notes}
                                onChange={(e) =>
                                  handleUpdateScopeItem(item.id, { notes: e.target.value })
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs"
                              />
                            </div>
                          </div>
                        </div>
                      ))}
                    </div>
                  </section>

                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                    <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                      Prazo e Condições de Execução
                    </h3>
                    <div className="mt-4 space-y-4">
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Prazo Estimado
                        </label>
                        <input
                          type="text"
                          value={draft.execution.estimatedTerm}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              execution: { ...p.execution, estimatedTerm: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Início Previsto
                        </label>
                        <input
                          type="text"
                          value={draft.execution.expectedStart}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              execution: { ...p.execution, expectedStart: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Local de Execução
                        </label>
                        <input
                          type="text"
                          value={draft.execution.siteLocation}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              execution: { ...p.execution, siteLocation: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Condições de Execução
                        </label>
                        <textarea
                          rows={2}
                          value={draft.execution.conditions}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              execution: { ...p.execution, conditions: e.target.value },
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </section>
                </>
              )}

              {/* ================= ETAPA 3: INVESTIMENTO & PAGAMENTO ================= */}
              {editorStep === 3 && (
                <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                  <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <div>
                      <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                        Condições Comerciais — Investimento &amp; Pagamento
                      </h3>
                      <p className="text-xs text-walco-graphite-600">
                        Detalhe por blocos ou utilize o preço unitário dos itens da Etapa 2.
                      </p>
                    </div>
                    <div className="inline-flex rounded-xl border border-slate-200 bg-walco-surface p-1">
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, pricingMode: 'grouped' }))}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                          draft.pricingMode === 'grouped'
                            ? 'bg-walco-navy-900 text-white'
                            : 'text-walco-graphite-600'
                        }`}
                      >
                        <Layers className="h-3.5 w-3.5" />
                        <span>Por Bloco</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => setDraft((p) => ({ ...p, pricingMode: 'itemized' }))}
                        className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold ${
                          draft.pricingMode === 'itemized'
                            ? 'bg-walco-navy-900 text-white'
                            : 'text-walco-graphite-600'
                        }`}
                      >
                        <span>Por Item</span>
                      </button>
                    </div>
                  </div>

                  {draft.pricingMode === 'grouped' ? (
                    <div className="mt-4 space-y-3">
                      {draft.investmentItems.map((inv, idx) => (
                        <div
                          key={inv.id}
                          className="space-y-3 rounded-xl border border-slate-200 bg-walco-surface p-3.5"
                        >
                          <div>
                            <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                              Bloco {String(idx + 1).padStart(2, '0')} — Descrição
                            </label>
                            <input
                              type="text"
                              value={inv.description}
                              onChange={(e) =>
                                setDraft((p) => ({
                                  ...p,
                                  investmentItems: p.investmentItems.map((it) =>
                                    it.id === inv.id ? { ...it, description: e.target.value } : it
                                  ),
                                }))
                              }
                              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                            />
                          </div>
                          <div className="grid grid-cols-1 items-end gap-3 sm:grid-cols-12">
                            <div className="sm:col-span-4">
                              <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                Qtd.
                              </label>
                              <input
                                type="text"
                                value={inv.quantity}
                                onChange={(e) =>
                                  setDraft((p) => ({
                                    ...p,
                                    investmentItems: p.investmentItems.map((it) =>
                                      it.id === inv.id ? { ...it, quantity: e.target.value } : it
                                    ),
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm"
                              />
                            </div>
                            <div className="sm:col-span-6">
                              <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                                Valor (R$)
                              </label>
                              <DecimalValueInput
                                value={inv.valueBrl}
                                placeholder="Ex.: 25364,42"
                                onChange={(num) =>
                                  setDraft((p) => ({
                                    ...p,
                                    investmentItems: p.investmentItems.map((it) =>
                                      it.id === inv.id ? { ...it, valueBrl: num } : it
                                    ),
                                  }))
                                }
                                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400"
                              />
                            </div>
                            <div className="flex justify-end sm:col-span-2">
                              <button
                                type="button"
                                onClick={() =>
                                  setDraft((p) => ({
                                    ...p,
                                    investmentItems: p.investmentItems.filter(
                                      (it) => it.id !== inv.id
                                    ),
                                  }))
                                }
                                className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600"
                                aria-label="Remover bloco de investimento"
                              >
                                <Trash2 className="h-4 w-4" />
                              </button>
                            </div>
                          </div>
                        </div>
                      ))}

                      <button
                        type="button"
                        onClick={handleAddInvestmentItem}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 px-3 py-1.5 text-xs font-semibold text-walco-navy-900 hover:border-walco-navy-600"
                      >
                        <Plus className="h-3.5 w-3.5 text-walco-green-600" />
                        <span>Adicionar linha de investimento</span>
                      </button>
                    </div>
                  ) : (
                    <div className="mt-4 rounded-xl border border-slate-200 bg-walco-surface p-3.5 text-xs text-walco-graphite-600">
                      No modo <strong>Por Item</strong>, a Seção 4 do PDF exibe cada item da Etapa
                      2 com quantidade, valor unitário e subtotal.
                    </div>
                  )}

                  <div className="mt-5 grid grid-cols-1 gap-4 border-t border-slate-100 pt-4 sm:grid-cols-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Tipo de Desconto
                      </label>
                      <select
                        value={draft.discountType}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            discountType: e.target.value as 'brl' | 'percent',
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm"
                      >
                        <option value="brl">Valor Fixo (R$)</option>
                        <option value="percent">Percentual (%)</option>
                      </select>
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Desconto ({draft.discountType === 'percent' ? '%' : 'R$'})
                      </label>
                      <DecimalValueInput
                        value={draft.discountValue}
                        placeholder={draft.discountType === 'percent' ? 'Ex.: 5' : 'Ex.: 500,00'}
                        onChange={(num) => setDraft((p) => ({ ...p, discountValue: num }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm placeholder:text-slate-400"
                      />
                    </div>
                    <div className="rounded-xl border border-walco-green-500/35 bg-walco-green-500/10 p-3">
                      <div className="text-[10px] font-bold text-walco-green-800 uppercase">
                        Valor Total Final
                      </div>
                      <div className="text-lg font-extrabold text-walco-navy-900">
                        {formatCurrencyBrl(totals.totalBrl)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-4 space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Condição de Pagamento
                      </label>
                      <textarea
                        rows={2}
                        value={draft.payment.condition}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            payment: { ...p.payment, condition: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Dados de Cobrança / PIX
                      </label>
                      <textarea
                        rows={2}
                        value={draft.payment.billingInfo}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            payment: { ...p.payment, billingInfo: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                  </div>
                </section>
              )}

              {/* ================= ETAPA 4: GARANTIA, RESPONSABILIDADES & EMISSOR ================= */}
              {editorStep === 4 && (
                <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                  <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                    Garantia, Responsabilidades, Observações e Emissor
                  </h3>

                  <div className="mt-4 space-y-4">
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Garantia
                      </label>
                      <textarea
                        rows={3}
                        value={draft.warrantyText}
                        onChange={(e) => setDraft((p) => ({ ...p, warrantyText: e.target.value }))}
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Responsabilidades da {activeIssuerSnapshot.brandName}
                      </label>
                      <textarea
                        rows={3}
                        value={draft.responsibilities.walco}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            responsibilities: { ...p.responsibilities, walco: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Responsabilidades do Cliente
                      </label>
                      <textarea
                        rows={3}
                        value={draft.responsibilities.client}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            responsibilities: { ...p.responsibilities, client: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Itens Não Inclusos / Exclusões
                      </label>
                      <textarea
                        rows={3}
                        value={draft.responsibilities.exclusions}
                        onChange={(e) =>
                          setDraft((p) => ({
                            ...p,
                            responsibilities: { ...p.responsibilities, exclusions: e.target.value },
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                        Observações e Condições Gerais
                      </label>
                      <textarea
                        rows={3}
                        value={draft.generalNotesText}
                        onChange={(e) =>
                          setDraft((p) => ({ ...p, generalNotesText: e.target.value }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                      />
                    </div>

                    <div className="space-y-4 border-t border-slate-100 pt-4">
                      <p className="text-[11px] text-walco-graphite-600">
                        Dados preenchidos automaticamente a partir do cadastro da empresa{' '}
                        <strong className="text-walco-navy-900">
                          {activeIssuerSnapshot.brandName}
                        </strong>
                        . Você pode ajustá-los pontualmente para esta proposta.
                      </p>
                      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            Responsável {activeIssuerSnapshot.brandName} (Assinatura)
                          </label>
                          <input
                            type="text"
                            value={draft.issuer.name}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                issuer: { ...p.issuer, name: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            Cargo / Função
                          </label>
                          <input
                            type="text"
                            value={draft.issuer.roleTitle}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                issuer: { ...p.issuer, roleTitle: e.target.value },
                              }))
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            CREA / CFT (opcional)
                          </label>
                          <input
                            type="text"
                            value={draft.issuer.registration}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                issuer: { ...p.issuer, registration: e.target.value },
                              }))
                            }
                            placeholder="Omitido se vazio"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                            CNPJ {activeIssuerSnapshot.brandName} na Capa (opcional)
                          </label>
                          <input
                            type="text"
                            value={draft.issuer.companyRegistration}
                            onChange={(e) =>
                              setDraft((p) => ({
                                ...p,
                                issuer: { ...p.issuer, companyRegistration: e.target.value },
                              }))
                            }
                            placeholder="Omitido se vazio"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                          />
                        </div>
                      </div>
                      <div>
                        <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                          Endereço da Sede na Capa (opcional)
                        </label>
                        <input
                          type="text"
                          value={draft.issuer.companyAddress}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              issuer: { ...p.issuer, companyAddress: e.target.value },
                            }))
                          }
                          placeholder="Omitido se vazio"
                          className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                        />
                      </div>
                    </div>
                  </div>
                </section>
              )}

              {/* ================= ETAPA 5: ANEXOS TÉCNICOS (GERAÇÃO & PAYBACK) ================= */}
              {editorStep === 5 && draft.category !== 'solar_bess' && (
                <section className="rounded-2xl border border-slate-200/90 bg-white p-6 shadow-sm">
                  <div className="flex items-start gap-3">
                    <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-walco-navy-900 text-walco-green-400">
                      <Sun className="h-5 w-5" />
                    </span>
                    <div>
                      <h3 className="text-sm font-bold text-walco-navy-900 sm:text-base">
                        Anexos exclusivos de Energia Solar FV &amp; BESS
                      </h3>
                      <p className="mt-1 text-xs leading-relaxed text-walco-graphite-600">
                        Os anexos finais de <strong>Estimativa de Geração Fotovoltaica</strong> e{' '}
                        <strong>Estimativa de Payback (25 anos)</strong> são incluídos
                        exclusivamente e de forma obrigatória em propostas da categoria{' '}
                        <strong>Energia Solar FV &amp; BESS</strong>. Para a categoria atual (
                        <strong>{PROPOSAL_CATEGORY_LABELS[draft.category]}</strong>), o PDF será
                        gerado diretamente após a seção de Aceite.
                      </p>
                    </div>
                  </div>
                </section>
              )}

              {editorStep === 5 && draft.category === 'solar_bess' && (
                <div className="space-y-5">
                  <section
                    id="annex-tecnico-card"
                    className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6"
                  >
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-walco-navy-900">
                        <Sun className="h-5 w-5 text-walco-green-600" />
                        <span>Anexo Técnico Completo — Estimativa de Geração</span>
                        <span className="rounded-full bg-emerald-100 px-2.5 py-0.5 text-[10px] font-bold text-emerald-800 uppercase">
                          Obrigatório em Energia Solar FV/BESS
                        </span>
                      </div>

                    <div className="inline-flex rounded-lg border border-slate-200 bg-walco-surface p-0.5 text-[11px] font-semibold">
                      <button
                        type="button"
                        onClick={() => setAnnexMode('quick')}
                        className={`rounded-md px-2.5 py-1 ${
                          annexMode === 'quick'
                            ? 'bg-walco-navy-900 text-white'
                            : 'text-walco-graphite-600'
                        }`}
                      >
                        Lançar kWp / kW Agora
                      </button>
                      <button
                        type="button"
                        onClick={() => setAnnexMode('saved')}
                        className={`rounded-md px-2.5 py-1 ${
                          annexMode === 'saved'
                            ? 'bg-walco-navy-900 text-white'
                            : 'text-walco-graphite-600'
                        }`}
                      >
                        Simulação Salva ({solarSims.length})
                      </button>
                    </div>
                  </div>

                  {annexMode === 'saved' ? (
                    <div className="mt-4">
                      <select
                        value={draft.solarAttachment?.simulationId ?? ''}
                        onChange={(e) => handleSelectSolarSimulation(e.target.value)}
                        className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-walco-graphite-900"
                      >
                        <option value="">Selecionar simulação salva da Calculadora Solar...</option>
                        {solarSims.map((sim) => (
                          <option key={sim.id} value={sim.id}>
                            {sim.project_name} ({Number(sim.dc_power_kwp).toFixed(2)} kWp /{' '}
                            {Number(sim.ac_power_kw).toFixed(2)} kW •{' '}
                            {Math.round(Number(sim.monthly_kwh))} kWh/mês)
                          </option>
                        ))}
                      </select>
                    </div>
                  ) : (
                    <div className="mt-4 space-y-3">
                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div>
                          <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                            Módulos (kWp) *
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={quickDcKwp}
                            onChange={(e) => setQuickDcKwp(e.target.value)}
                            placeholder="Ex.: 12.6"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                            Inversor (kW) *
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={quickAcKw}
                            onChange={(e) => setQuickAcKw(e.target.value)}
                            placeholder="Ex.: 10"
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                            Cidade (CRESESB)
                          </label>
                          <select
                            value={quickCityKey}
                            onChange={(e) => setQuickCityKey(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            {SOLAR_CITIES.map((c) => (
                              <option key={c.key} value={c.key}>
                                {c.label} ({c.hsp.toFixed(2)})
                              </option>
                            ))}
                            <option value={CUSTOM_CITY_KEY}>Personalizado</option>
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                            Tarifa (R$/kWh)
                          </label>
                          <input
                            type="text"
                            inputMode="decimal"
                            value={quickTariffBrl}
                            onChange={(e) => setQuickTariffBrl(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </div>
                      </div>

                      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                        <div>
                          <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                            Orientação do Telhado
                          </label>
                          <select
                            value={quickOrientation}
                            onChange={(e) =>
                              setQuickOrientation(e.target.value as SolarOrientation)
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs"
                          >
                            {SOLAR_ORIENTATIONS.map((o) => (
                              <option key={o.key} value={o.key}>
                                {o.label}
                              </option>
                            ))}
                          </select>
                        </div>
                        <div>
                          <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                            Inclinação (°)
                          </label>
                          <input
                            type="number"
                            min={0}
                            max={45}
                            value={quickTiltDegrees}
                            onChange={(e) => setQuickTiltDegrees(e.target.value)}
                            className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                          />
                        </div>
                        {quickCityKey === CUSTOM_CITY_KEY ? (
                          <div>
                            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                              HSP Manual
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={quickCustomHsp}
                              onChange={(e) => setQuickCustomHsp(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </div>
                        ) : (
                          <div>
                            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                              PR Base (%)
                            </label>
                            <input
                              type="text"
                              inputMode="decimal"
                              value={quickPrPercent}
                              onChange={(e) => setQuickPrPercent(e.target.value)}
                              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                            />
                          </div>
                        )}
                      </div>

                      <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-walco-surface p-3 sm:flex-row sm:items-center">
                        <div className="text-xs text-walco-graphite-600">
                          {quickSolarPreview.isValid ? (
                            <>
                              <strong className="text-walco-navy-900">
                                {Math.round(quickSolarPreview.monthlyKwh).toLocaleString('pt-BR')}{' '}
                                kWh/mês
                              </strong>{' '}
                              • Econ. est.{' '}
                              <strong className="text-walco-green-700">
                                {formatCurrencyBrl(quickSolarPreview.monthlySavingsBrl)}/mês
                              </strong>{' '}
                              • Overload {quickSolarPreview.overloadPercent.toFixed(1)}%
                            </>
                          ) : (
                            <span>Informe kWp e kW acima para calcular e anexar o estudo solar.</span>
                          )}
                        </div>

                        <button
                          type="button"
                          disabled={savingQuickAnnex || !quickSolarPreview.isValid}
                          onClick={() => void handleGenerateAndAttachQuickSolar()}
                          className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-50"
                        >
                          {savingQuickAnnex ? (
                            <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
                          ) : (
                            <Sparkles className="h-3.5 w-3.5 text-walco-green-400" />
                          )}
                          <span>Gerar, Salvar e Anexar na Proposta</span>
                        </button>
                      </div>
                    </div>
                  )}

                    {draft.solarAttachment ? (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-walco-green-500/35 bg-walco-green-500/10 px-3.5 py-2.5 text-xs text-walco-navy-900">
                        <span>
                          <strong>Anexo de Geração ativo:</strong> {draft.solarAttachment.projectName} —{' '}
                          {draft.solarAttachment.dcPowerKwp.toFixed(2)} kWp /{' '}
                          {draft.solarAttachment.acPowerKw.toFixed(2)} kW • Estimativa{' '}
                          {Math.round(draft.solarAttachment.monthlyKwh).toLocaleString('pt-BR')}{' '}
                          kWh/mês
                        </span>
                        <span className="rounded-full bg-white px-2.5 py-0.5 text-[10px] font-bold text-emerald-800">
                          Incluído automaticamente no PDF
                        </span>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs font-medium text-amber-700">
                        Obrigatório: lance os dados de kWp/kW acima ou selecione uma simulação salva
                        para liberar a geração do PDF desta proposta solar.
                      </p>
                    )}
                  </section>

                  {/* Card Payback 25 Anos (Lei 14.300) */}
                  <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
                    <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                      <div className="flex flex-wrap items-center gap-2 text-sm font-bold text-walco-navy-900">
                        <TrendingUp className="h-5 w-5 text-walco-green-600" />
                        <span>Anexo Técnico — Estimativa de Payback (25 Anos • Lei 14.300)</span>
                      </div>
                      <span className="rounded-full bg-walco-surface px-2.5 py-0.5 text-[10px] font-bold text-walco-navy-900 uppercase">
                        Calculado sobre Valor Total ({formatCurrencyBrl(totals.totalBrl)})
                      </span>
                    </div>

                    <p className="mt-1 text-xs text-walco-graphite-600">
                      Ajuste as premissas financeiras e regulatórias abaixo. A última página do PDF
                      trará fluxo de caixa acumulado, payback simples/descontado, ROI, TIR, VPL e
                      tabela de 25 anos.
                    </p>

                    <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                      <div>
                        <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                          Reajuste Anual da Tarifa (%)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="30"
                          value={resolvedPaybackConfig.tariffEscalationPercent}
                          onChange={(e) =>
                            updatePaybackConfig({
                              tariffEscalationPercent: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                          Degradação Módulos (%/ano)
                        </label>
                        <input
                          type="number"
                          step="0.05"
                          min="0"
                          max="5"
                          value={resolvedPaybackConfig.panelDegradationPercent}
                          onChange={(e) =>
                            updatePaybackConfig({
                              panelDegradationPercent: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                          Autoconsumo Simultâneo (%)
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="100"
                          value={resolvedPaybackConfig.simultaneousConsumptionPercent}
                          onChange={(e) =>
                            updatePaybackConfig({
                              simultaneousConsumptionPercent: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                          Parcela Fio B na Tarifa (%)
                        </label>
                        <input
                          type="number"
                          step="1"
                          min="0"
                          max="100"
                          value={resolvedPaybackConfig.fioBSharePercent}
                          onChange={(e) =>
                            updatePaybackConfig({
                              fioBSharePercent: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                          Manutenção O&amp;M (%/ano invest.)
                        </label>
                        <input
                          type="number"
                          step="0.1"
                          min="0"
                          max="10"
                          value={resolvedPaybackConfig.annualMaintenancePercent}
                          onChange={(e) =>
                            updatePaybackConfig({
                              annualMaintenancePercent: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>

                      <div>
                        <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                          Taxa de Desconto / TMA (% a.a.)
                        </label>
                        <input
                          type="number"
                          step="0.5"
                          min="0"
                          max="40"
                          value={resolvedPaybackConfig.discountRatePercent}
                          onChange={(e) =>
                            updatePaybackConfig({
                              discountRatePercent: Number(e.target.value) || 0,
                            })
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-sm"
                        />
                      </div>
                    </div>

                    {totals.totalBrl <= 0 ? (
                      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-950">
                        <span>
                          Informe o investimento total na <strong>Etapa 3 (Investimento)</strong>{' '}
                          para calcular o payback e liberar o PDF.
                        </span>
                        <button
                          type="button"
                          onClick={() => setEditorStep(3)}
                          className="rounded-lg bg-amber-900 px-3 py-1 text-[11px] font-bold text-white hover:bg-amber-800"
                        >
                          Ir para Etapa 3
                        </button>
                      </div>
                    ) : paybackPreview?.isValid ? (
                      <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                        <div className="rounded-xl bg-walco-navy-950 p-3 text-white">
                          <div className="text-[10px] font-bold tracking-wider text-walco-green-400 uppercase">
                            Payback Simples
                          </div>
                          <div className="mt-1 text-base font-extrabold">
                            {paybackPreview.simplePaybackLabel}
                          </div>
                          <div className="mt-0.5 text-[10px] text-slate-300">
                            Descontado: {paybackPreview.discountedPaybackLabel}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-walco-surface p-3">
                          <div className="text-[10px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                            Economia Est. 25 Anos
                          </div>
                          <div className="mt-1 text-base font-extrabold text-emerald-700">
                            {formatCurrencyBrl(paybackPreview.totalNetSavings25yBrl)}
                          </div>
                          <div className="mt-0.5 text-[10px] text-walco-graphite-600">
                            Lucro Líquido: {formatCurrencyBrl(paybackPreview.netProfit25yBrl)}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-walco-surface p-3">
                          <div className="text-[10px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                            ROI &amp; TIR Estimada
                          </div>
                          <div className="mt-1 text-base font-extrabold text-walco-navy-900">
                            {paybackPreview.roi25yPercent.toFixed(0)}% ROI
                          </div>
                          <div className="mt-0.5 text-[10px] text-walco-graphite-600">
                            TIR:{' '}
                            {paybackPreview.irrPercent !== null
                              ? `${paybackPreview.irrPercent.toFixed(1).replace('.', ',')}% a.a.`
                              : 'N/A'}
                          </div>
                        </div>

                        <div className="rounded-xl border border-slate-200 bg-walco-surface p-3">
                          <div className="text-[10px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                            VPL Estimado (TMA {resolvedPaybackConfig.discountRatePercent}%)
                          </div>
                          <div className="mt-1 text-base font-extrabold text-walco-navy-900">
                            {formatCurrencyBrl(paybackPreview.npvBrl)}
                          </div>
                          <div className="mt-0.5 text-[10px] text-walco-graphite-600">
                            Ano 1 líq.: {formatCurrencyBrl(paybackPreview.year1NetSavingsBrl)}
                          </div>
                        </div>
                      </div>
                    ) : (
                      <p className="mt-3 text-xs text-walco-graphite-600">
                        Gere ou selecione o Anexo Técnico de Geração acima para visualizar o
                        cálculo completo de Payback.
                      </p>
                    )}
                  </section>
                </div>
              )}

              {/* Navegação inferior do Stepper */}
              <div className="flex items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white px-5 py-3.5 shadow-xs">
                <button
                  type="button"
                  disabled={editorStep === 0}
                  onClick={() => setEditorStep((s) => Math.max(0, s - 1) as EditorStep)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 px-3.5 py-2 text-xs font-bold text-walco-navy-900 hover:bg-walco-surface disabled:opacity-40"
                >
                  <ArrowLeft className="h-3.5 w-3.5" />
                  <span>Etapa Anterior</span>
                </button>

                <span className="text-xs font-semibold text-slate-400">
                  {editorStep === 0 ? 'Etapa 0 (Interno) de 5' : `Etapa ${editorStep} de 5`}
                </span>

                {editorStep < 5 ? (
                  <button
                    type="button"
                    onClick={() => setEditorStep((s) => Math.min(5, s + 1) as EditorStep)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-walco-navy-800"
                  >
                    <span>Próxima Etapa</span>
                    <ArrowRight className="h-3.5 w-3.5 text-walco-green-400" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={() => void handleExportPdf()}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
                  >
                    <Download className="h-3.5 w-3.5" />
                    <span>Gerar PDF Final</span>
                  </button>
                )}
              </div>
            </div>

            {/* Coluna Direita Sticky: Prévia Executiva ao Vivo */}
            <aside className="lg:col-span-4">
              <div className="sticky top-24 space-y-4 rounded-2xl border border-slate-200/90 bg-walco-navy-950 p-5 text-white shadow-lg">
                <div className="flex items-center justify-between border-b border-white/10 pb-3">
                  <div>
                    <div className="text-[10px] font-bold tracking-[0.16em] text-walco-green-400 uppercase">
                      Prévia Executiva
                    </div>
                    <div className="mt-0.5 text-sm font-bold text-white">
                      {draft.proposalNumber}
                    </div>
                  </div>
                  <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                    Val.: {formatIsoDateBr(draft.validUntil)}
                  </span>
                </div>

                <div className="space-y-2 text-xs">
                  <div>
                    <span className="text-slate-400">Emissora:</span>{' '}
                    <strong className="text-white">{activeIssuerSnapshot.brandName}</strong>{' '}
                    <span className="text-slate-400">({activeIssuerSnapshot.proposalPrefix})</span>
                  </div>
                  <div>
                    <span className="text-slate-400">Etapa:</span>{' '}
                    <strong className="text-walco-green-400">
                      {getStageLabel(draft.status, stages)}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Cliente:</span>{' '}
                    <strong className="text-white">
                      {draft.client.name.trim() || 'Não informado'}
                    </strong>
                  </div>
                  <div>
                    <span className="text-slate-400">Escopo:</span>{' '}
                    <span className="text-slate-200">{draft.scopeItems.length} item(ns)</span> •{' '}
                    <span className="text-walco-green-400">
                      {draft.pricingMode === 'grouped'
                        ? 'Invest. por Bloco'
                        : 'Precificação por Item'}
                    </span>
                  </div>
                </div>

                <div className="rounded-xl border border-walco-green-500/35 bg-white/[0.05] p-4">
                  <div className="text-[11px] font-bold tracking-wider text-slate-300 uppercase">
                    Investimento Total
                  </div>
                  <div className="mt-1 text-2xl font-extrabold text-walco-green-400">
                    {formatCurrencyBrl(totals.totalBrl)}
                  </div>
                  {totals.discountBrl > 0 && (
                    <div className="mt-1 text-[11px] text-amber-300">
                      Subtotal {formatCurrencyBrl(totals.subtotalBrl)} • Desc.{' '}
                      {formatCurrencyBrl(totals.discountBrl)}
                    </div>
                  )}
                  {draft.options.showAmountInWords && (
                    <p className="mt-2 text-[11px] leading-relaxed text-slate-300 italic">
                      ({amountInWords})
                    </p>
                  )}
                </div>

                {draft.costSheet &&
                  (() => {
                    const costGrand = computeCostSheetTotals(draft.costSheet).grandTotal;
                    if (Math.abs(costGrand - totals.totalBrl) < 0.01) return null;
                    return (
                      <div className="rounded-xl border border-amber-400/50 bg-amber-500/15 p-3 text-[11px] text-amber-200">
                        <div className="flex items-start gap-1.5 font-bold text-amber-300">
                          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                          <span>Etapa 0 não aplicada nesta proposta</span>
                        </div>
                        <p className="mt-1 leading-snug">
                          Total da Etapa 0:{' '}
                          <strong className="text-white">{formatCurrencyBrl(costGrand)}</strong>{' '}
                          (atual na proposta: {formatCurrencyBrl(totals.totalBrl)}).
                        </p>
                        {editorStep !== 0 && (
                          <button
                            type="button"
                            onClick={() => setEditorStep(0)}
                            className="mt-2 w-full rounded-lg bg-amber-400 px-2.5 py-1 text-[11px] font-bold text-walco-navy-950 hover:bg-amber-300"
                          >
                            Ir para Etapa 0 e Sincronizar
                          </button>
                        )}
                      </div>
                    );
                  })()}

                <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-slate-300">
                  <div className="font-bold text-white">Estrutura do PDF selecionado:</div>
                  <div>
                    •{' '}
                    {draft.options.includeCover
                      ? `Capa Executiva ${activeIssuerSnapshot.brandName} ativa`
                      : 'Formato compacto direto (sem capa)'}
                  </div>
                  <div>• Seções 1 a 9 (Apresentação ao Aceite)</div>
                  {draft.options.includeMethodology && <div>• Metodologia de Execução (5 etapas)</div>}
                  {draft.category === 'solar_bess' ? (
                    <>
                      {draft.solarAttachment ? (
                        <div className="text-walco-green-400">
                          • Anexo Geração Solar ({draft.solarAttachment.dcPowerKwp.toFixed(2)} kWp /{' '}
                          {draft.solarAttachment.acPowerKw.toFixed(2)} kW)
                        </div>
                      ) : (
                        <div className="text-amber-300">
                          • Anexo Técnico de Geração obrigatório pendente (Etapa 5)
                        </div>
                      )}
                      {paybackPreview?.isValid ? (
                        <div className="text-walco-green-400">
                          • Anexo Payback 25 anos ({paybackPreview.simplePaybackLabel})
                        </div>
                      ) : (
                        <div className="text-amber-300">
                          • Anexo Payback obrigatório (preencha Investimento + Geração)
                        </div>
                      )}
                    </>
                  ) : (
                    <div className="text-slate-300">
                      • Sem anexos solares (categoria não solar)
                    </div>
                  )}
                </div>

                <div className="space-y-2 pt-1">
                  <button
                    type="button"
                    disabled={exportingPdf}
                    onClick={() => void handleExportPdf()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-green-500 px-4 py-3 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400 disabled:opacity-60"
                  >
                    <Download className="h-4 w-4" />
                    <span>Baixar PDF Profissional</span>
                  </button>

                  {canEdit && (
                    <button
                      type="button"
                      disabled={saving}
                      onClick={() => void handleSaveProposal()}
                      className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold text-white hover:bg-white/10 disabled:opacity-60"
                    >
                      <Save className="h-4 w-4 text-walco-green-400" />
                      <span>{draft.id ? 'Atualizar Cartão no Quadro' : 'Salvar no Quadro'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => void handleCopyWhatsapp()}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 hover:bg-white/10"
                  >
                    <MessageSquareShare className="h-3.5 w-3.5 text-walco-green-400" />
                    <span>Copiar Resumo p/ WhatsApp</span>
                  </button>
                </div>
              </div>
            </aside>
          </div>
        </div>
      )}

      {/* ===================================================================== */}
      {/* MODAIS: DETALHES DO CARTÃO, MOTIVO DA PERDA, COLUNAS E PREÇOS         */}
      {/* ===================================================================== */}
      {selectedCard && (
        <ProposalCardModal
          record={selectedCard}
          stages={stages}
          assignees={assignees}
          currentUserId={profile?.id ?? ''}
          currentUserName={profile?.full_name ?? 'Equipe Walco'}
          isAdmin={isAdmin}
          canEdit={canEdit}
          readOnlyClient={isClient}
          onClose={() => setSelectedCardId(null)}
          onOpenEditor={handleLoadRecordInEditor}
          onExportPdf={(rec) => void handleExportPdf(mergeDraftPayload(rec))}
          onDuplicate={(rec) => void handleDuplicateRecord(rec)}
          onDelete={(rec) => void handleDeleteRecord(rec)}
          onMoveStage={handleMoveCardStage}
          onUpdateMeta={handleUpdateCardMeta}
        />
      )}

      <ConfirmDialogModal
        open={confirmReplaceWithBill !== null}
        title="Substituir orçamento existente pelo cálculo da fatura?"
        description="Esta proposta já possui orçamento/valores preenchidos. Substituir irá sobrescrever o Escopo (Etapa 2), o Investimento (Etapa 3) e o Anexo de Geração Solar com o dimensionamento automático da fatura. Se quiser manter o orçamento da Etapa 0, clique em Cancelar e use 'Usar Somente Cliente & Tarifa'."
        highlightText={`Novo dimensionamento estimado pela fatura: ${autoBudgetPreview.dcPowerKwp.toFixed(2).replace('.', ',')} kWp • ${formatCurrencyBrl(autoBudgetPreview.totalBrl)}`}
        confirmLabel="Substituir Orçamento"
        variant="warning"
        onConfirm={() => {
          const withClient = Boolean(confirmReplaceWithBill);
          setConfirmReplaceWithBill(null);
          void handleApplyAutoBudgetAndClient(withClient);
        }}
        onCancel={() => setConfirmReplaceWithBill(null)}
      />

      <ConfirmDialogModal
        open={Boolean(proposalToDelete)}
        title="Excluir cartão/proposta?"
        description="Esta ação remove permanentemente o cartão e todos os dados vinculados a ele. Não poderá ser desfeita."
        highlightText={
          proposalToDelete
            ? `${proposalToDelete.proposal_number} — ${proposalToDelete.client_name}`
            : undefined
        }
        confirmLabel="Excluir Permanentemente"
        variant="danger"
        loading={deletingProposal}
        onConfirm={() => void confirmDeleteRecord()}
        onCancel={() => {
          if (!deletingProposal) setProposalToDelete(null);
        }}
      />

      {pendingLossMove && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/75 p-4 backdrop-blur-sm"
          onClick={() => setPendingLossMove(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-rose-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center gap-2.5 text-rose-900">
              <AlertTriangle className="h-5 w-5 shrink-0 text-rose-600" />
              <h3 className="text-base font-bold">Registrar Motivo da Perda</h3>
            </div>
            <p className="mt-2 text-xs text-walco-graphite-600">
              Você está movendo <strong>{pendingLossMove.record.client_name}</strong> para{' '}
              <strong>{getStageLabel(pendingLossMove.targetSlug, stages)}</strong>. Informe o motivo
              para histórico comercial:
            </p>
            <textarea
              rows={3}
              autoFocus
              value={pendingLossMove.reason}
              onChange={(e) =>
                setPendingLossMove((p) => (p ? { ...p, reason: e.target.value } : null))
              }
              placeholder="Ex.: Preço acima do concorrente, cliente adiou o investimento, escopo alterado..."
              className="mt-3 w-full rounded-xl border border-slate-300 px-3 py-2 text-xs text-walco-graphite-900 focus:border-rose-400 focus:outline-none"
            />
            <div className="mt-4 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingLossMove(null)}
                className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={savingLossMove}
                onClick={() => void handleConfirmLossMove()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-rose-700 px-4 py-2 text-xs font-bold text-white hover:bg-rose-600 disabled:opacity-60"
              >
                {savingLossMove && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Confirmar Movimentação</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {isAdmin && stagesModalOpen && (
        <KanbanStagesManagerModal
          stages={stages}
          onClose={() => setStagesModalOpen(false)}
          onRefreshStages={async () => {
            await loadStages();
            await loadHistory();
          }}
        />
      )}

      {pricingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-walco-navy-900">
                  Tabela de Preços Pré-configurados (Orçamento Automático)
                </h3>
                <p className="text-xs text-walco-graphite-600">
                  Defina custos e margem padrão para geração automática por kWh/mês.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPricingModalOpen(false)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Modelo / Descrição do Módulo
                </label>
                <input
                  type="text"
                  value={pricingDraft.moduleName}
                  onChange={(e) =>
                    setPricingDraft((p) => ({ ...p, moduleName: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Potência do Módulo (Wp)
                  </label>
                  <input
                    type="number"
                    min={250}
                    step={5}
                    value={pricingDraft.moduleWp}
                    onChange={(e) =>
                      setPricingDraft((p) => ({ ...p, moduleWp: Number(e.target.value) || 585 }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Custo por Módulo (R$/un)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={1}
                    value={pricingDraft.modulePriceBrl}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        modulePriceBrl: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Inversor (R$/kW CA)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={pricingDraft.inverterPricePerKwBrl}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        inverterPricePerKwBrl: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Estrutura de Fixação (R$/módulo)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={pricingDraft.structurePricePerModuleBrl}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        structurePricePerModuleBrl: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Proteções + Cabos + String Box (R$/kWp)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={10}
                    value={pricingDraft.bosProtectionPricePerKwpBrl}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        bosProtectionPricePerKwpBrl: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Mão de Obra Instalação (R$/módulo)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={5}
                    value={pricingDraft.laborPricePerModuleBrl}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        laborPricePerModuleBrl: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Projeto / ART / Homologação Fixo (R$)
                  </label>
                  <input
                    type="number"
                    min={0}
                    step={50}
                    value={pricingDraft.engineeringFixedBrl}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        engineeringFixedBrl: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Margem Comercial + Impostos (%)
                  </label>
                  <input
                    type="number"
                    min={0}
                    max={80}
                    step={0.5}
                    value={pricingDraft.marginAndTaxPercent}
                    onChange={(e) =>
                      setPricingDraft((p) => ({
                        ...p,
                        marginAndTaxPercent: Number(e.target.value) || 0,
                      }))
                    }
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-4">
              <button
                type="button"
                onClick={() => setPricingDraft(DEFAULT_SOLAR_PRICING_CONFIG)}
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-walco-navy-900"
              >
                Restaurar Padrões
              </button>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPricingModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingPricing}
                  onClick={() => void handleSavePricingConfig()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white"
                >
                  {savingPricing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
                  ) : (
                    <Save className="h-3.5 w-3.5 text-walco-green-400" />
                  )}
                  <span>Salvar Tabela de Preços</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
