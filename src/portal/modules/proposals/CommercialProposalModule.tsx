import { useCallback, useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import {
  AlertCircle,
  ArrowDown,
  ArrowUp,
  Calculator,
  CheckCircle2,
  ChevronDown,
  Copy,
  Download,
  FilePlus2,
  FileText,
  FileUp,
  FolderOpen,
  Layers,
  Loader2,
  MessageSquareShare,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Settings2,
  Sparkles,
  Sun,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  CUSTOM_CITY_KEY,
  findBestMatchingCityKey,
  SOLAR_CITIES,
  SOLAR_ORIENTATIONS,
  type SolarOrientation,
} from '../solar-calculator/solarCities';
import { calculateSolarEstimate } from '../solar-calculator/solarMath';
import {
  listSolarSimulations,
  saveSolarSimulation,
  type SolarSimulationRecord,
} from '../solar-calculator/solarSimulationsService';
import { parseEnergyBillFile, type ParsedEnergyBill } from './billParserService';
import {
  calculateAutoSolarBudget,
  CONNECTION_PHASE_LABELS,
  type ConnectionPhase,
} from './proposalAutoSizing';
import { exportCommercialProposalPdf } from './proposalPdfExporter';
import {
  DEFAULT_SOLAR_PRICING_CONFIG,
  loadSolarPricingConfig,
  readLocalSolarPricingConfig,
  saveSolarPricingConfig,
  type SolarPricingConfig,
} from './proposalPricingService';
import {
  deleteCommercialProposal,
  duplicateCommercialProposal,
  listCommercialProposals,
  mergeDraftPayload,
  saveCommercialProposal,
  updateProposalStatus,
} from './proposalsService';
import {
  buildProposalWhatsappSummary,
  computeProposalTotals,
  createProposalFromTemplate,
  formatCurrencyBrl,
  formatIsoDateBr,
  getCoverThemesForCategory,
  getDefaultCoverThemeForCategory,
  numberToBrlWords,
  PROPOSAL_CATEGORY_LABELS,
  PROPOSAL_STATUS_CLASSES,
  PROPOSAL_STATUS_LABELS,
} from './proposalTemplates';
import type {
  ProposalCategory,
  ProposalDraft,
  ProposalScopeItem,
  ProposalStatus,
  ProposalTemplateKey,
  SavedCommercialProposal,
} from './proposalTypes';

const DRAFT_STORAGE_KEY = 'walco_commercial_proposal_draft_v1';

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
        return {
          ...parsed,
          category,
          options: {
            ...parsed.options,
            coverTheme: safeTheme,
          },
        };
      }
    }
  } catch {
    // Ignora falha de leitura no sessionStorage
  }
  return createProposalFromTemplate('adequacao_rsd', issuerName);
}

function makeItemId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

export function CommercialProposalModule() {
  const { profile, canAccessModule } = useAuth();
  const canEdit = canAccessModule('propostas', 'edit');

  const [draft, setDraft] = useState<ProposalDraft>(() =>
    readInitialDraft(profile?.full_name ?? '')
  );

  // Preenche o nome do emissor automaticamente se estiver vazio e o profile carregar depois
  useEffect(() => {
    if (profile?.full_name && !draft.issuer.name.trim()) {
      setDraft((prev) => ({
        ...prev,
        issuer: { ...prev.issuer, name: profile.full_name },
      }));
    }
  }, [profile?.full_name, draft.issuer.name]);

  // Persiste o rascunho no sessionStorage para nunca perder dados ao trocar de aba
  useEffect(() => {
    try {
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignora erro caso armazenamento esteja cheio
    }
  }, [draft]);

  const [history, setHistory] = useState<SavedCommercialProposal[]>([]);
  const [historyLoading, setHistoryLoading] = useState(true);
  const [historyError, setHistoryError] = useState<string | null>(null);
  const [historySearch, setHistorySearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | ProposalStatus>('all');

  const [solarSims, setSolarSims] = useState<SolarSimulationRecord[]>([]);
  const [annexMode, setAnnexMode] = useState<'saved' | 'quick'>('quick');
  const [quickDcKwp, setQuickDcKwp] = useState('');
  const [quickAcKw, setQuickAcKw] = useState('');
  const [quickCityKey, setQuickCityKey] = useState(SOLAR_CITIES[0].key);
  const [quickCustomHsp, setQuickCustomHsp] = useState('5.15');
  const [quickOrientation, setQuickOrientation] = useState<SolarOrientation>('norte');
  const [quickTiltDegrees, setQuickTiltDegrees] = useState('15');
  const [quickPrPercent, setQuickPrPercent] = useState('79');
  const [quickTariffBrl, setQuickTariffBrl] = useState('1.10');
  const [savingQuickAnnex, setSavingQuickAnnex] = useState(false);

  // Assistente Inteligente Solar (Leitor de Fatura por IA + Orçamento Automático por Consumo)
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
  const [parsingBill, setParsingBill] = useState(false);
  const [billParseError, setBillParseError] = useState<string | null>(null);
  const [parsedBill, setParsedBill] = useState<ParsedEnergyBill | null>(null);

  const [saving, setSaving] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [busyRecordId, setBusyRecordId] = useState<string | null>(null);
  const [toast, setToast] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);

  useEffect(() => {
    void loadSolarPricingConfig().then(({ config }) => {
      setPricingConfig(config);
      setPricingDraft(config);
    });
  }, []);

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
      tiltDegrees: Number(quickTiltDegrees.replace(',', '.')) || 15,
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
      tiltDegrees: Number(autoTiltDegrees.replace(',', '.')) || 15,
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

  useEffect(() => {
    void loadHistory();
    void listSolarSimulations(false).then(({ data }) => {
      setSolarSims(data);
    });
  }, [loadHistory]);

  const filteredHistory = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return history.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) return false;
      if (!q) return true;
      return (
        item.proposal_number.toLowerCase().includes(q) ||
        item.client_name.toLowerCase().includes(q) ||
        item.title.toLowerCase().includes(q)
      );
    });
  }, [history, historySearch, statusFilter]);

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

  const handleApplyTemplate = (key: ProposalTemplateKey) => {
    const fresh = createProposalFromTemplate(
      key,
      profile?.full_name ?? draft.issuer.name,
      history.length + 1
    );
    if (draft.client.name.trim() && !draft.id) {
      fresh.client = { ...draft.client };
    }
    setDraft(fresh);
    setToast({
      type: 'ok',
      text: `Modelo "${PROPOSAL_CATEGORY_LABELS[fresh.category]}" carregado com capas exclusivas da categoria.`,
    });
  };

  const handleNewBlankProposal = () => {
    const fresh = createProposalFromTemplate(
      'adequacao_rsd',
      profile?.full_name ?? '',
      history.length + 1
    );
    setDraft(fresh);
    setToast({ type: 'ok', text: 'Nova proposta iniciada.' });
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
      text: `Fatura lida com IA (${data.utilityCompany || 'Concessionária'}): média ${data.averageMonthlyKwh} kWh/mês. Clique para aplicar à proposta!`,
    });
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
        parsedBill.city && parsedBill.state ? `${parsedBill.city}/${parsedBill.state}` : parsedBill.city,
        parsedBill.consumerUnitCode ? `UC ${parsedBill.consumerUnitCode}` : '',
      ].filter(Boolean);
      if (addrParts.length > 0) nextClient.address = addrParts.join(' • ');
    }

    const projectLabel = nextClient.name.trim()
      ? `${draft.id ? draft.proposalNumber : baseSolar.proposalNumber} — ${nextClient.name.trim()}`
      : `Usina ${autoBudgetPreview.dcPowerKwp.toFixed(2).replace('.', ',')} kWp (${autoBudgetPreview.cityLabel})`;

    let simulationId = `local-${Date.now()}`;
    const tiltVal = Number(autoTiltDegrees.replace(',', '.')) || 15;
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
      issueDate: prev.issueDate || baseSolar.issueDate,
      validUntil: prev.validUntil || baseSolar.validUntil,
      status: prev.status,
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
        coverTheme: 'solar-telhado',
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
        text: 'Informe o nome do Cliente / Empresa antes de salvar a proposta.',
      });
      return;
    }
    if (!draft.title.trim()) {
      setToast({
        type: 'err',
        text: 'Informe o título / objeto da proposta.',
      });
      return;
    }

    setSaving(true);
    setToast(null);
    const { item, error } = await saveCommercialProposal(profile.id, draft);
    setSaving(false);

    if (error || !item) {
      setToast({
        type: 'err',
        text: `Não foi possível salvar a proposta: ${error ?? 'erro desconhecido'}`,
      });
      return;
    }

    setDraft(mergeDraftPayload(item));
    setToast({
      type: 'ok',
      text: `Proposta ${item.proposal_number} salva no histórico com sucesso.`,
    });
    await loadHistory();
  };

  const handleGenerateAndAttachQuickSolar = async () => {
    const dc = Number(quickDcKwp.replace(',', '.'));
    const ac = Number(quickAcKw.replace(',', '.'));
    const pr = Number(quickPrPercent.replace(',', '.')) || 79;
    const tariff = Number(quickTariffBrl.replace(',', '.')) || 1.1;
    const tilt = Number(quickTiltDegrees.replace(',', '.')) || 15;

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
      text: `Anexo Técnico gerado (${dc.toFixed(2)} kWp / ${ac.toFixed(2)} kW) e anexado ao final da proposta!`,
    });
  };

  const handleExportPdf = async (targetDraft: ProposalDraft = draft) => {
    const hasAnnex = Boolean(
      targetDraft.options.includeSolarAttachment && targetDraft.solarAttachment
    );
    if (!hasAnnex) {
      const proceed = window.confirm(
        'Esta proposta ainda não possui o Anexo Técnico (Estimativa de Geração Solar).\n\nDeseja gerar o PDF mesmo assim sem o Anexo Técnico?\n(Clique em Cancelar para preencher ou selecionar os dados de kWp/kW antes.)'
      );
      if (!proceed) {
        document
          .getElementById('annex-tecnico-card')
          ?.scrollIntoView({ behavior: 'smooth', block: 'center' });
        return;
      }
    }

    setExportingPdf(true);
    setToast(null);
    try {
      const fileName = await exportCommercialProposalPdf(targetDraft);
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

  const handleLoadRecord = (record: SavedCommercialProposal) => {
    setDraft(mergeDraftPayload(record));
    window.scrollTo({ top: 0, behavior: 'smooth' });
    setToast({
      type: 'ok',
      text: `Proposta ${record.proposal_number} carregada para edição.`,
    });
  };

  const handleDuplicateRecord = async (record: SavedCommercialProposal) => {
    if (!canEdit || !profile) return;
    setBusyRecordId(record.id);
    const { item, error } = await duplicateCommercialProposal(profile.id, record);
    setBusyRecordId(null);
    if (error || !item) {
      setToast({ type: 'err', text: `Erro ao duplicar: ${error ?? 'falha'}` });
      return;
    }
    setDraft(mergeDraftPayload(item));
    setToast({
      type: 'ok',
      text: `Cópia ${item.proposal_number} criada e carregada para edição.`,
    });
    await loadHistory();
  };

  const handleStatusChangeRecord = async (
    record: SavedCommercialProposal,
    nextStatus: ProposalStatus
  ) => {
    if (!canEdit) return;
    setBusyRecordId(record.id);
    const { error } = await updateProposalStatus(record.id, nextStatus);
    setBusyRecordId(null);
    if (error) {
      setToast({ type: 'err', text: `Erro ao atualizar status: ${error}` });
      return;
    }
    if (draft.id === record.id) {
      setDraft((prev) => ({ ...prev, status: nextStatus }));
    }
    await loadHistory();
  };

  const handleDeleteRecord = async (record: SavedCommercialProposal) => {
    if (!canEdit) return;
    const confirmed = window.confirm(
      `Excluir permanentemente a proposta ${record.proposal_number} (${record.client_name})?`
    );
    if (!confirmed) return;
    setBusyRecordId(record.id);
    const { error } = await deleteCommercialProposal(record.id);
    setBusyRecordId(null);
    if (error) {
      setToast({ type: 'err', text: `Erro ao excluir: ${error}` });
      return;
    }
    if (draft.id === record.id) {
      setDraft((prev) => ({ ...prev, id: undefined }));
    }
    setToast({ type: 'ok', text: `Proposta ${record.proposal_number} excluída.` });
    await loadHistory();
  };

  return (
    <div className="space-y-6">
      {/* Barra superior de modelos e ações rápidas */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <span className="inline-flex items-center gap-1.5 rounded-full bg-walco-navy-900 px-3 py-1 text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
                <FileText className="h-3.5 w-3.5" />
                <span>Modelo Comercial Walco</span>
              </span>
              {draft.id && (
                <span className="rounded-full border border-walco-green-500/40 bg-walco-green-500/15 px-2.5 py-0.5 text-[11px] font-semibold text-walco-green-800">
                  Editando registro salvo
                </span>
              )}
              <span
                className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                  PROPOSAL_STATUS_CLASSES[draft.status]
                }`}
              >
                {PROPOSAL_STATUS_LABELS[draft.status]}
              </span>
            </div>
            <h2 className="mt-2 text-lg font-bold text-walco-navy-900 sm:text-xl">
              Gerador de Propostas Comerciais e Técnicas
            </h2>
            <p className="text-xs text-walco-graphite-600 sm:text-sm">
              Combine escopo técnico objetivo, cláusulas contratuais seguras e PDF executivo com a
              identidade oficial Walco.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={handleNewBlankProposal}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              <span>Nova Proposta</span>
            </button>

            <button
              type="button"
              onClick={() => void handleCopyWhatsapp()}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-walco-navy-900 transition-colors hover:bg-walco-surface"
            >
              <MessageSquareShare className="h-3.5 w-3.5 text-walco-green-600" />
              <span>Copiar WhatsApp</span>
            </button>

            {canEdit && (
              <button
                type="button"
                disabled={saving}
                onClick={() => void handleSaveProposal()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-walco-navy-900 bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-walco-navy-800 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
                ) : (
                  <Save className="h-3.5 w-3.5 text-walco-green-400" />
                )}
                <span>{draft.id ? 'Atualizar Salva' : 'Salvar Proposta'}</span>
              </button>
            )}

            <button
              type="button"
              disabled={exportingPdf}
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center gap-1.5 rounded-lg bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 shadow-sm transition-colors hover:bg-walco-green-400 disabled:opacity-60"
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

        {/* 5 Modelos Rápidos com Capas Contextuais */}
        <div className="mt-4 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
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

      {/* Assistente Inteligente Solar (Retrátil — IA para Fatura + Orçamento Automático por kWh) */}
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
                Assistente Inteligente Solar — Leitura de Fatura (IA) &amp; Orçamento Automático
              </div>
              <div className="text-[11px] text-slate-300">
                Anexe a conta de energia em PDF/foto ou informe o consumo em kWh/mês para
                dimensionar, precificar e anexar a estimativa solar em 1 clique.
              </div>
            </div>
          </div>
          <span className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-walco-green-400">
            <span>{assistantOpen ? 'Recolher' : 'Abrir Assistente'}</span>
            <ChevronDown
              className={`h-3.5 w-3.5 transition-transform ${assistantOpen ? 'rotate-180' : ''}`}
            />
          </span>
        </button>

        {assistantOpen && (
          <div className="grid grid-cols-1 gap-6 p-5 lg:grid-cols-12 sm:p-6">
            {/* Coluna 1: Upload Fatura por IA */}
            <div className="space-y-3 rounded-xl border border-slate-200 bg-walco-surface p-4 lg:col-span-5">
              <div className="flex items-center justify-between">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-walco-navy-900 uppercase">
                  <FileUp className="h-4 w-4 text-walco-green-600" />
                  <span>1. Importar Fatura de Energia (IA)</span>
                </h4>
                <span className="rounded-full bg-walco-navy-900 px-2 py-0.5 text-[10px] font-bold text-walco-green-400">
                  PDF / Foto
                </span>
              </div>

              <p className="text-xs text-walco-graphite-600">
                Envie a fatura do cliente (PDF, JPG ou PNG). A IA extrai titular, CPF/CNPJ,
                endereço, ligação, consumo médio (kWh) e tarifa real (R$/kWh).
              </p>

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
                className="flex w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-walco-navy-600/35 bg-white px-4 py-4 text-xs font-bold text-walco-navy-900 transition-colors hover:border-walco-green-500 hover:bg-walco-green-500/5 disabled:opacity-60"
              >
                {parsingBill ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin text-walco-green-600" />
                    <span>Lendo fatura com Inteligência Artificial...</span>
                  </>
                ) : (
                  <>
                    <FileUp className="h-4 w-4 text-walco-green-600" />
                    <span>Selecionar Fatura (PDF, JPG ou PNG até 8 MB)</span>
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
                  <div className="flex items-center justify-between font-bold text-walco-navy-900">
                    <span>Dados Extraídos da Fatura</span>
                    <span className="text-[11px] text-walco-green-700">
                      {parsedBill.utilityCompany || 'Distribuidora'}
                    </span>
                  </div>
                  <div className="space-y-1 text-[11px] text-walco-graphite-600">
                    <div>
                      <strong>Titular:</strong> {parsedBill.clientName || 'Não identificado'}
                    </div>
                    {parsedBill.consumerUnitCode && (
                      <div>
                        <strong>UC:</strong> {parsedBill.consumerUnitCode} •{' '}
                        {CONNECTION_PHASE_LABELS[parsedBill.connectionType]}
                      </div>
                    )}
                    <div>
                      <strong>Média apurada:</strong> {parsedBill.averageMonthlyKwh} kWh/mês •{' '}
                      <strong>Tarifa efetiva:</strong>{' '}
                      {formatCurrencyBrl(parsedBill.effectiveTariffBrl)}/kWh
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={applyingAutoBudget || !autoBudgetPreview.isValid}
                    onClick={() => void handleApplyAutoBudgetAndClient(true)}
                    className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg bg-walco-green-500 px-3 py-2 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400 disabled:opacity-50"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    <span>Preencher Cliente + Aplicar Orçamento</span>
                  </button>
                </div>
              )}
            </div>

            {/* Coluna 2: Dimensionamento & Orçamento Automático por Consumo */}
            <div className="space-y-4 rounded-xl border border-slate-200 bg-white p-4 lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h4 className="flex items-center gap-1.5 text-xs font-bold text-walco-navy-900 uppercase">
                  <Calculator className="h-4 w-4 text-walco-green-600" />
                  <span>2. Orçamento Automático por Consumo (kWh/mês)</span>
                </h4>
                <button
                  type="button"
                  onClick={() => {
                    setPricingDraft(pricingConfig);
                    setPricingModalOpen(true);
                  }}
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-walco-surface px-2.5 py-1 text-[11px] font-bold text-walco-navy-900 hover:border-walco-navy-600"
                >
                  <Settings2 className="h-3.5 w-3.5 text-walco-green-600" />
                  <span>Tabela de Preços</span>
                </button>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                    Consumo Médio (kWh/mês) *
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
                    Padrão de Ligação
                  </label>
                  <select
                    value={autoPhase}
                    onChange={(e) => setAutoPhase(e.target.value as ConnectionPhase)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-walco-graphite-900"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-walco-graphite-900"
                  >
                    {SOLAR_CITIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label} ({c.hsp.toFixed(2)})
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                    Orientação do Telhado
                  </label>
                  <select
                    value={autoOrientation}
                    onChange={(e) => setAutoOrientation(e.target.value as SolarOrientation)}
                    className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-walco-graphite-900"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-walco-graphite-900"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-1.5 text-sm text-walco-graphite-900"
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
                <span>Descontar custo de disponibilidade ANEEL conforme fase da ligação</span>
              </label>

              {autoBudgetPreview.isValid ? (
                <div className="space-y-3 rounded-xl border border-walco-green-500/35 bg-walco-surface p-3.5">
                  <div className="grid grid-cols-2 gap-3 text-xs sm:grid-cols-4">
                    <div>
                      <div className="text-[10px] font-bold text-walco-graphite-600 uppercase">
                        Arranjo Sugerido
                      </div>
                      <div className="font-bold text-walco-navy-900">
                        {autoBudgetPreview.moduleQuantity}× {autoBudgetPreview.moduleWp} Wp
                      </div>
                      <div className="text-[11px] text-walco-graphite-600">
                        {autoBudgetPreview.dcPowerKwp.toFixed(2).replace('.', ',')} kWp
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-walco-graphite-600 uppercase">
                        Inversor
                      </div>
                      <div className="font-bold text-walco-navy-900">
                        {autoBudgetPreview.inverterQuantity}× {autoBudgetPreview.inverterUnitKw} kW
                      </div>
                      <div className="text-[11px] text-walco-graphite-600">
                        Overload {autoBudgetPreview.solarResult.overloadPercent.toFixed(1)}%
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-walco-graphite-600 uppercase">
                        Est. de Geração
                      </div>
                      <div className="font-bold text-walco-navy-900">
                        {Math.round(autoBudgetPreview.solarResult.monthlyKwh).toLocaleString(
                          'pt-BR'
                        )}{' '}
                        kWh/mês
                      </div>
                      <div className="text-[11px] text-walco-green-700">
                        Econ. est.{' '}
                        {formatCurrencyBrl(autoBudgetPreview.solarResult.monthlySavingsBrl)}
                      </div>
                    </div>

                    <div>
                      <div className="text-[10px] font-bold text-walco-graphite-600 uppercase">
                        Orçamento Total
                      </div>
                      <div className="font-extrabold text-walco-navy-900">
                        {formatCurrencyBrl(autoBudgetPreview.totalBrl)}
                      </div>
                      {autoBudgetPreview.estimatedPaybackYears && (
                        <div className="text-[11px] text-walco-graphite-600">
                          Retorno est. ~{autoBudgetPreview.estimatedPaybackYears} anos
                        </div>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    disabled={applyingAutoBudget}
                    onClick={() => void handleApplyAutoBudgetAndClient(Boolean(parsedBill))}
                    className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-walco-navy-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-walco-navy-800 disabled:opacity-60"
                  >
                    {applyingAutoBudget ? (
                      <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
                    ) : (
                      <Sparkles className="h-4 w-4 text-walco-green-400" />
                    )}
                    <span>Gerar Orçamento Completo + Anexo Técnico</span>
                  </button>
                </div>
              ) : (
                <div className="rounded-xl border border-dashed border-slate-300 bg-walco-surface p-3 text-xs text-walco-graphite-600">
                  Informe o consumo mensal (kWh/mês) acima para calcular módulos, inversor, escopo,
                  investimento e Anexo Técnico automaticamente.
                </div>
              )}
            </div>
          </div>
        )}
      </section>

      {/* Toast Feedback */}
      {toast && (
        <div
          role="status"
          className={`flex items-start gap-2.5 rounded-xl border px-4 py-3 text-xs font-medium shadow-sm sm:text-sm ${
            toast.type === 'ok'
              ? 'border-walco-green-500/40 bg-walco-green-500/10 text-walco-navy-900'
              : 'border-rose-300 bg-rose-50 text-rose-900'
          }`}
        >
          {toast.type === 'ok' ? (
            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-walco-green-600" />
          ) : (
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-600" />
          )}
          <span>{toast.text}</span>
        </div>
      )}

      {!canEdit && (
        <div className="flex items-start gap-2.5 rounded-xl border border-amber-300 bg-amber-50 px-4 py-3 text-xs font-medium text-amber-950">
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Seu acesso está configurado como <strong>somente visualização</strong>. Você pode simular
            e gerar PDFs localmente, mas não salvar ou excluir propostas no histórico compartilhado.
          </span>
        </div>
      )}

      {/* Grid Principal: Formulário (8 cols) + Resumo Executivo (4 cols) */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="space-y-6 lg:col-span-8">
          {/* 1. Identificação da Proposta e Cliente (Layout espaçoso, 1 por linha nos campos extensos) */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              1. Identificação da Proposta e Cliente
            </h3>

            <div className="mt-4 grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Nº da Proposta *
                </label>
                <input
                  type="text"
                  value={draft.proposalNumber}
                  onChange={(e) => setDraft((p) => ({ ...p, proposalNumber: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Categoria
                </label>
                <select
                  value={draft.category}
                  onChange={(e) => handleCategoryChange(e.target.value as ProposalCategory)}
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                  Data de Emissão
                </label>
                <input
                  type="date"
                  value={draft.issueDate}
                  onChange={(e) => setDraft((p) => ({ ...p, issueDate: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Status
                </label>
                <select
                  value={draft.status}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, status: e.target.value as ProposalStatus }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                >
                  {Object.entries(PROPOSAL_STATUS_LABELS).map(([k, label]) => (
                    <option key={k} value={k}>
                      {label}
                    </option>
                  ))}
                </select>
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
                  placeholder="Ex.: Instalação de Sistema de Desligamento Rápido (RSD)"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                  placeholder="Ex.: Fornecimento de equipamentos, infraestrutura e execução técnica"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                    setDraft((p) => ({ ...p, client: { ...p.client, name: e.target.value } }))
                  }
                  placeholder="Nome completo ou razão social do cliente"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                  placeholder="Nome de quem receberá a proposta"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                    placeholder="00.000.000/0001-00"
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                      setDraft((p) => ({ ...p, client: { ...p.client, phone: e.target.value } }))
                    }
                    placeholder="(62) 9..."
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                    setDraft((p) => ({ ...p, client: { ...p.client, email: e.target.value } }))
                  }
                  placeholder="cliente@empresa.com.br"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Endereço do Cliente / Obra
                </label>
                <input
                  type="text"
                  value={draft.client.address}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, client: { ...p.client, address: e.target.value } }))
                  }
                  placeholder="Logradouro, setor, cidade/UF e CEP"
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                />
              </div>
            </div>
          </section>

          {/* 2. Apresentação e Recursos Visuais do PDF */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              2. Apresentação, Objetivo &amp; Opções do PDF
            </h3>

            <div className="mt-3">
              <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                Texto de Apresentação e Objetivo
              </label>
              <textarea
                rows={3}
                value={draft.presentationText}
                onChange={(e) => setDraft((p) => ({ ...p, presentationText: e.target.value }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
              />
            </div>

            {/* Opções modulares */}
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
                  <div className="font-bold text-walco-navy-900">Incluir Capa Executiva Moderna</div>
                  <div className="text-walco-graphite-600">
                    Página inicial com imagem corporativa, destaque nº/validade e dados do cliente.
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
                    Incluir Etapas / Metodologia Walco
                  </div>
                  <div className="text-walco-graphite-600">
                    5 etapas visuais: Vistoria, Projeto, Homologação, Execução NR-10/NR-35 e Entrega.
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
                  <div className="font-bold text-walco-navy-900">Exibir Valor por Extenso</div>
                  <div className="text-walco-graphite-600">
                    Mostra o valor total escrito por extenso logo abaixo do total da proposta.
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
                  <div className="font-bold text-walco-navy-900">Nota de Linhas de Financiamento</div>
                  <div className="text-walco-graphite-600">
                    Menciona compatibilidade com financiamento bancário na Seção 5.
                  </div>
                </div>
              </label>
            </div>

            {/* Capas filtradas exclusivamente pela categoria selecionada */}
            {draft.options.includeCover && (
              <div className="mt-4 space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Imagem da Capa Executiva — {PROPOSAL_CATEGORY_LABELS[draft.category]} (
                    {categoryCoverOptions.length} opções)
                  </span>
                  <span className="text-[11px] text-walco-graphite-600">
                    Exibindo apenas imagens exclusivas da categoria selecionada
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
                          <div className="text-xs font-bold text-walco-navy-900">{opt.label}</div>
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

            {/* Anexo Técnico da Proposta (Simulação Salva ou Lançamento Direto kWp/kW) */}
            <div
              id="annex-tecnico-card"
              className="mt-5 rounded-xl border border-slate-200 bg-walco-surface p-4"
            >
              <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                <div className="flex items-center gap-2 text-xs font-bold text-walco-navy-900">
                  <Sun className="h-4 w-4 text-walco-green-600" />
                  <span>Anexo Técnico Completo — Estimativa de Geração (última página)</span>
                </div>

                <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5 text-[11px] font-semibold">
                  <button
                    type="button"
                    onClick={() => setAnnexMode('quick')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      annexMode === 'quick'
                        ? 'bg-walco-navy-900 text-white'
                        : 'text-walco-graphite-600 hover:text-walco-navy-900'
                    }`}
                  >
                    Lançar kWp / kW Agora
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnexMode('saved')}
                    className={`rounded-md px-2.5 py-1 transition-colors ${
                      annexMode === 'saved'
                        ? 'bg-walco-navy-900 text-white'
                        : 'text-walco-graphite-600 hover:text-walco-navy-900'
                    }`}
                  >
                    Simulação Salva ({solarSims.length})
                  </button>
                </div>
              </div>

              {annexMode === 'saved' ? (
                <div className="mt-3">
                  <select
                    value={draft.solarAttachment?.simulationId ?? ''}
                    onChange={(e) => handleSelectSolarSimulation(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                <div className="mt-3 space-y-3">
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
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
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
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                        Cidade (CRESESB)
                      </label>
                      <select
                        value={quickCityKey}
                        onChange={(e) => setQuickCityKey(e.target.value)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-walco-graphite-900"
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
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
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
                        onChange={(e) => setQuickOrientation(e.target.value as SolarOrientation)}
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1.5 text-xs text-walco-graphite-900"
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
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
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
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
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
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
                        />
                      </div>
                    )}
                  </div>

                  <div className="flex flex-col justify-between gap-3 rounded-lg border border-slate-200 bg-white p-3 sm:flex-row sm:items-center">
                    <div className="text-xs text-walco-graphite-600">
                      {quickSolarPreview.isValid ? (
                        <>
                          <strong className="text-walco-navy-900">
                            {Math.round(quickSolarPreview.monthlyKwh).toLocaleString('pt-BR')}{' '}
                            kWh/mês
                          </strong>{' '}
                          ({Math.round(quickSolarPreview.annualKwh).toLocaleString('pt-BR')}{' '}
                          kWh/ano) • Econ. est.{' '}
                          <strong className="text-walco-green-700">
                            {formatCurrencyBrl(quickSolarPreview.monthlySavingsBrl)}/mês
                          </strong>{' '}
                          • Overload {quickSolarPreview.overloadPercent.toFixed(1)}%
                        </>
                      ) : (
                        <span>Informe kWp dos módulos e kW do inversor para gerar o gráfico.</span>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={savingQuickAnnex || !quickSolarPreview.isValid}
                      onClick={() => void handleGenerateAndAttachQuickSolar()}
                      className="inline-flex shrink-0 items-center justify-center gap-1.5 rounded-lg bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white transition-colors hover:bg-walco-navy-800 disabled:opacity-50"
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

              {draft.options.includeSolarAttachment && draft.solarAttachment ? (
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-walco-green-500/35 bg-walco-green-500/10 px-3 py-2 text-[11px] text-walco-navy-900">
                  <span>
                    <strong>Anexo Técnico ativo:</strong> {draft.solarAttachment.projectName} —{' '}
                    {draft.solarAttachment.dcPowerKwp.toFixed(2)} kWp / Inversor{' '}
                    {draft.solarAttachment.acPowerKw.toFixed(2)} kW • Estimativa{' '}
                    {Math.round(draft.solarAttachment.monthlyKwh).toLocaleString('pt-BR')} kWh/mês
                  </span>
                  <button
                    type="button"
                    onClick={() =>
                      setDraft((p) => ({
                        ...p,
                        solarAttachment: null,
                        options: { ...p.options, includeSolarAttachment: false },
                      }))
                    }
                    className="font-semibold text-rose-700 hover:underline"
                  >
                    Remover anexo
                  </button>
                </div>
              ) : (
                <p className="mt-2.5 text-[11px] font-medium text-amber-700">
                  Nenhum Anexo Técnico anexado ainda — lance kWp/kW acima ou use o Assistente
                  Inteligente Solar.
                </p>
              )}
            </div>
          </section>

          {/* 3. Escopo de Produtos e Serviços */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div className="min-w-0">
                <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                  3. Escopo dos Serviços e Produtos
                </h3>
                <p className="text-xs text-walco-graphite-600">
                  Adicione equipamentos, serviços e itens inclusos.{' '}
                  {draft.pricingMode === 'itemized'
                    ? 'Modo Por Item ativo: informe o valor unitário em cada linha.'
                    : 'Modo Por Bloco ativo: defina os valores consolidados na Seção 5.'}
                </p>
              </div>

              {/* Botões lado a lado em 1 linha sem quebra */}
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
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-walco-navy-900 disabled:opacity-40"
                        aria-label="Mover item para cima"
                      >
                        <ArrowUp className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleMoveScopeItem(idx, 1)}
                        disabled={idx === draft.scopeItems.length - 1}
                        className="rounded border border-slate-200 bg-white p-1 text-slate-600 hover:text-walco-navy-900 disabled:opacity-40"
                        aria-label="Mover item para baixo"
                      >
                        <ArrowDown className="h-3.5 w-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleRemoveScopeItem(item.id)}
                        className="rounded border border-rose-200 bg-white p-1 text-rose-600 hover:bg-rose-50"
                        aria-label="Remover item"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Layout ergonômico: Descrição em linha própria + métricas + observação */}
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
                        placeholder="Ex.: Receptor RSD ou Módulo Fotovoltaico 585 Wp"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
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
                          onChange={(e) => handleUpdateScopeItem(item.id, { unit: e.target.value })}
                          placeholder="un / cj / serv"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900 disabled:bg-slate-100"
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
                          placeholder="1"
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900 disabled:bg-slate-100"
                        />
                      </div>

                      {draft.pricingMode === 'itemized' && (
                        <div>
                          <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                            Valor Unit. (R$)
                          </label>
                          <input
                            type="number"
                            min={0}
                            step="0.01"
                            disabled={item.included}
                            value={item.included ? 0 : item.unitPriceBrl}
                            onChange={(e) =>
                              handleUpdateScopeItem(item.id, {
                                unitPriceBrl: Number(e.target.value) || 0,
                              })
                            }
                            className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900 disabled:bg-slate-100"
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
                        onChange={(e) => handleUpdateScopeItem(item.id, { notes: e.target.value })}
                        placeholder="Especificação, fabricante ou detalhe técnico (exibido na tabela do PDF)"
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* 4. Prazo e Condições de Execução (1 por linha) */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              4. Prazo e Condições de Execução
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                />
              </div>
            </div>
          </section>

          {/* 5 & 6. Investimento e Forma de Pagamento */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
                  5 e 6. Condições Comerciais — Investimento &amp; Pagamento
                </h3>
                <p className="text-xs text-walco-graphite-600">
                  Escolha entre detalhar por blocos (Material / Infra / Mão de Obra) ou usar o preço
                  direto de cada item da Seção 3.
                </p>
              </div>

              <div className="inline-flex rounded-xl border border-slate-200 bg-walco-surface p-1">
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, pricingMode: 'grouped' }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    draft.pricingMode === 'grouped'
                      ? 'bg-walco-navy-900 text-white shadow-sm'
                      : 'text-walco-graphite-600 hover:text-walco-navy-900'
                  }`}
                >
                  <Layers className="h-3.5 w-3.5" />
                  <span>Por Bloco</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDraft((p) => ({ ...p, pricingMode: 'itemized' }))}
                  className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-bold transition-colors ${
                    draft.pricingMode === 'itemized'
                      ? 'bg-walco-navy-900 text-white shadow-sm'
                      : 'text-walco-graphite-600 hover:text-walco-navy-900'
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
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900"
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
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm text-walco-graphite-900"
                        />
                      </div>
                      <div className="sm:col-span-6">
                        <label className="block text-[10px] font-semibold text-walco-graphite-600 uppercase">
                          Valor (R$)
                        </label>
                        <input
                          type="number"
                          min={0}
                          step="0.01"
                          value={inv.valueBrl}
                          onChange={(e) =>
                            setDraft((p) => ({
                              ...p,
                              investmentItems: p.investmentItems.map((it) =>
                                it.id === inv.id
                                  ? { ...it, valueBrl: Number(e.target.value) || 0 }
                                  : it
                              ),
                            }))
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-semibold text-walco-navy-900"
                        />
                      </div>
                      <div className="flex justify-end sm:col-span-2">
                        <button
                          type="button"
                          onClick={() =>
                            setDraft((p) => ({
                              ...p,
                              investmentItems: p.investmentItems.filter((it) => it.id !== inv.id),
                            }))
                          }
                          className="rounded-lg border border-rose-200 bg-white p-2 text-rose-600 hover:bg-rose-50"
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
                No modo <strong>Por Item</strong>, a Seção 4 do PDF exibirá automaticamente cada
                item da Seção 3 com sua quantidade, valor unitário e subtotal (mantendo itens{' '}
                <strong>Incluso</strong> destacados em verde).
              </div>
            )}

            {/* Desconto Comercial + Pagamento */}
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
                  className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900"
                >
                  <option value="brl">Valor Fixo (R$)</option>
                  <option value="percent">Percentual (%)</option>
                </select>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Desconto ({draft.discountType === 'percent' ? '%' : 'R$'})
                </label>
                <input
                  type="number"
                  min={0}
                  step="0.01"
                  value={draft.discountValue}
                  onChange={(e) =>
                    setDraft((p) => ({ ...p, discountValue: Number(e.target.value) || 0 }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                />
              </div>
            </div>
          </section>

          {/* 6–9. Garantia, Responsabilidades, Observações e Emissor (1 por linha nos textos) */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              6 a 9. Garantia, Responsabilidades, Observações e Emissor
            </h3>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  6. Garantia
                </label>
                <textarea
                  rows={3}
                  value={draft.warrantyText}
                  onChange={(e) => setDraft((p) => ({ ...p, warrantyText: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                />
              </div>

              <div className="space-y-4">
                <div>
                  <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                    Responsabilidades da Walco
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  8. Observações e Condições Gerais
                </label>
                <textarea
                  rows={3}
                  value={draft.generalNotesText}
                  onChange={(e) => setDraft((p) => ({ ...p, generalNotesText: e.target.value }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                />
              </div>

              <div className="space-y-4 border-t border-slate-100 pt-4">
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <div>
                    <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                      Responsável Walco (Assinatura)
                    </label>
                    <input
                      type="text"
                      value={draft.issuer.name}
                      onChange={(e) =>
                        setDraft((p) => ({ ...p, issuer: { ...p.issuer, name: e.target.value } }))
                      }
                      placeholder="Nome do emissor"
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                      CNPJ Walco na Capa (opcional)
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
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                    className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
                  />
                </div>
              </div>
            </div>
          </section>
        </div>

        {/* Coluna Direita Sticky: Resumo Executivo ao Vivo */}
        <aside className="lg:col-span-4">
          <div className="sticky top-24 space-y-4 rounded-2xl border border-slate-200/90 bg-walco-navy-950 p-5 text-white shadow-lg">
            <div className="flex items-center justify-between border-b border-white/10 pb-3">
              <div>
                <div className="text-[10px] font-bold tracking-[0.16em] text-walco-green-400 uppercase">
                  Prévia Executiva
                </div>
                <div className="mt-0.5 text-sm font-bold text-white">{draft.proposalNumber}</div>
              </div>
              <span className="rounded-full border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-semibold text-slate-200">
                Val.: {formatIsoDateBr(draft.validUntil)}
              </span>
            </div>

            <div className="space-y-2 text-xs">
              <div>
                <span className="text-slate-400">Cliente:</span>{' '}
                <strong className="text-white">
                  {draft.client.name.trim() || 'Não informado'}
                </strong>
              </div>
              <div>
                <span className="text-slate-400">Responsável:</span>{' '}
                <span className="text-slate-200">{draft.client.contactName.trim() || '—'}</span>
              </div>
              <div>
                <span className="text-slate-400">Escopo:</span>{' '}
                <span className="text-slate-200">{draft.scopeItems.length} item(ns)</span> •{' '}
                <span className="text-walco-green-400">
                  {draft.pricingMode === 'grouped' ? 'Invest. por Bloco' : 'Precificação por Item'}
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

            <div className="space-y-1.5 rounded-xl border border-white/10 bg-white/[0.03] p-3 text-[11px] text-slate-300">
              <div className="font-bold text-white">Estrutura do PDF selecionado:</div>
              <div>
                •{' '}
                {draft.options.includeCover
                  ? 'Capa Executiva Walco ativa'
                  : 'Formato compacto direto (sem capa)'}
              </div>
              <div>• Seções 1 a 9 (Apresentação ao Aceite)</div>
              {draft.options.includeMethodology && <div>• Metodologia de Execução (5 etapas)</div>}
              {draft.options.includeSolarAttachment && draft.solarAttachment ? (
                <div className="text-walco-green-400">
                  • Anexo Técnico Solar completo na última página ({draft.solarAttachment.dcPowerKwp.toFixed(2)} kWp /{' '}
                  {draft.solarAttachment.acPowerKw.toFixed(2)} kW)
                </div>
              ) : (
                <div className="text-amber-300">
                  • Anexo Técnico Solar pendente (preencha na Seção 2 ou Assistente)
                </div>
              )}
            </div>

            <div className="space-y-2 pt-1">
              <button
                type="button"
                disabled={exportingPdf}
                onClick={() => void handleExportPdf()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-green-500 px-4 py-3 text-xs font-bold text-walco-navy-950 transition-colors hover:bg-walco-green-400 disabled:opacity-60"
              >
                {exportingPdf ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <Download className="h-4 w-4" />
                )}
                <span>Baixar PDF Profissional</span>
              </button>

              {canEdit && (
                <button
                  type="button"
                  disabled={saving}
                  onClick={() => void handleSaveProposal()}
                  className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/20 bg-white/5 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-white/10 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
                  ) : (
                    <Save className="h-4 w-4 text-walco-green-400" />
                  )}
                  <span>{draft.id ? 'Atualizar Proposta Salva' : 'Salvar no Histórico'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCopyWhatsapp()}
                className="inline-flex w-full items-center justify-center gap-2 rounded-xl border border-white/15 px-4 py-2 text-xs font-semibold text-slate-200 transition-colors hover:bg-white/10"
              >
                <MessageSquareShare className="h-3.5 w-3.5 text-walco-green-400" />
                <span>Copiar Resumo p/ WhatsApp</span>
              </button>
            </div>
          </div>
        </aside>
      </div>

      {/* Histórico de Propostas Salvas no Supabase */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h3 className="flex items-center gap-2 text-base font-bold text-walco-navy-900">
              <FilePlus2 className="h-4 w-4 text-walco-green-600" />
              <span>Propostas Salvas ({filteredHistory.length})</span>
            </h3>
            <p className="text-xs text-walco-graphite-600">
              Recarregue, duplique para novos orçamentos ou emita o PDF novamente a qualquer
              momento.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
                placeholder="Buscar cliente ou nº..."
                className="rounded-lg border border-slate-300 py-1.5 pr-3 pl-8 text-xs text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
              />
            </div>

            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value as 'all' | ProposalStatus)}
              className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs text-walco-graphite-900"
            >
              <option value="all">Todos os status</option>
              {Object.entries(PROPOSAL_STATUS_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={() => void loadHistory()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              <span>Atualizar</span>
            </button>
          </div>
        </div>

        {historyError && (
          <div className="mt-4 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            Erro ao consultar histórico: {historyError}
          </div>
        )}

        {historyLoading ? (
          <div className="flex items-center justify-center py-10 text-xs text-walco-graphite-600">
            <Loader2 className="mr-2 h-4 w-4 animate-spin text-walco-navy-900" />
            <span>Carregando propostas salvas...</span>
          </div>
        ) : filteredHistory.length === 0 ? (
          <div className="mt-4 rounded-xl border border-dashed border-slate-300 bg-walco-surface p-6 text-center text-xs text-walco-graphite-600">
            Nenhuma proposta salva encontrada. Preencha os dados acima e clique em{' '}
            <strong>Salvar Proposta</strong>.
          </div>
        ) : (
          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[740px] border-collapse text-left text-xs">
              <thead>
                <tr className="border-b border-slate-200 bg-walco-surface text-[11px] font-bold text-walco-navy-900 uppercase">
                  <th className="px-3 py-2.5">Nº / Emissão</th>
                  <th className="px-3 py-2.5">Cliente / Objeto</th>
                  <th className="px-3 py-2.5">Valor Total</th>
                  <th className="px-3 py-2.5">Status</th>
                  <th className="px-3 py-2.5 text-right">Ações</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredHistory.map((rec) => {
                  const busy = busyRecordId === rec.id;
                  return (
                    <tr key={rec.id} className="hover:bg-walco-surface/70">
                      <td className="px-3 py-3 align-top">
                        <div className="font-bold text-walco-navy-900">{rec.proposal_number}</div>
                        <div className="text-[11px] text-walco-graphite-600">
                          {formatIsoDateBr(rec.issue_date)} • Val. {formatIsoDateBr(rec.valid_until)}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="font-semibold text-walco-navy-900">{rec.client_name}</div>
                        <div className="max-w-xs truncate text-[11px] text-walco-graphite-600">
                          {rec.title}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top font-bold text-walco-navy-900">
                        {formatCurrencyBrl(Number(rec.total_brl))}
                      </td>
                      <td className="px-3 py-3 align-top">
                        {canEdit ? (
                          <select
                            disabled={busy}
                            value={rec.status}
                            onChange={(e) =>
                              void handleStatusChangeRecord(rec, e.target.value as ProposalStatus)
                            }
                            className={`rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              PROPOSAL_STATUS_CLASSES[rec.status]
                            }`}
                          >
                            {Object.entries(PROPOSAL_STATUS_LABELS).map(([k, label]) => (
                              <option key={k} value={k}>
                                {label}
                              </option>
                            ))}
                          </select>
                        ) : (
                          <span
                            className={`inline-block rounded-full border px-2.5 py-0.5 text-[11px] font-semibold ${
                              PROPOSAL_STATUS_CLASSES[rec.status]
                            }`}
                          >
                            {PROPOSAL_STATUS_LABELS[rec.status]}
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-3 text-right align-top">
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => handleLoadRecord(rec)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-walco-navy-900 hover:bg-walco-surface"
                            title="Abrir para editar"
                          >
                            <FolderOpen className="h-3.5 w-3.5 text-walco-navy-600" />
                            <span>Abrir</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => void handleExportPdf(mergeDraftPayload(rec))}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2.5 py-1 font-semibold text-walco-navy-900 hover:bg-walco-surface"
                            title="Baixar PDF"
                          >
                            <Download className="h-3.5 w-3.5 text-walco-green-600" />
                            <span>PDF</span>
                          </button>

                          {canEdit && (
                            <>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDuplicateRecord(rec)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 font-semibold text-walco-navy-900 hover:bg-walco-surface disabled:opacity-50"
                                title="Duplicar proposta"
                              >
                                <Copy className="h-3.5 w-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void handleDeleteRecord(rec)}
                                className="inline-flex items-center gap-1 rounded-lg border border-rose-200 bg-white px-2 py-1 text-rose-600 hover:bg-rose-50 disabled:opacity-50"
                                title="Excluir proposta"
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>

      {/* Modal: Tabela de Preços Pré-configurados */}
      {pricingModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-walco-navy-950/70 p-4 backdrop-blur-sm">
          <div className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl">
            <div className="flex items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <h3 className="text-base font-bold text-walco-navy-900">
                  Tabela de Preços Pré-configurados (Orçamento Automático)
                </h3>
                <p className="text-xs text-walco-graphite-600">
                  Defina seus custos e margem padrão para gerar orçamentos instantâneos a partir do
                  consumo (kWh/mês).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPricingModalOpen(false)}
                className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:text-walco-navy-900"
                aria-label="Fechar tabela de preços"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 space-y-4">
              <div>
                <label className="block text-[11px] font-semibold text-walco-navy-900 uppercase">
                  Modelo / Descrição Padrão do Módulo
                </label>
                <input
                  type="text"
                  value={pricingDraft.moduleName}
                  onChange={(e) =>
                    setPricingDraft((p) => ({ ...p, moduleName: e.target.value }))
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-walco-graphite-900"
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
                className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
              >
                Restaurar Padrões
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setPricingModalOpen(false)}
                  className="rounded-lg border border-slate-300 px-3.5 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50"
                >
                  Cancelar
                </button>
                <button
                  type="button"
                  disabled={savingPricing}
                  onClick={() => void handleSavePricingConfig()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-walco-navy-900 px-4 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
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
