import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
} from 'react';
import {
  AlertTriangle,
  BarChart3,
  Check,
  ChevronDown,
  Copy,
  FileDown,
  FileSpreadsheet,
  FileUp,
  FolderOpen,
  Gauge,
  Loader2,
  MapPin,
  RotateCcw,
  Save,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import { useAuth } from '../../context/AuthContext';
import {
  getDefaultIssuer,
  listIssuerCompanies,
  recordToSnapshot,
  WALCO_DEFAULT_ISSUER,
} from '../../shared/issuerCompaniesService';
import { parseEnergyBillFile, type ParsedEnergyBill } from '../proposals/billParserService';
import {
  AVAILABILITY_KWH,
  calculateAutoSolarBudget,
  CONNECTION_PHASE_LABELS,
  type ConnectionPhase,
} from '../proposals/proposalAutoSizing';
import {
  loadSolarPricingConfig,
  readLocalSolarPricingConfig,
  type SolarPricingConfig,
} from '../proposals/proposalPricingService';
import type { IssuerCompanyRecord } from '../proposals/proposalTypes';
import {
  CUSTOM_CITY_KEY,
  findBestMatchingCityKey,
  SOLAR_CITIES,
  SOLAR_ORIENTATIONS,
  type SolarOrientation,
} from './solarCities';
import {
  calculateEquipmentTotals,
  calculateSolarEstimate,
  formatWhatsappProposalSummary,
  OVERLOAD_STATUS_META,
  type OverloadStatus,
  type SolarEquipmentDetails,
} from './solarMath';
import {
  calculateSolarPayback,
  DEFAULT_PAYBACK_CONFIG,
  type PaybackConfig,
} from './solarPaybackMath';
import { exportInteractiveSolarHtml, exportSolarProposalPdf } from './solarReportExporter';
import { SolarSeasonalityChart } from './SolarSeasonalityChart';
import {
  deleteSolarSimulation,
  listSolarSimulations,
  saveSolarSimulation,
  type SolarSimulationRecord,
} from './solarSimulationsService';

interface SolarCalculatorModuleProps {
  previewMode?: boolean;
}

interface DraftState {
  dcPowerRaw: string;
  acPowerRaw: string;
  cityKey: string;
  customHspRaw: string;
  orientation: SolarOrientation;
  tiltDegreesRaw: string;
  prPercent: number;
  tariffRaw: string;
  modulePowerWpRaw: string;
  moduleQuantityRaw: string;
  inverterUnitKwRaw: string;
  inverterQuantityRaw: string;
  projectName: string;
  clientName: string;
  billConsumptionRaw: string;
  billPhase: ConnectionPhase;
  subtractAvailability: boolean;
  investmentBrlRaw: string;
  paybackConfig: PaybackConfig;
}

const DRAFT_STORAGE_KEY = 'walco_solar_calc_draft_v2';

const DEFAULT_DRAFT: DraftState = {
  dcPowerRaw: '',
  acPowerRaw: '',
  cityKey: SOLAR_CITIES[0].key,
  customHspRaw: SOLAR_CITIES[0].hsp.toFixed(2),
  orientation: 'norte',
  tiltDegreesRaw: '15',
  prPercent: 79,
  tariffRaw: '1.10',
  modulePowerWpRaw: '',
  moduleQuantityRaw: '',
  inverterUnitKwRaw: '',
  inverterQuantityRaw: '1',
  projectName: '',
  clientName: '',
  billConsumptionRaw: '',
  billPhase: 'bifasico',
  subtractAvailability: true,
  investmentBrlRaw: '',
  paybackConfig: DEFAULT_PAYBACK_CONFIG,
};

const OVERLOAD_BADGE_STYLES: Record<OverloadStatus, string> = {
  subdimensionado: 'border-slate-300 bg-slate-100 text-slate-700',
  ideal: 'border-emerald-300 bg-emerald-50 text-emerald-800',
  limite_alto: 'border-amber-300 bg-amber-50 text-amber-800',
  elevado: 'border-rose-300 bg-rose-50 text-rose-800',
};

function readInitialDraft(): DraftState {
  if (typeof window === 'undefined') return DEFAULT_DRAFT;
  try {
    const raw = window.sessionStorage.getItem(DRAFT_STORAGE_KEY);
    if (!raw) return DEFAULT_DRAFT;
    const parsed = JSON.parse(raw) as Partial<DraftState>;
    return {
      ...DEFAULT_DRAFT,
      ...parsed,
      paybackConfig: {
        ...DEFAULT_PAYBACK_CONFIG,
        ...(parsed.paybackConfig ?? {}),
      },
      prPercent:
        typeof parsed.prPercent === 'number' && parsed.prPercent >= 70 && parsed.prPercent <= 85
          ? parsed.prPercent
          : DEFAULT_DRAFT.prPercent,
    };
  } catch {
    return DEFAULT_DRAFT;
  }
}

function parseDecimalInput(raw: string): number {
  const normalized = raw.replace(',', '.').trim();
  if (!normalized) return 0;
  const num = Number(normalized);
  return Number.isFinite(num) ? num : 0;
}

function parseTiltDegrees(raw: string): number {
  const trimmed = raw.trim();
  if (trimmed === '') return 15;
  const parsed = Number(trimmed.replace(',', '.'));
  return Number.isFinite(parsed) ? parsed : 15;
}

function formatComputedInput(value: number, maxDecimals = 2): string {
  return String(Number(value.toFixed(maxDecimals)));
}

function formatNumber(val: number, decimals = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(val);
}

function formatCurrency(val: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(val);
}

export function SolarCalculatorModule({ previewMode = false }: SolarCalculatorModuleProps) {
  const { profile, canAccessModule } = useAuth();
  const canEdit = previewMode || canAccessModule('calculadora-solar', 'edit');

  const initialDraft = useMemo(() => readInitialDraft(), []);

  // Primary inputs (empty by default until user enters or loads a simulation)
  const [dcPowerRaw, setDcPowerRaw] = useState(initialDraft.dcPowerRaw);
  const [acPowerRaw, setAcPowerRaw] = useState(initialDraft.acPowerRaw);
  const [cityKey, setCityKey] = useState<string>(initialDraft.cityKey);
  const [customHspRaw, setCustomHspRaw] = useState(initialDraft.customHspRaw);
  const [orientation, setOrientation] = useState<SolarOrientation>(initialDraft.orientation);
  const [tiltDegreesRaw, setTiltDegreesRaw] = useState(initialDraft.tiltDegreesRaw);

  // Open by default: Performance Ratio + Average Tariff (R$ 1,10/kWh)
  const [prPercent, setPrPercent] = useState<number>(initialDraft.prPercent);
  const [tariffRaw, setTariffRaw] = useState(initialDraft.tariffRaw);

  // Collapsible Advanced Parameters: Equipment breakdown (closed by default)
  const [equipmentOpen, setEquipmentOpen] = useState(false);
  const [modulePowerWpRaw, setModulePowerWpRaw] = useState(initialDraft.modulePowerWpRaw);
  const [moduleQuantityRaw, setModuleQuantityRaw] = useState(initialDraft.moduleQuantityRaw);
  const [inverterUnitKwRaw, setInverterUnitKwRaw] = useState(initialDraft.inverterUnitKwRaw);
  const [inverterQuantityRaw, setInverterQuantityRaw] = useState(initialDraft.inverterQuantityRaw);

  // Proposal save, copy & export controls
  const [projectName, setProjectName] = useState(initialDraft.projectName);
  const [clientName, setClientName] = useState(initialDraft.clientName);
  const [copied, setCopied] = useState(false);
  const [exportingPdf, setExportingPdf] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveFeedback, setSaveFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );

  // Bill AI Import & Payback states
  const billFileInputRef = useRef<HTMLInputElement | null>(null);
  const [billConsumptionRaw, setBillConsumptionRaw] = useState(initialDraft.billConsumptionRaw);
  const [billPhase, setBillPhase] = useState<ConnectionPhase>(initialDraft.billPhase);
  const [subtractAvailability, setSubtractAvailability] = useState(
    initialDraft.subtractAvailability
  );
  const [parsingBill, setParsingBill] = useState(false);
  const [parsedBill, setParsedBill] = useState<ParsedEnergyBill | null>(null);
  const [billFeedback, setBillFeedback] = useState<{ type: 'ok' | 'err'; text: string } | null>(
    null
  );
  const [pricingConfig, setPricingConfig] = useState<SolarPricingConfig>(() =>
    readLocalSolarPricingConfig()
  );

  const [investmentBrlRaw, setInvestmentBrlRaw] = useState(initialDraft.investmentBrlRaw);
  const [paybackConfig, setPaybackConfig] = useState<PaybackConfig>(initialDraft.paybackConfig);
  const [paybackParamsOpen, setPaybackParamsOpen] = useState(false);

  // Saved simulations list
  const [simulations, setSimulations] = useState<SolarSimulationRecord[]>([]);
  const [loadingList, setLoadingList] = useState(true);
  const [historyLoadError, setHistoryLoadError] = useState<string | null>(null);
  const [issuers, setIssuers] = useState<IssuerCompanyRecord[]>([]);
  const [selectedIssuerId, setSelectedIssuerId] = useState<string>('');

  // Persist draft automatically in sessionStorage so switching tabs or portal routes never loses inputs
  useEffect(() => {
    try {
      const draft: DraftState = {
        dcPowerRaw,
        acPowerRaw,
        cityKey,
        customHspRaw,
        orientation,
        tiltDegreesRaw,
        prPercent,
        tariffRaw,
        modulePowerWpRaw,
        moduleQuantityRaw,
        inverterUnitKwRaw,
        inverterQuantityRaw,
        projectName,
        clientName,
        billConsumptionRaw,
        billPhase,
        subtractAvailability,
        investmentBrlRaw,
        paybackConfig,
      };
      window.sessionStorage.setItem(DRAFT_STORAGE_KEY, JSON.stringify(draft));
    } catch {
      // Ignora silenciosamente se sessionStorage estiver restrito
    }
  }, [
    dcPowerRaw,
    acPowerRaw,
    cityKey,
    customHspRaw,
    orientation,
    tiltDegreesRaw,
    prPercent,
    tariffRaw,
    modulePowerWpRaw,
    moduleQuantityRaw,
    inverterUnitKwRaw,
    inverterQuantityRaw,
    projectName,
    clientName,
    billConsumptionRaw,
    billPhase,
    subtractAvailability,
    investmentBrlRaw,
    paybackConfig,
  ]);

  const selectedCity = useMemo(
    () => SOLAR_CITIES.find((c) => c.key === cityKey) ?? null,
    [cityKey]
  );

  const isCustomHsp = cityKey === CUSTOM_CITY_KEY || !selectedCity;
  const effectiveHsp = isCustomHsp ? parseDecimalInput(customHspRaw) : selectedCity.hsp;
  const cityLabel = isCustomHsp ? 'Personalizado (HSP manual)' : selectedCity.label;

  const equipmentDetails: SolarEquipmentDetails = useMemo(
    () => ({
      modulePowerWp: parseDecimalInput(modulePowerWpRaw) || null,
      moduleQuantity: parseDecimalInput(moduleQuantityRaw) || null,
      inverterUnitKw: parseDecimalInput(inverterUnitKwRaw) || null,
      inverterQuantity: parseDecimalInput(inverterQuantityRaw) || null,
    }),
    [modulePowerWpRaw, moduleQuantityRaw, inverterUnitKwRaw, inverterQuantityRaw]
  );

  const equipmentTotals = useMemo(
    () => calculateEquipmentTotals(equipmentDetails),
    [equipmentDetails]
  );

  const calculationInput = useMemo(
    () => ({
      dcPowerKwp: parseDecimalInput(dcPowerRaw),
      acPowerKw: parseDecimalInput(acPowerRaw),
      hsp: effectiveHsp,
      prPercent,
      tariffBrl: parseDecimalInput(tariffRaw),
      cityKey,
      orientation,
      tiltDegrees: parseTiltDegrees(tiltDegreesRaw),
    }),
    [dcPowerRaw, acPowerRaw, effectiveHsp, prPercent, tariffRaw, cityKey, orientation, tiltDegreesRaw]
  );

  const result = useMemo(() => calculateSolarEstimate(calculationInput), [calculationInput]);

  const billConsumptionKwh = parseDecimalInput(billConsumptionRaw);
  const investmentBrl = parseDecimalInput(investmentBrlRaw);

  const paybackResult = useMemo(() => {
    if (!result.isValid || investmentBrl <= 0) return null;
    return calculateSolarPayback({
      investmentBrl,
      year1AnnualKwh: result.annualKwh,
      tariffBrl: calculationInput.tariffBrl,
      config: paybackConfig,
    });
  }, [result.isValid, result.annualKwh, investmentBrl, calculationInput.tariffBrl, paybackConfig]);

  const loadHistory = useCallback(async () => {
    setLoadingList(true);
    setHistoryLoadError(null);
    try {
      const { data, error } = await listSolarSimulations(previewMode);
      setSimulations(data);
      if (error) {
        setHistoryLoadError(error);
      }
    } finally {
      setLoadingList(false);
    }
  }, [previewMode]);

  useEffect(() => {
    void loadHistory();
    void listIssuerCompanies().then(({ data }) => {
      setIssuers(data);
      const def = getDefaultIssuer(data);
      setSelectedIssuerId((prev) => prev || def?.id || data[0]?.id || '');
    });
    void loadSolarPricingConfig().then(({ config }) => {
      setPricingConfig(config);
    });
  }, [loadHistory]);

  const selectedIssuerSnapshot = useMemo(() => {
    const found =
      issuers.find((c) => c.id === selectedIssuerId) ?? getDefaultIssuer(issuers);
    return found ? recordToSnapshot(found) : WALCO_DEFAULT_ISSUER;
  }, [issuers, selectedIssuerId]);

  const handleCityChange = (nextKey: string) => {
    setCityKey(nextKey);
    const city = SOLAR_CITIES.find((c) => c.key === nextKey);
    if (city) {
      setCustomHspRaw(city.hsp.toFixed(2));
    }
  };

  const syncModuleEquipment = (nextWpRaw: string, nextQtyRaw: string) => {
    setModulePowerWpRaw(nextWpRaw);
    setModuleQuantityRaw(nextQtyRaw);
    const { totalDcKwp } = calculateEquipmentTotals({
      modulePowerWp: parseDecimalInput(nextWpRaw),
      moduleQuantity: parseDecimalInput(nextQtyRaw),
    });
    if (totalDcKwp !== null) {
      setDcPowerRaw(formatComputedInput(totalDcKwp, 3));
    }
  };

  const syncInverterEquipment = (nextUnitKwRaw: string, nextQtyRaw: string) => {
    setInverterUnitKwRaw(nextUnitKwRaw);
    setInverterQuantityRaw(nextQtyRaw);
    const { totalAcKw } = calculateEquipmentTotals({
      inverterUnitKw: parseDecimalInput(nextUnitKwRaw),
      inverterQuantity: parseDecimalInput(nextQtyRaw),
    });
    if (totalAcKw !== null) {
      setAcPowerRaw(formatComputedInput(totalAcKw, 2));
    }
  };

  const applyAutoSizingFromConsumption = (
    consumptionVal: number,
    phaseVal: ConnectionPhase,
    subtractAvail: boolean,
    targetCityKey: string,
    targetTariff: number,
    customHspOverride?: number
  ) => {
    if (!Number.isFinite(consumptionVal) || consumptionVal <= 0) return null;
    const budget = calculateAutoSolarBudget({
      monthlyConsumptionKwh: consumptionVal,
      connectionPhase: phaseVal,
      subtractAvailabilityCost: subtractAvail,
      cityKey: targetCityKey,
      customHsp: customHspOverride,
      orientation,
      tiltDegrees: parseTiltDegrees(tiltDegreesRaw),
      prPercent,
      tariffBrl: targetTariff > 0 ? targetTariff : 1.1,
      pricing: pricingConfig,
    });
    if (!budget.isValid) return null;

    setModulePowerWpRaw(String(budget.moduleWp));
    setModuleQuantityRaw(String(budget.moduleQuantity));
    setInverterUnitKwRaw(String(budget.inverterUnitKw));
    setInverterQuantityRaw(String(budget.inverterQuantity));
    setDcPowerRaw(formatComputedInput(budget.dcPowerKwp, 2));
    setAcPowerRaw(formatComputedInput(budget.acPowerKw, 2));
    setEquipmentOpen(true);
    return budget;
  };

  const handleBillFileSelected = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setParsingBill(true);
    setBillFeedback(null);
    const { data, error } = await parseEnergyBillFile(file);
    setParsingBill(false);

    if (error || !data) {
      setBillFeedback({
        type: 'err',
        text: error ?? 'Não foi possível ler a fatura enviada.',
      });
      return;
    }

    setParsedBill(data);
    const matchedCity = findBestMatchingCityKey(data.city, data.state);
    let nextCityKey = cityKey;
    let nextCustomHsp: number | undefined;
    if (matchedCity) {
      nextCityKey = matchedCity;
      setCityKey(matchedCity);
      const cityObj = SOLAR_CITIES.find((c) => c.key === matchedCity);
      if (cityObj) setCustomHspRaw(cityObj.hsp.toFixed(2));
    }

    const tariff = data.effectiveTariffBrl > 0 ? data.effectiveTariffBrl : parseDecimalInput(tariffRaw) || 1.1;
    if (data.effectiveTariffBrl > 0) {
      setTariffRaw(data.effectiveTariffBrl.toFixed(2));
    }

    const nextPhase = data.connectionType || 'bifasico';
    setBillPhase(nextPhase);

    const avgKwh =
      data.averageMonthlyKwh > 0
        ? data.averageMonthlyKwh
        : data.currentMonthKwh > 0
          ? data.currentMonthKwh
          : 0;
    if (avgKwh > 0) {
      setBillConsumptionRaw(String(Math.round(avgKwh)));
    }

    if (data.clientName.trim()) {
      setClientName(data.clientName.trim());
      if (!projectName.trim()) {
        setProjectName(`Estudo Solar — ${data.clientName.trim()}`);
      }
    }

    const sized =
      avgKwh > 0
        ? applyAutoSizingFromConsumption(
            avgKwh,
            nextPhase,
            subtractAvailability,
            nextCityKey,
            tariff,
            nextCustomHsp
          )
        : null;

    setBillFeedback({
      type: 'ok',
      text: sized
        ? `Conta lida com sucesso (${Math.round(avgKwh)} kWh/mês • ${data.utilityCompany || 'Distribuidora'}). Sistema sugerido: ${sized.moduleQuantity}×${sized.moduleWp} Wp (${sized.dcPowerKwp.toFixed(2)} kWp) + Inversor ${sized.acPowerKw} kW — todos os campos continuam editáveis.`
        : `Dados da conta extraídos (${data.clientName || 'Cliente'}). Preencha o consumo médio caso necessário.`,
    });
  };

  const handleManualSizeFromBill = () => {
    const val = parseDecimalInput(billConsumptionRaw);
    if (val <= 0) {
      setBillFeedback({
        type: 'err',
        text: 'Informe o consumo médio da conta (kWh/mês) maior que zero para dimensionar.',
      });
      return;
    }
    const tariff = parseDecimalInput(tariffRaw) || 1.1;
    const sized = applyAutoSizingFromConsumption(
      val,
      billPhase,
      subtractAvailability,
      cityKey,
      tariff,
      isCustomHsp ? effectiveHsp : undefined
    );
    if (sized) {
      setBillFeedback({
        type: 'ok',
        text: `Dimensionamento calculado para ${Math.round(val)} kWh/mês: ${sized.moduleQuantity}×${sized.moduleWp} Wp (${sized.dcPowerKwp.toFixed(2)} kWp) e Inversor ${sized.acPowerKw} kW.`,
      });
    }
  };

  const handleResetAll = () => {
    setDcPowerRaw(DEFAULT_DRAFT.dcPowerRaw);
    setAcPowerRaw(DEFAULT_DRAFT.acPowerRaw);
    setCityKey(DEFAULT_DRAFT.cityKey);
    setCustomHspRaw(DEFAULT_DRAFT.customHspRaw);
    setOrientation(DEFAULT_DRAFT.orientation);
    setTiltDegreesRaw(DEFAULT_DRAFT.tiltDegreesRaw);
    setPrPercent(DEFAULT_DRAFT.prPercent);
    setTariffRaw(DEFAULT_DRAFT.tariffRaw);
    setModulePowerWpRaw(DEFAULT_DRAFT.modulePowerWpRaw);
    setModuleQuantityRaw(DEFAULT_DRAFT.moduleQuantityRaw);
    setInverterUnitKwRaw(DEFAULT_DRAFT.inverterUnitKwRaw);
    setInverterQuantityRaw(DEFAULT_DRAFT.inverterQuantityRaw);
    setProjectName(DEFAULT_DRAFT.projectName);
    setClientName(DEFAULT_DRAFT.clientName);
    setBillConsumptionRaw(DEFAULT_DRAFT.billConsumptionRaw);
    setBillPhase(DEFAULT_DRAFT.billPhase);
    setSubtractAvailability(DEFAULT_DRAFT.subtractAvailability);
    setInvestmentBrlRaw(DEFAULT_DRAFT.investmentBrlRaw);
    setPaybackConfig(DEFAULT_DRAFT.paybackConfig);
    setParsedBill(null);
    setBillFeedback(null);
    setSaveFeedback(null);
    try {
      window.sessionStorage.removeItem(DRAFT_STORAGE_KEY);
    } catch {
      // noop
    }
  };

  const handleCopyProposal = async () => {
    if (!result.isValid) return;
    const summary = formatWhatsappProposalSummary({
      projectName,
      clientName,
      cityLabel,
      input: calculationInput,
      result,
      equipment: equipmentDetails,
      brand: selectedIssuerSnapshot,
      payback: paybackResult?.isValid
        ? {
            investmentBrl: paybackResult.investmentBrl,
            simplePaybackLabel: paybackResult.simplePaybackLabel,
            totalNetSavings25yBrl: paybackResult.totalNetSavings25yBrl,
            roi25yPercent: paybackResult.roi25yPercent,
          }
        : undefined,
    });

    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    } catch {
      const el = document.createElement('textarea');
      el.value = summary;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2600);
    }
  };

  const handleExportPdf = async () => {
    if (!result.isValid || exportingPdf) return;
    setExportingPdf(true);
    try {
      await exportSolarProposalPdf({
        projectName,
        clientName,
        cityLabel,
        input: calculationInput,
        result,
        equipment: equipmentDetails,
        issuer: selectedIssuerSnapshot,
        investmentBrl: investmentBrl > 0 ? investmentBrl : undefined,
        paybackConfig,
        billConsumptionKwh: billConsumptionKwh > 0 ? billConsumptionKwh : undefined,
      });
    } finally {
      setExportingPdf(false);
    }
  };

  const handleExportInteractiveHtml = () => {
    if (!result.isValid) return;
    exportInteractiveSolarHtml({
      projectName,
      clientName,
      cityLabel,
      input: calculationInput,
      result,
      equipment: equipmentDetails,
      issuer: selectedIssuerSnapshot,
      investmentBrl: investmentBrl > 0 ? investmentBrl : undefined,
      paybackConfig,
      billConsumptionKwh: billConsumptionKwh > 0 ? billConsumptionKwh : undefined,
    });
  };

  const handleSaveSimulation = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!result.isValid || !canEdit) return;
    setSaveFeedback(null);
    setSaving(true);

    try {
      const { item, error } = await saveSolarSimulation({
        previewMode,
        userId: profile?.id ?? 'preview-user',
        projectName,
        clientName,
        cityKey,
        cityLabel,
        isCustomHsp,
        input: calculationInput,
        equipment: equipmentDetails,
        result,
      });

      if (error || !item) {
        setSaveFeedback({ type: 'err', text: error ?? 'Falha ao salvar simulação.' });
        return;
      }

      setSimulations((prev) => [item, ...prev]);
      setSaveFeedback({
        type: 'ok',
        text: previewMode
          ? `Simulação "${item.project_name}" salva localmente no navegador (modo pré-visualização).`
          : `Simulação "${item.project_name}" salva no banco Supabase.`,
      });
    } finally {
      setSaving(false);
    }
  };

  const handleLoadSimulation = (sim: SolarSimulationRecord) => {
    setDcPowerRaw(String(sim.dc_power_kwp));
    setAcPowerRaw(String(sim.ac_power_kw));
    setCityKey(sim.is_custom_hsp ? CUSTOM_CITY_KEY : sim.city_key);
    setCustomHspRaw(String(sim.hsp));
    setPrPercent(Number(sim.pr_percent));
    setTariffRaw(String(sim.tariff_brl));
    setModulePowerWpRaw(sim.module_power_wp ? String(sim.module_power_wp) : '');
    setModuleQuantityRaw(sim.module_quantity ? String(sim.module_quantity) : '');
    setInverterUnitKwRaw(sim.inverter_unit_kw ? String(sim.inverter_unit_kw) : '');
    setInverterQuantityRaw(sim.inverter_quantity ? String(sim.inverter_quantity) : '1');
    setProjectName(sim.project_name);
    setClientName(sim.client_name ?? '');
    setSaveFeedback({
      type: 'ok',
      text: `Simulação "${sim.project_name}" carregada nos parâmetros.`,
    });
  };

  const handleDeleteSimulation = async (id: string) => {
    const { error } = await deleteSolarSimulation(previewMode, id);
    if (!error) {
      setSimulations((prev) => prev.filter((item) => item.id !== id));
    }
  };

  const hasAcPower = calculationInput.acPowerKw > 0;

  return (
    <div className="space-y-6">
      {/* Top SaaS Module Header */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div>
          <div className="flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-walco-navy-900 px-3 py-1 text-[11px] font-bold tracking-wider whitespace-nowrap text-walco-green-400 uppercase">
              <Sun className="h-3.5 w-3.5 shrink-0" />
              <span>Engenharia Solar FV</span>
            </span>

            {/* Lei 14.300 Dynamic Badge */}
            {hasAcPower ? (
              <span
                data-testid="regulatory-badge"
                className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-bold whitespace-nowrap ${
                  result.regulatoryClass === 'microgeracao'
                    ? 'border-emerald-300 bg-emerald-50 text-emerald-800'
                    : 'border-amber-300 bg-amber-50 text-amber-900'
                }`}
              >
                <Zap className="h-3.5 w-3.5 shrink-0" />
                <span>Lei 14.300: {result.regulatoryLabel}</span>
              </span>
            ) : (
              <span
                data-testid="regulatory-badge"
                className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-3 py-1 text-xs font-semibold whitespace-nowrap text-slate-600"
              >
                <Zap className="h-3.5 w-3.5 shrink-0 text-slate-400" />
                <span>Lei 14.300: aguardando potência do inversor</span>
              </span>
            )}
          </div>

          <h2 className="mt-3 text-xl font-bold tracking-tight text-walco-navy-900 sm:text-2xl">
            Calculadora Solar FV — Estimativa de Geração e Overload
          </h2>
          <p className="mt-1 text-sm text-walco-graphite-600">
            Dimensionamento instantâneo de geração fotovoltaica, sobrecarga CC/CA, perda por
            clipping e sazonalidade mensal.
          </p>
        </div>

        {/* Actions: Issuer Selector + Copy WhatsApp, Export PDF, Interactive HTML */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-4">
          <div>
            {issuers.length > 1 && (
              <label className="inline-flex items-center gap-2 rounded-xl border border-slate-300 bg-walco-surface px-3 py-2 text-xs font-semibold text-walco-navy-900">
                <span className="text-[11px] font-bold text-walco-graphite-600 uppercase">
                  Empresa:
                </span>
                <select
                  value={selectedIssuerId}
                  onChange={(e) => setSelectedIssuerId(e.target.value)}
                  className="bg-transparent text-xs font-bold text-walco-navy-900 focus:outline-none"
                >
                  {issuers.map((emp) => (
                    <option key={emp.id} value={emp.id}>
                      {emp.brand_name}
                    </option>
                  ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!result.isValid}
              onClick={() => void handleCopyProposal()}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold shadow-sm transition-all ${
                copied
                  ? 'bg-emerald-600 text-white'
                  : 'border border-slate-300 bg-white text-walco-navy-900 hover:border-walco-navy-900 hover:bg-walco-surface'
              } disabled:cursor-not-allowed disabled:opacity-50`}
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-200" />
                  <span>Copiado!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4 text-walco-green-600" />
                  <span>Copiar Resumo</span>
                </>
              )}
            </button>

            <button
              type="button"
              disabled={!result.isValid || exportingPdf}
              onClick={() => void handleExportPdf()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors hover:bg-walco-navy-800 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {exportingPdf ? (
                <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
              ) : (
                <FileDown className="h-4 w-4 text-walco-green-400" />
              )}
              <span>Exportar Anexo Técnico (PDF)</span>
            </button>

            <button
              type="button"
              disabled={!result.isValid}
              onClick={handleExportInteractiveHtml}
              title="Gera um arquivo HTML único com gráfico interativo para enviar ao cliente ou abrir offline"
              className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600/35 bg-emerald-50 px-3.5 py-2 text-xs font-bold text-emerald-900 transition-colors hover:bg-emerald-100 disabled:cursor-not-allowed disabled:opacity-50"
            >
              <FileSpreadsheet className="h-4 w-4 text-emerald-700" />
              <span>Relatório Interativo (.html)</span>
            </button>
          </div>
        </div>

        {/* High Overload Alert (> 55%) */}
        {result.isValid && result.highOverloadAlert && (
          <div
            role="alert"
            className="mt-4 flex items-start gap-3 rounded-xl border border-rose-300 bg-rose-50 p-4 text-xs text-rose-950 sm:text-sm"
          >
            <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-rose-600" />
            <div>
              <strong className="font-bold text-rose-900">
                Alerta de Overload Elevado ({formatNumber(result.overloadPercent, 1)}%):
              </strong>{' '}
              Sobrecarga CC/CA acima de 55% gera saturação frequente do inversor (perda adicional
              estimada de <strong>5,0% por clipping</strong>). Avalie ampliar a potência nominal do
              inversor ou validar a curva de corrente/tensão máxima CC do fabricante.
            </div>
          </div>
        )}
      </section>

      {/* AI Energy Bill Upload & Auto-Sizing Bar */}
      <section className="rounded-2xl border border-walco-navy-900/15 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
          <div className="flex items-start gap-3">
            <span className="inline-flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-walco-navy-900 text-walco-green-400">
              <Sparkles className="h-5 w-5" />
            </span>
            <div>
              <h3 className="text-sm font-bold text-walco-navy-900">
                Importar Conta de Energia (IA) &amp; Dimensionar pelo Consumo
              </h3>
              <p className="text-xs text-walco-graphite-600">
                Anexe a fatura (PDF ou foto) para extrair cidade/HSP, tarifa e consumo médio — ou
                digite o consumo para preencher automaticamente kWp e inversor.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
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
              className="inline-flex items-center gap-2 rounded-xl border border-walco-navy-600/35 bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white shadow-xs transition-colors hover:bg-walco-navy-800 disabled:opacity-60"
            >
              {parsingBill ? (
                <>
                  <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
                  <span>Lendo fatura...</span>
                </>
              ) : (
                <>
                  <FileUp className="h-3.5 w-3.5 text-walco-green-400" />
                  <span>Anexar Conta (PDF / Foto)</span>
                </>
              )}
            </button>
          </div>
        </div>

        <div className="mt-3.5 grid grid-cols-1 gap-3 border-t border-slate-100 pt-3.5 sm:grid-cols-2 lg:grid-cols-12 lg:items-end">
          <div className="lg:col-span-3">
            <label
              htmlFor="solar-bill-kwh"
              className="block text-[10px] font-bold tracking-wider text-walco-navy-900 uppercase"
            >
              Consumo Médio da Conta (kWh/mês)
            </label>
            <input
              id="solar-bill-kwh"
              type="number"
              step="1"
              min="0"
              placeholder="Ex.: 850"
              value={billConsumptionRaw}
              onChange={(e) => setBillConsumptionRaw(e.target.value)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
            />
          </div>

          <div className="lg:col-span-3">
            <label
              htmlFor="solar-bill-phase"
              className="block text-[10px] font-bold tracking-wider text-walco-navy-900 uppercase"
            >
              Tipo de Ligação
            </label>
            <select
              id="solar-bill-phase"
              value={billPhase}
              onChange={(e) => setBillPhase(e.target.value as ConnectionPhase)}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-medium text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
            >
              {Object.entries(CONNECTION_PHASE_LABELS).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div className="lg:col-span-3">
            <label className="inline-flex cursor-pointer items-center gap-2 py-1.5 text-xs font-medium text-walco-navy-900">
              <input
                type="checkbox"
                checked={subtractAvailability}
                onChange={(e) => setSubtractAvailability(e.target.checked)}
                className="h-4 w-4 rounded border-slate-300 text-walco-navy-900"
              />
              <span>Descontar taxa disp. ({AVAILABILITY_KWH[billPhase]} kWh)</span>
            </label>
          </div>

          <div className="lg:col-span-3">
            <button
              type="button"
              onClick={handleManualSizeFromBill}
              className="inline-flex w-full items-center justify-center gap-1.5 rounded-xl bg-walco-green-500 px-3.5 py-2 text-xs font-bold text-walco-navy-950 transition-colors hover:bg-walco-green-400"
            >
              <Zap className="h-3.5 w-3.5" />
              <span>Dimensionar kWp / Inversor</span>
            </button>
          </div>
        </div>

        {parsedBill && (
          <div className="mt-2.5 flex flex-wrap items-center gap-x-4 gap-y-1 rounded-lg bg-walco-surface px-3 py-2 text-[11px] text-walco-graphite-600">
            {parsedBill.utilityCompany && (
              <span>
                <strong>Concessionária:</strong> {parsedBill.utilityCompany}
              </span>
            )}
            {parsedBill.city && (
              <span>
                <strong>Cidade:</strong> {parsedBill.city}
                {parsedBill.state ? `-${parsedBill.state}` : ''}
              </span>
            )}
            {parsedBill.consumerUnitCode && (
              <span>
                <strong>UC:</strong> {parsedBill.consumerUnitCode}
              </span>
            )}
            {parsedBill.confidenceNotes && <span>• {parsedBill.confidenceNotes}</span>}
          </div>
        )}

        {billFeedback && (
          <div
            className={`mt-2.5 flex items-start justify-between gap-2 rounded-xl border px-3 py-2 text-xs font-medium ${
              billFeedback.type === 'ok'
                ? 'border-emerald-300 bg-emerald-50 text-emerald-900'
                : 'border-rose-300 bg-rose-50 text-rose-900'
            }`}
          >
            <span>{billFeedback.text}</span>
            <button
              type="button"
              onClick={() => setBillFeedback(null)}
              className="text-slate-400 hover:text-walco-navy-900"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}
      </section>

      {/* Main Split Workspace: Inputs (Left) + Real-time KPIs & Chart (Right) */}
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Inputs Panel */}
        <section className="xl:col-span-4">
          <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3.5">
              <div className="flex items-center gap-2">
                <SlidersHorizontal className="h-4 w-4 text-walco-green-600" />
                <h3 className="text-sm font-bold tracking-wider text-walco-navy-900 uppercase">
                  Parâmetros da Usina
                </h3>
              </div>
              <button
                type="button"
                onClick={handleResetAll}
                className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-xs font-semibold text-slate-500 transition-colors hover:bg-slate-100 hover:text-walco-navy-900"
                title="Limpar parâmetros da simulação atual"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                <span>Limpar</span>
              </button>
            </div>

            <div className="mt-4 space-y-4">
              {/* DC Power */}
              <div>
                <label
                  htmlFor="solar-dc-kwp"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Potência Total dos Módulos (kWp) *
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="solar-dc-kwp"
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex.: 100.1 (ou use Parâmetros Avançados)"
                    value={dcPowerRaw}
                    onChange={(e) => setDcPowerRaw(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-14 pl-3.5 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-bold text-slate-400">
                    kWp
                  </span>
                </div>
              </div>

              {/* AC Inverter Power */}
              <div>
                <label
                  htmlFor="solar-ac-kw"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Potência Nominal do Inversor (kW) *
                </label>
                <div className="relative mt-1.5">
                  <input
                    id="solar-ac-kw"
                    type="number"
                    step="0.1"
                    min="0"
                    placeholder="Ex.: 75"
                    value={acPowerRaw}
                    onChange={(e) => setAcPowerRaw(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-14 pl-3.5 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                  />
                  <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs font-bold text-slate-400">
                    kW
                  </span>
                </div>
                <p className="mt-1 text-[11px] text-walco-graphite-600">
                  Limite Lei 14.300: até 75 kW = Microgeração • acima de 75 kW = Minigeração.
                </p>
              </div>

              {/* Collapsible New Section: Parâmetros Avançados (Equipment Breakdown) */}
              <div className="overflow-hidden rounded-xl border border-slate-200 bg-walco-surface/70">
                <button
                  type="button"
                  aria-expanded={equipmentOpen}
                  onClick={() => setEquipmentOpen((prev) => !prev)}
                  className="flex w-full items-center justify-between px-4 py-3 text-left text-xs font-bold tracking-wider text-walco-navy-900 uppercase transition-colors hover:bg-walco-surface"
                >
                  <div>
                    <span>Parâmetros Avançados</span>
                    <span className="mt-0.5 block text-[10px] font-medium tracking-normal text-walco-graphite-600 normal-case">
                      Calcular por potência e quantidade de módulos/inversores
                    </span>
                  </div>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-walco-green-600 transition-transform duration-200 ${
                      equipmentOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {equipmentOpen && (
                  <div className="space-y-3 border-t border-slate-200 bg-white p-4">
                    <div className="grid grid-cols-2 items-end gap-3">
                      <div>
                        <label
                          htmlFor="solar-module-wp"
                          className="block text-[11px] font-semibold text-walco-navy-900"
                        >
                          Potência Módulo (Wp)
                        </label>
                        <input
                          id="solar-module-wp"
                          type="number"
                          step="1"
                          min="1"
                          placeholder="Ex.: 585"
                          value={modulePowerWpRaw}
                          onChange={(e) => syncModuleEquipment(e.target.value, moduleQuantityRaw)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="solar-module-qty"
                          className="block text-[11px] font-semibold text-walco-navy-900"
                        >
                          Qtd. de Módulos
                        </label>
                        <input
                          id="solar-module-qty"
                          type="number"
                          step="1"
                          min="1"
                          placeholder="Ex.: 12"
                          value={moduleQuantityRaw}
                          onChange={(e) => syncModuleEquipment(modulePowerWpRaw, e.target.value)}
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    <div className="grid grid-cols-2 items-end gap-3">
                      <div>
                        <label
                          htmlFor="solar-inv-unit-kw"
                          className="block text-[11px] font-semibold text-walco-navy-900"
                        >
                          Potência Inversor (kW)
                        </label>
                        <input
                          id="solar-inv-unit-kw"
                          type="number"
                          step="0.1"
                          min="0.1"
                          placeholder="Ex.: 6"
                          value={inverterUnitKwRaw}
                          onChange={(e) =>
                            syncInverterEquipment(e.target.value, inverterQuantityRaw)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:outline-none"
                        />
                      </div>

                      <div>
                        <label
                          htmlFor="solar-inv-qty"
                          className="block text-[11px] font-semibold text-walco-navy-900"
                        >
                          Qtd. de Inversores
                        </label>
                        <input
                          id="solar-inv-qty"
                          type="number"
                          step="1"
                          min="1"
                          placeholder="1"
                          value={inverterQuantityRaw}
                          onChange={(e) =>
                            syncInverterEquipment(inverterUnitKwRaw, e.target.value)
                          }
                          className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-walco-navy-900 placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:outline-none"
                        />
                      </div>
                    </div>

                    {(equipmentTotals.totalDcKwp !== null || equipmentTotals.totalAcKw !== null) && (
                      <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-[11px] text-emerald-900">
                        {equipmentTotals.totalDcKwp !== null && (
                          <div>
                            Total Módulos:{' '}
                            <strong>{formatNumber(equipmentTotals.totalDcKwp, 2)} kWp</strong>
                          </div>
                        )}
                        {equipmentTotals.totalAcKw !== null && (
                          <div>
                            Total Inversores:{' '}
                            <strong>{formatNumber(equipmentTotals.totalAcKw, 2)} kW</strong>
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* City Selector */}
              <div>
                <label
                  htmlFor="solar-city"
                  className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                >
                  Localização / Cidade (HSP) *
                </label>
                <div className="relative mt-1.5">
                  <MapPin className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-walco-green-600" />
                  <select
                    id="solar-city"
                    value={cityKey}
                    onChange={(e) => handleCityChange(e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white py-2.5 pr-3.5 pl-9 text-sm font-medium text-walco-navy-900 focus:border-walco-navy-600 focus:ring-2 focus:ring-walco-navy-600/15 focus:outline-none"
                  >
                    {SOLAR_CITIES.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label} — HSP {c.hsp.toFixed(2)}
                      </option>
                    ))}
                    <option value={CUSTOM_CITY_KEY}>Personalizado (digitar HSP manual)</option>
                  </select>
                </div>
              </div>

              {/* Custom HSP input or Readonly reference */}
              {isCustomHsp ? (
                <div className="rounded-xl border border-walco-navy-600/25 bg-walco-surface p-3.5">
                  <label
                    htmlFor="solar-custom-hsp"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    HSP Manual (kWh/m²/dia) *
                  </label>
                  <input
                    id="solar-custom-hsp"
                    type="number"
                    step="0.01"
                    min="1"
                    max="8"
                    value={customHspRaw}
                    onChange={(e) => setCustomHspRaw(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-semibold text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
                  />
                </div>
              ) : (
                <div className="flex items-center justify-between rounded-xl border border-slate-200 bg-walco-surface px-3.5 py-2.5 text-xs">
                  <span className="text-walco-graphite-600">Irradiação considerada (HSP):</span>
                  <strong className="font-mono text-walco-navy-900">
                    {formatNumber(effectiveHsp, 2)} kWh/m²/dia
                  </strong>
                </div>
              )}

              {/* Orientation & Tilt (CRESESB / PVsyst alignment) */}
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div className="sm:col-span-2">
                  <label
                    htmlFor="solar-orientation"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    Orientação do Telhado
                  </label>
                  <select
                    id="solar-orientation"
                    value={orientation}
                    onChange={(e) => setOrientation(e.target.value as SolarOrientation)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
                  >
                    {SOLAR_ORIENTATIONS.map((o) => (
                      <option key={o.key} value={o.key}>
                        {o.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label
                    htmlFor="solar-tilt"
                    className="block text-xs font-semibold tracking-wide text-walco-navy-900 uppercase"
                  >
                    Inclinação (°)
                  </label>
                  <input
                    id="solar-tilt"
                    type="number"
                    min="0"
                    max="45"
                    step="1"
                    value={tiltDegreesRaw}
                    onChange={(e) => setTiltDegreesRaw(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
                  />
                </div>
              </div>

              {/* Open by default: Performance Ratio & Average Energy Tariff */}
              <div className="space-y-4 rounded-xl border border-slate-200 bg-walco-surface/60 p-4">
                <div className="text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
                  Desempenho e Tarifa
                </div>

                {/* PR Slider */}
                <div>
                  <div className="flex items-center justify-between text-xs">
                    <label htmlFor="solar-pr-slider" className="font-semibold text-walco-navy-900">
                      Fator de Desempenho (PR Base)
                    </label>
                    <span className="rounded bg-walco-navy-900 px-2 py-0.5 font-mono font-bold text-walco-green-400">
                      {formatNumber(prPercent, 1)}%
                    </span>
                  </div>
                  <input
                    id="solar-pr-slider"
                    type="range"
                    min={70}
                    max={85}
                    step={0.5}
                    value={prPercent}
                    onChange={(e) => setPrPercent(Number(e.target.value))}
                    className="mt-2 h-2 w-full cursor-pointer accent-walco-green-600"
                  />
                  <div className="mt-1 flex justify-between text-[10px] font-medium text-slate-400">
                    <span>70%</span>
                    <span>Padrão: 79%</span>
                    <span>85%</span>
                  </div>
                </div>

                {/* Tariff Input (Default 1,10) */}
                <div>
                  <label
                    htmlFor="solar-tariff"
                    className="block text-xs font-semibold text-walco-navy-900"
                  >
                    Tarifa Média de Energia (R$/kWh)
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-bold text-slate-400">
                      R$
                    </span>
                    <input
                      id="solar-tariff"
                      type="number"
                      step="0.01"
                      min="0"
                      value={tariffRaw}
                      onChange={(e) => setTariffRaw(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-14 pl-9 text-sm font-semibold text-walco-navy-900 focus:border-walco-navy-600 focus:outline-none"
                    />
                    <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-slate-400">
                      /kWh
                    </span>
                  </div>
                </div>
              </div>

              {/* Optional 25-Year Payback Card */}
              <div className="space-y-3 rounded-xl border border-slate-200 bg-walco-surface/60 p-4">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold tracking-wider text-walco-navy-900 uppercase">
                    Payback em 25 Anos (Opcional)
                  </span>
                  <span className="rounded bg-white px-2 py-0.5 text-[10px] font-semibold text-walco-graphite-600">
                    Página 2 do PDF
                  </span>
                </div>

                <div>
                  <label
                    htmlFor="solar-investment-brl"
                    className="block text-xs font-semibold text-walco-navy-900"
                  >
                    Valor do Investimento Estimado (R$)
                  </label>
                  <div className="relative mt-1.5">
                    <span className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-xs font-bold text-slate-400">
                      R$
                    </span>
                    <input
                      id="solar-investment-brl"
                      type="number"
                      step="100"
                      min="0"
                      placeholder="Ex.: 28500 (inclui Payback no PDF)"
                      value={investmentBrlRaw}
                      onChange={(e) => setInvestmentBrlRaw(e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white py-2 pr-3 pl-9 text-sm font-semibold text-walco-navy-900 placeholder:text-xs placeholder:font-normal placeholder:text-slate-400 focus:border-walco-navy-600 focus:outline-none"
                    />
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setPaybackParamsOpen((v) => !v)}
                  className="flex w-full items-center justify-between text-left text-[11px] font-bold text-walco-navy-900 hover:text-walco-navy-600"
                >
                  <span>Premissas do Payback (Lei 14.300)</span>
                  <ChevronDown
                    className={`h-3.5 w-3.5 transition-transform ${
                      paybackParamsOpen ? 'rotate-180' : ''
                    }`}
                  />
                </button>

                {paybackParamsOpen && (
                  <div className="grid grid-cols-2 gap-2.5 border-t border-slate-200 pt-2.5">
                    <div>
                      <label className="block text-[10px] font-semibold text-walco-navy-900">
                        Reajuste Tarifa (%/ano)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="30"
                        value={paybackConfig.tariffEscalationPercent}
                        onChange={(e) =>
                          setPaybackConfig((p) => ({
                            ...p,
                            tariffEscalationPercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-walco-navy-900">
                        Degradação (%/ano)
                      </label>
                      <input
                        type="number"
                        step="0.05"
                        min="0"
                        max="5"
                        value={paybackConfig.panelDegradationPercent}
                        onChange={(e) =>
                          setPaybackConfig((p) => ({
                            ...p,
                            panelDegradationPercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-walco-navy-900">
                        Autoconsumo (%)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={paybackConfig.simultaneousConsumptionPercent}
                        onChange={(e) =>
                          setPaybackConfig((p) => ({
                            ...p,
                            simultaneousConsumptionPercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-walco-navy-900">
                        Parcela Fio B (%)
                      </label>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max="100"
                        value={paybackConfig.fioBSharePercent}
                        onChange={(e) =>
                          setPaybackConfig((p) => ({
                            ...p,
                            fioBSharePercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-walco-navy-900">
                        Manutenção O&amp;M (%)
                      </label>
                      <input
                        type="number"
                        step="0.1"
                        min="0"
                        max="10"
                        value={paybackConfig.annualMaintenancePercent}
                        onChange={(e) =>
                          setPaybackConfig((p) => ({
                            ...p,
                            annualMaintenancePercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                    <div>
                      <label className="block text-[10px] font-semibold text-walco-navy-900">
                        TMA (% a.a.)
                      </label>
                      <input
                        type="number"
                        step="0.5"
                        min="0"
                        max="40"
                        value={paybackConfig.discountRatePercent}
                        onChange={(e) =>
                          setPaybackConfig((p) => ({
                            ...p,
                            discountRatePercent: Number(e.target.value) || 0,
                          }))
                        }
                        className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-semibold"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>
          </div>
        </section>

        {/* Results Dashboard */}
        <div className="space-y-6 xl:col-span-8">
          {/* Consumo da Conta vs Estimativa de Geração */}
          {billConsumptionKwh > 0 && (
            <section className="rounded-2xl border border-walco-green-500/35 bg-white p-4 shadow-sm sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <div className="text-[11px] font-bold tracking-wider text-walco-navy-900 uppercase">
                    Consumo da Conta × Estimativa de Geração
                  </div>
                  <div className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-walco-graphite-600">
                    <span>
                      Consumo da conta:{' '}
                      <strong className="text-walco-navy-900">
                        {formatNumber(billConsumptionKwh, 0)} kWh/mês
                      </strong>
                    </span>
                    <span>
                      Taxa disp. ({billPhase}):{' '}
                      <strong className="text-walco-navy-900">
                        {subtractAvailability ? `${AVAILABILITY_KWH[billPhase]} kWh` : 'Não desc.'}
                      </strong>
                    </span>
                    <span>
                      Estimativa gerada:{' '}
                      <strong className="text-emerald-700">
                        {result.isValid ? `${formatNumber(result.monthlyKwh, 0)} kWh/mês` : '—'}
                      </strong>
                    </span>
                  </div>
                </div>

                {result.isValid && (
                  <span className="rounded-full bg-emerald-100 px-3 py-1 text-xs font-extrabold text-emerald-900">
                    {Math.round((result.monthlyKwh / billConsumptionKwh) * 100)}% de compensação
                  </span>
                )}
              </div>

              {result.isValid && (
                <div className="mt-3 h-2.5 w-full overflow-hidden rounded-full bg-slate-100">
                  <div
                    className="h-full rounded-full bg-gradient-to-r from-walco-navy-600 to-walco-green-500 transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((result.monthlyKwh / billConsumptionKwh) * 100))}%`,
                    }}
                  />
                </div>
              )}
            </section>
          )}

          {/* 4 Highlight Cards */}
          <section
            aria-label="Indicadores de geração e dimensionamento"
            className="grid grid-cols-1 gap-4 sm:grid-cols-2"
          >
            {/* Card 1: Monthly Generation */}
            <div className="relative overflow-hidden rounded-2xl border border-walco-navy-800 bg-walco-navy-950 p-5 text-white shadow-sm">
              <div className="absolute top-0 left-0 h-1 w-full bg-gradient-to-r from-walco-navy-600 to-walco-green-400" />
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-walco-green-400 uppercase">
                  Geração Média Mensal
                </span>
                <Sun className="h-4 w-4 text-walco-green-400" />
              </div>
              <div className="mt-2 font-display text-3xl font-extrabold text-white">
                {result.isValid ? `${formatNumber(result.monthlyKwh, 0)} kWh` : '—'}
                {result.isValid && (
                  <span className="ml-1 text-sm font-medium text-slate-300">/mês</span>
                )}
              </div>
              <p className="mt-2 text-xs text-slate-300">
                {result.isValid ? (
                  <>
                    PR Líquido Final:{' '}
                    <strong className="text-white">{formatNumber(result.netPrPercent, 2)}%</strong>{' '}
                    (Base {formatNumber(prPercent, 1)}% −{' '}
                    {formatNumber(result.clippingLossPercent, 1)}% clipping •{' '}
                    {Math.round(result.orientationFactor * result.tiltFactor * 100)}% orient./incl.)
                  </>
                ) : (
                  'Informe a potência dos módulos e do inversor para calcular.'
                )}
              </p>
            </div>

            {/* Card 2: Daily & Annual Generation */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                  Geração Diária e Anual
                </span>
                <BarChart3 className="h-4 w-4 text-walco-navy-600" />
              </div>
              <div className="mt-2 font-display text-2xl font-extrabold text-walco-navy-900">
                {result.isValid ? `${formatNumber(result.dailyKwh, 1)} kWh` : '—'}
                {result.isValid && (
                  <span className="ml-1 text-xs font-semibold text-walco-graphite-600">/dia</span>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                <span className="text-walco-graphite-600">Total anual (365 dias):</span>
                <strong className="font-bold text-walco-navy-900">
                  {result.isValid ? `${formatNumber(result.annualKwh, 0)} kWh/ano` : '—'}
                </strong>
              </div>
            </div>

            {/* Card 3: Overload CC/CA */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                  Overload CC/CA
                </span>
                {result.isValid && (
                  <span
                    data-testid="overload-status-badge"
                    className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-bold ${
                      OVERLOAD_BADGE_STYLES[result.overloadStatus]
                    }`}
                  >
                    <Gauge className="h-3 w-3" />
                    <span>{result.overloadStatusLabel}</span>
                  </span>
                )}
              </div>
              <div className="mt-2 font-display text-2xl font-extrabold text-walco-navy-900">
                {result.isValid ? `${formatNumber(result.overloadPercent, 1)}%` : '—'}
              </div>
              <p className="mt-2 text-xs text-walco-graphite-600">
                {result.isValid ? (
                  <>
                    Perda adicional por clipping:{' '}
                    <strong className="text-walco-navy-900">
                      {formatNumber(result.clippingLossPercent, 1)}%
                    </strong>{' '}
                    • {OVERLOAD_STATUS_META[result.overloadStatus].description}
                  </>
                ) : (
                  'Calculado automaticamente a partir da relação CC (kWp) / CA (kW).'
                )}
              </p>
            </div>

            {/* Card 4: Estimated Financial Savings */}
            <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                  Economia Financeira Estimada
                </span>
                <TrendingUp className="h-4 w-4 text-emerald-600" />
              </div>
              <div className="mt-2 font-display text-2xl font-extrabold text-emerald-700">
                {result.isValid ? formatCurrency(result.monthlySavingsBrl) : '—'}
                {result.isValid && (
                  <span className="ml-1 text-xs font-semibold text-walco-graphite-600">/mês</span>
                )}
              </div>
              <div className="mt-2 flex items-center justify-between border-t border-slate-100 pt-2 text-xs">
                <span className="text-walco-graphite-600">
                  Tarifa {formatCurrency(calculationInput.tariffBrl)}/kWh:
                </span>
                <strong className="font-bold text-walco-navy-900">
                  {result.isValid ? `${formatCurrency(result.annualSavingsBrl)}/ano` : '—'}
                </strong>
              </div>
            </div>
          </section>

          {/* Monthly Seasonality Chart (Jan - Dec) */}
          <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
            <div className="mb-4 flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
              <div>
                <h3 className="text-base font-bold text-walco-navy-900">
                  Sazonalidade Mensal Estimada (Jan a Dez)
                </h3>
                <p className="text-xs text-walco-graphite-600">
                  Base solarimétrica: <strong>{result.dataSourceLabel}</strong> — considerando dias
                  reais de cada mês e fatores de azimute/inclinação.
                </p>
              </div>
            </div>

            {result.isValid ? (
              <SolarSeasonalityChart
                data={result.monthlySeries}
                averageMonthlyKwh={result.monthlyKwh}
              />
            ) : (
              <div className="flex h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-walco-surface/60 px-6 text-center">
                <BarChart3 className="h-8 w-8 text-slate-400" />
                <p className="mt-3 text-sm font-semibold text-walco-navy-900">
                  Preencha a potência dos módulos e do inversor para visualizar a estimativa
                </p>
                <p className="mt-1 max-w-md text-xs text-walco-graphite-600">
                  Você pode digitar os totais diretamente em kWp e kW, importar a conta de energia
                  acima ou expandir <strong>Parâmetros Avançados</strong> para calcular pela
                  quantidade de módulos e inversores.
                </p>
              </div>
            )}
          </section>

          {/* Optional Payback 25y Live Summary */}
          {paybackResult?.isValid && (
            <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-base font-bold text-walco-navy-900">
                    Estimativa de Payback e Retorno em 25 Anos (Lei 14.300)
                  </h3>
                  <p className="text-xs text-walco-graphite-600">
                    Página 2 (Estimativa de Payback) será incluída automaticamente ao clicar em{' '}
                    <strong>Exportar Anexo Técnico (PDF)</strong>.
                  </p>
                </div>
                <span className="rounded-full bg-walco-surface px-3 py-1 text-xs font-bold text-walco-navy-900">
                  Invest.: {formatCurrency(paybackResult.investmentBrl)}
                </span>
              </div>

              <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="rounded-xl bg-walco-navy-950 p-3.5 text-white">
                  <div className="text-[10px] font-bold tracking-wider text-walco-green-400 uppercase">
                    Payback Simples
                  </div>
                  <div className="mt-1 text-lg font-extrabold">
                    {paybackResult.simplePaybackLabel}
                  </div>
                  <div className="mt-0.5 text-[11px] text-slate-300">
                    Descontado: {paybackResult.discountedPaybackLabel}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-walco-surface p-3.5">
                  <div className="text-[10px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                    Economia Est. 25 Anos
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-emerald-700">
                    {formatCurrency(paybackResult.totalNetSavings25yBrl)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-walco-graphite-600">
                    Lucro líq.: {formatCurrency(paybackResult.netProfit25yBrl)}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-walco-surface p-3.5">
                  <div className="text-[10px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                    ROI &amp; TIR Estimada
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-walco-navy-900">
                    {paybackResult.roi25yPercent.toFixed(0)}% ROI
                  </div>
                  <div className="mt-0.5 text-[11px] text-walco-graphite-600">
                    TIR:{' '}
                    {paybackResult.irrPercent !== null
                      ? `${formatNumber(paybackResult.irrPercent, 1)}% a.a.`
                      : 'N/A'}
                  </div>
                </div>

                <div className="rounded-xl border border-slate-200 bg-walco-surface p-3.5">
                  <div className="text-[10px] font-bold tracking-wider text-walco-graphite-600 uppercase">
                    VPL Estimado (TMA {paybackConfig.discountRatePercent}%)
                  </div>
                  <div className="mt-1 text-lg font-extrabold text-walco-navy-900">
                    {formatCurrency(paybackResult.npvBrl)}
                  </div>
                  <div className="mt-0.5 text-[11px] text-walco-graphite-600">
                    Ano 1 líq.: {formatCurrency(paybackResult.year1NetSavingsBrl)}
                  </div>
                </div>
              </div>
            </section>
          )}
        </div>
      </div>

      {/* Saved Simulations Section */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-4 sm:flex-row sm:items-center">
          <div className="flex items-center gap-2">
            <FolderOpen className="h-4 w-4 text-walco-green-600" />
            <div>
              <h3 className="text-base font-bold text-walco-navy-900">
                Simulações Salvas ({simulations.length})
              </h3>
              <p className="text-xs text-walco-graphite-600">
                {previewMode
                  ? 'Armazenamento local temporário (pré-visualização). Quando conectado ao Supabase, grava na tabela solar_simulations.'
                  : 'Histórico persistido no Supabase com controle de acesso por usuário.'}
              </p>
            </div>
          </div>
        </div>

        {canEdit && (
          <form
            onSubmit={handleSaveSimulation}
            className="mt-4 grid grid-cols-1 gap-3 rounded-xl border border-slate-200 bg-walco-surface p-4 md:grid-cols-12 md:items-end"
          >
            <div className="md:col-span-5">
              <label
                htmlFor="solar-project-name"
                className="block text-[11px] font-bold tracking-wide text-walco-navy-900 uppercase"
              >
                Nome do Projeto / Obra *
              </label>
              <input
                id="solar-project-name"
                type="text"
                required
                value={projectName}
                onChange={(e) => setProjectName(e.target.value)}
                placeholder="Ex.: Usina Galpão Logístico 100 kWp"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-4">
              <label
                htmlFor="solar-client-name"
                className="block text-[11px] font-bold tracking-wide text-walco-navy-900 uppercase"
              >
                Cliente (opcional)
              </label>
              <input
                id="solar-client-name"
                type="text"
                value={clientName}
                onChange={(e) => setClientName(e.target.value)}
                placeholder="Nome do cliente ou empresa"
                className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-walco-graphite-900 focus:border-walco-navy-600 focus:outline-none"
              />
            </div>

            <div className="md:col-span-3">
              <button
                type="submit"
                disabled={saving || !result.isValid}
                className="inline-flex w-full items-center justify-center gap-2 rounded-lg bg-walco-navy-900 px-4 py-2.5 text-xs font-bold text-white transition-colors hover:bg-walco-navy-800 disabled:opacity-60"
              >
                {saving ? (
                  <Loader2 className="h-4 w-4 animate-spin text-walco-green-400" />
                ) : (
                  <Save className="h-4 w-4 text-walco-green-400" />
                )}
                <span>Salvar Simulação</span>
              </button>
            </div>
          </form>
        )}

        {saveFeedback && (
          <div
            className={`mt-3 rounded-xl border px-4 py-2.5 text-xs font-medium ${
              saveFeedback.type === 'ok'
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-rose-200 bg-rose-50 text-rose-900'
            }`}
          >
            {saveFeedback.text}
          </div>
        )}

        <div className="mt-4">
          {historyLoadError && (
            <div className="mb-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
              Erro ao consultar histórico no banco: {historyLoadError}
            </div>
          )}
          {loadingList ? (
            <div className="flex items-center gap-2 py-4 text-xs text-walco-graphite-600">
              <Loader2 className="h-4 w-4 animate-spin text-walco-navy-900" />
              <span>Carregando simulações...</span>
            </div>
          ) : simulations.length === 0 ? (
            <p className="py-4 text-xs text-walco-graphite-600">
              Nenhuma simulação salva ainda. Preencha o nome do projeto acima e clique em{' '}
              <strong>Salvar Simulação</strong>.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {simulations.map((sim) => (
                <div
                  key={sim.id}
                  className="flex flex-col justify-between gap-3 rounded-xl border border-slate-200 bg-white p-4 transition-colors hover:border-walco-navy-600/35"
                >
                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h4 className="text-sm font-bold text-walco-navy-900">{sim.project_name}</h4>
                        <p className="text-xs text-walco-graphite-600">
                          {sim.client_name ? `${sim.client_name} • ` : ''}
                          {sim.city_label}
                        </p>
                      </div>
                      <span
                        className={`shrink-0 rounded-full px-2 py-0.5 text-[10px] font-bold ${
                          sim.regulatory_class === 'microgeracao'
                            ? 'bg-emerald-50 text-emerald-700'
                            : 'bg-amber-50 text-amber-800'
                        }`}
                      >
                        {sim.regulatory_class === 'microgeracao' ? 'Micro' : 'Mini'}
                      </span>
                    </div>

                    <div className="mt-2.5 flex flex-wrap gap-x-4 gap-y-1 text-xs text-walco-graphite-600">
                      <span>
                        <strong className="text-walco-navy-900">{sim.dc_power_kwp} kWp</strong> /{' '}
                        {sim.ac_power_kw} kW
                      </span>
                      <span>
                        Overload:{' '}
                        <strong className="text-walco-navy-900">
                          {formatNumber(sim.overload_percent, 1)}%
                        </strong>
                      </span>
                      <span>
                        Geração:{' '}
                        <strong className="text-emerald-700">
                          {formatNumber(sim.monthly_kwh, 0)} kWh/mês
                        </strong>
                      </span>
                    </div>
                  </div>

                  <div className="flex items-center justify-end gap-2 border-t border-slate-100 pt-2.5">
                    <button
                      type="button"
                      onClick={() => handleLoadSimulation(sim)}
                      className="rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
                    >
                      Carregar
                    </button>
                    {canEdit && (
                      <button
                        type="button"
                        onClick={() => void handleDeleteSimulation(sim.id)}
                        className="inline-flex items-center gap-1 rounded-lg border border-rose-200 px-2.5 py-1.5 text-xs font-semibold text-rose-700 hover:bg-rose-50"
                        aria-label={`Excluir ${sim.project_name}`}
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Excluir</span>
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>
    </div>
  );
}
