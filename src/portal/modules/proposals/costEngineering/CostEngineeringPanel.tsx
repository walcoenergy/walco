import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type Dispatch,
  type SetStateAction,
} from 'react';
import {
  AlertTriangle,
  Calculator,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  FileText,
  FileUp,
  Loader2,
  Lock,
  Plus,
  Sparkles,
  Trash2,
  X,
  Zap,
} from 'lucide-react';
import { ConfirmDialogModal } from '../../../components/ConfirmDialogModal';
import { SOLAR_CITIES } from '../../solar-calculator/solarCities';
import { calculateSolarEstimate } from '../../solar-calculator/solarMath';
import { computeProposalTotals, formatCurrencyBrl } from '../proposalTemplates';
import type { ProposalDraft } from '../proposalTypes';
import { listCatalogItems } from './catalogService';
import {
  buildClientInvestmentItemsFromCostSheet,
  buildExecutiveClientScopeFromCostSheet,
} from './clientProposalSync';
import { exportCostSheetCsv, exportCostSheetPdf, type KitExportMode } from './costExport';
import {
  computeCostSheetTotals,
  createDefaultCostSheet,
  kwpFromSheet,
  lineTotal,
  refreshLaborQuantities,
  switchKitPricingMode,
} from './costMath';
import type {
  CableInstallMethod,
  CableInsulationType,
  CatalogItem,
  CircuitSizingSummary,
  ClientPresentationMode,
  ConduitMaterial,
  CostFinancialRegime,
  CostInverter,
  CostLine,
  GridType,
  KitPricingMode,
  NeutralSizingMode,
  ProposalCostSheet,
} from './costTypes';
import {
  buildElectricalInsumos,
  CABLE_INSULATION_LABELS,
  CONDUIT_MATERIAL_LABELS,
  GRID_INFO,
  INSTALL_METHOD_LABELS,
  NEUTRAL_MODE_LABELS,
} from './electricalSizing';
import { ProposalDocumentsPanel } from './ProposalDocumentsPanel';
import { uploadProposalDocument } from './proposalDocumentsService';
import {
  parseInverterDatasheetFile,
  parseSupplierQuoteFile,
  type InverterDatasheetModelSpec,
} from './technicalDocParserService';

function parseFlexibleNum(raw: string): number {
  const clean = raw.replace(/\s+/g, '').replace(/[^0-9.,]/g, '');
  if (!clean) return 0;
  let normalized = clean;
  if (clean.includes(',') && clean.includes('.')) {
    normalized = clean.replace(/\./g, '').replace(',', '.');
  } else if (clean.includes(',')) {
    normalized = clean.replace(',', '.');
  }
  const n = Number(normalized);
  return Number.isFinite(n) && n >= 0 ? n : 0;
}

function fmtNumInput(n: number): string {
  return Number.isFinite(n) && n > 0 ? String(n).replace('.', ',') : '';
}

function CostDecimalInput({
  value,
  onChange,
  disabled = false,
  placeholder = '0,00',
  className = '',
}: {
  value: number;
  onChange: (num: number) => void;
  disabled?: boolean;
  placeholder?: string;
  className?: string;
}) {
  const [raw, setRaw] = useState<string>(() => fmtNumInput(value));
  const focusedRef = useRef(false);

  useEffect(() => {
    if (!focusedRef.current) {
      setRaw(fmtNumInput(value));
    }
  }, [value]);

  return (
    <input
      type="text"
      inputMode="decimal"
      disabled={disabled}
      placeholder={placeholder}
      value={disabled ? '' : raw}
      onFocus={() => {
        focusedRef.current = true;
      }}
      onChange={(e) => {
        const cleaned = e.target.value.replace(/[^0-9.,]/g, '');
        setRaw(cleaned);
        onChange(parseFlexibleNum(cleaned));
      }}
      onBlur={() => {
        focusedRef.current = false;
        setRaw(fmtNumInput(parseFlexibleNum(raw)));
      }}
      className={className}
    />
  );
}

function makeId(prefix: string): string {
  return `${prefix}-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

const LABOR_PER_MODULE_CHIPS = [100, 150, 170, 200, 250];

interface CostEngineeringPanelProps {
  draft: ProposalDraft;
  setDraft: Dispatch<SetStateAction<ProposalDraft>>;
  profileId: string;
  canEdit: boolean;
  brandName: string;
  onToast: (t: { type: 'ok' | 'err'; text: string }) => void;
}

export function CostEngineeringPanel({
  draft,
  setDraft,
  profileId,
  canEdit,
  brandName,
  onToast,
}: CostEngineeringPanelProps) {
  const [catalog, setCatalog] = useState<CatalogItem[]>([]);
  const [catalogLoading, setCatalogLoading] = useState(true);
  const [summaries, setSummaries] = useState<CircuitSizingSummary[]>([]);
  const [parsingQuote, setParsingQuote] = useState(false);
  const [parsingDatasheetId, setParsingDatasheetId] = useState<string | null>(null);
  const [quickCatalogKey, setQuickCatalogKey] = useState('');
  const [applyModalOpen, setApplyModalOpen] = useState(false);
  const [docsRefreshSignal, setDocsRefreshSignal] = useState(0);
  const [exportKitMode, setExportKitMode] = useState<KitExportMode>('total_only');
  const [showSolarToolsForNonSolar, setShowSolarToolsForNonSolar] = useState(false);
  const [lastQuoteTotalDiff, setLastQuoteTotalDiff] = useState<{
    quoteTotal: number;
    itemsSum: number;
  } | null>(null);
  const [datasheetModelsByInvId, setDatasheetModelsByInvId] = useState<
    Record<string, { manufacturer: string; models: InverterDatasheetModelSpec[] }>
  >({});
  const [pendingDatasheetSelection, setPendingDatasheetSelection] = useState<{
    inverterId: string;
    manufacturer: string;
    models: InverterDatasheetModelSpec[];
    selectedIdx: number;
    targetPowerKw: number;
  } | null>(null);
  const [pendingDatasheetMismatch, setPendingDatasheetMismatch] = useState<{
    inverterId: string;
    manufacturer: string;
    spec: InverterDatasheetModelSpec;
    targetPowerKw: number;
    proportionalCurrentA: number;
  } | null>(null);

  const quoteInputRef = useRef<HTMLInputElement | null>(null);
  const datasheetInputRef = useRef<HTMLInputElement | null>(null);
  const activeDatasheetInverterIdRef = useRef<string | null>(null);

  useEffect(() => {
    let active = true;
    void listCatalogItems({ includeInactive: false }).then(({ data, error }) => {
      if (!active) return;
      if (error) {
        onToast({ type: 'err', text: `Erro ao carregar Catálogo & Preços: ${error}` });
      }
      setCatalog(data);
      setCatalogLoading(false);
    });
    return () => {
      active = false;
    };
  }, [onToast]);

  const sheet = draft.costSheet ?? null;

  const updateSheet = (updater: (prev: ProposalCostSheet) => ProposalCostSheet) => {
    setDraft((prev) => {
      if (!prev.costSheet) return prev;
      return {
        ...prev,
        costSheet: {
          ...updater(prev.costSheet),
          updatedAt: new Date().toISOString(),
        },
      };
    });
  };

  const quickCatalogOptions = useMemo(() => {
    const allowed = new Set(['insumo_geral', 'conector', 'cabo_cc', 'string_box']);
    return catalog.filter((c) => allowed.has(c.category));
  }, [catalog]);

  const totals = useMemo(() => {
    if (!sheet) return null;
    return computeCostSheetTotals(sheet);
  }, [sheet]);

  const kwp = useMemo(() => (sheet ? kwpFromSheet(sheet) : 0), [sheet]);
  const currentProposalTotal = useMemo(() => computeProposalTotals(draft).totalBrl, [draft]);
  const hasProposalDivergence = Boolean(
    sheet && totals && Math.abs(totals.grandTotal - currentProposalTotal) >= 0.01
  );
  const missingPriceCount = useMemo(
    () => (sheet ? sheet.insumos.filter((l) => l.priceMissing || l.unitPriceBrl <= 0).length : 0),
    [sheet]
  );

  const isSolarCategory = draft.category === 'solar_bess';
  const isItemizedKit = sheet?.kit.pricingMode === 'itemizado';

  const handleInitSheet = () => {
    const created = createDefaultCostSheet(catalog, draft.category);
    setDraft((prev) => ({
      ...prev,
      costSheet: created,
    }));
    setLastQuoteTotalDiff(null);
    onToast({
      type: 'ok',
      text: 'Planilha interna de custos iniciada com os parâmetros do Catálogo & Preços.',
    });
  };

  // --- A. Importar orçamento de fornecedor (IA) ---
  const handleQuoteFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file || !sheet) return;

    setParsingQuote(true);
    const { data, error } = await parseSupplierQuoteFile(file);
    setParsingQuote(false);

    if (error || !data) {
      onToast({ type: 'err', text: error || 'Não foi possível ler o orçamento do fornecedor.' });
      return;
    }

    const totalKitPrice =
      Math.round(((Number(data.totalPriceBrl) || 0) + (Number(data.freightBrl) || 0)) * 100) / 100;

    const round2Local = (n: number) => Math.round((Number.isFinite(n) ? n : 0) * 100) / 100;

    const rawParsedLines = data.items.map((it) => {
      const qty = Math.max(0.01, Number(it.quantity) || 1);
      const unitFromAi = Number(it.unitPriceBrl) > 0 ? round2Local(Number(it.unitPriceBrl)) : 0;
      const totFromAi = Number(it.totalPriceBrl) > 0 ? round2Local(Number(it.totalPriceBrl)) : 0;
      const resolvedUnit = unitFromAi > 0 ? unitFromAi : totFromAi > 0 ? round2Local(totFromAi / qty) : 0;
      const origDisplayTotal = totFromAi > 0 ? totFromAi : resolvedUnit > 0 ? round2Local(resolvedUnit * qty) : 0;
      return {
        description: it.description,
        unit: it.unit || 'un',
        quantity: qty,
        resolvedUnit,
        origDisplayTotal,
      };
    });

    const hasItemPrices = rawParsedLines.some((l) => l.resolvedUnit > 0);
    // Opção 2A: solar_bess mantém Kit Fechado por padrão; demais categorias com preços abrem em Preço por item
    const targetMode: KitPricingMode = !isSolarCategory && hasItemPrices ? 'itemizado' : 'fechado';

    const kitItems: CostLine[] = rawParsedLines.map((l) => ({
      id: makeId('kit'),
      description: l.description,
      unit: l.unit,
      quantity: l.quantity,
      unitPriceBrl: targetMode === 'itemizado' ? l.resolvedUnit : 0,
      originalUnitPriceBrl: l.resolvedUnit > 0 ? l.resolvedUnit : undefined,
      source: 'auto',
      note:
        targetMode === 'itemizado'
          ? undefined
          : l.origDisplayTotal > 0
            ? `Valor original ${formatCurrencyBrl(l.origDisplayTotal)} — incluso no kit`
            : 'Incluso no kit',
    }));

    const freightVal = round2Local(Number(data.freightBrl) || 0);
    if (targetMode === 'itemizado' && freightVal > 0) {
      kitItems.push({
        id: makeId('kit'),
        description: 'Frete / Transporte do Fornecedor',
        unit: 'vb',
        quantity: 1,
        unitPriceBrl: freightVal,
        originalUnitPriceBrl: freightVal,
        source: 'auto',
      });
    }

    if (targetMode === 'itemizado' && totalKitPrice > 0) {
      const itemsSum = round2Local(kitItems.reduce((s, it) => s + lineTotal(it), 0));
      if (Math.abs(totalKitPrice - itemsSum) >= 0.05) {
        setLastQuoteTotalDiff({ quoteTotal: totalKitPrice, itemsSum });
      } else {
        setLastQuoteTotalDiff(null);
      }
    } else {
      setLastQuoteTotalDiff(null);
    }

    const parsedInverters: CostInverter[] =
      data.inverters.length > 0
        ? data.inverters.map((inv) => ({
            id: makeId('inv'),
            label: inv.model || `Inversor ${inv.acPowerKw} kW`,
            quantity: Math.max(1, Math.round(inv.quantity || 1)),
            acPowerKw: Number(inv.acPowerKw) || 0,
            maxAcCurrentA: null,
            recommendedCableMm2: null,
            recommendedBreakerA: null,
            mpptCount: 2,
          }))
        : sheet.electrical.inverters;

    updateSheet((prev) => {
      const next: ProposalCostSheet = {
        ...prev,
        kit: {
          ...prev.kit,
          supplier: data.supplierName || prev.kit.supplier,
          description:
            data.kitDescription ||
            (data.quoteNumber ? `Cotação ${data.quoteNumber}` : prev.kit.description),
          pricingMode: targetMode,
          priceBrl:
            targetMode === 'itemizado'
              ? 0
              : totalKitPrice > 0
                ? totalKitPrice
                : prev.kit.priceBrl,
          moduleWp: data.moduleWp > 0 ? data.moduleWp : prev.kit.moduleWp,
          moduleQuantity: data.moduleQuantity > 0 ? data.moduleQuantity : prev.kit.moduleQuantity,
          items: kitItems.length > 0 ? kitItems : prev.kit.items,
        },
        electrical:
          data.inverters.length > 0
            ? {
                ...prev.electrical,
                inverters: parsedInverters,
              }
            : prev.electrical,
      };
      return isSolarCategory ? refreshLaborQuantities(next) : next;
    });

    if (draft.id) {
      const { error: upErr } = await uploadProposalDocument(
        draft.id,
        file,
        'orcamento_fornecedor',
        profileId
      );
      if (!upErr) setDocsRefreshSignal((s) => s + 1);
    }

    const finalShownTotal =
      targetMode === 'itemizado'
        ? round2Local(kitItems.reduce((s, it) => s + lineTotal(it), 0))
        : totalKitPrice;

    onToast({
      type: 'ok',
      text: `Orçamento lido (${targetMode === 'itemizado' ? 'preço por item' : 'kit fechado'}): ${data.supplierName || 'Fornecedor'} • ${formatCurrencyBrl(finalShownTotal)} • ${kitItems.length} item(ns).`,
    });
  };

  // --- B. Ler datasheet de inversor (IA) ---
  const applyDatasheetModel = (
    targetId: string,
    manufacturer: string,
    spec: InverterDatasheetModelSpec,
    overridePowerKw?: number,
    overrideCurrentA?: number
  ) => {
    const finalPower = overridePowerKw && overridePowerKw > 0 ? overridePowerKw : spec.nominalAcPowerKw;
    const finalCurrent =
      overrideCurrentA && overrideCurrentA > 0 ? overrideCurrentA : spec.maxAcOutputCurrentA;
    const labelParts = [
      manufacturer,
      overridePowerKw && overridePowerKw > 0 ? `${overridePowerKw} kW (base ${spec.model})` : spec.model,
    ]
      .filter(Boolean)
      .join(' ')
      .trim();

    updateSheet((prev) => ({
      ...prev,
      electrical: {
        ...prev.electrical,
        inverters: prev.electrical.inverters.map((inv) =>
          inv.id === targetId
            ? {
                ...inv,
                label: labelParts || inv.label,
                acPowerKw: finalPower > 0 ? finalPower : inv.acPowerKw,
                maxAcCurrentA: finalCurrent > 0 ? finalCurrent : inv.maxAcCurrentA,
                mpptCount: spec.mpptCount > 0 ? spec.mpptCount : inv.mpptCount,
                recommendedCableMm2:
                  spec.recommendedAcCableMm2 > 0
                    ? spec.recommendedAcCableMm2
                    : inv.recommendedCableMm2,
                recommendedBreakerA:
                  spec.recommendedBreakerA > 0 ? spec.recommendedBreakerA : inv.recommendedBreakerA,
              }
            : inv
        ),
      },
    }));

    if (sheet && spec.grid !== sheet.electrical.grid) {
      onToast({
        type: 'err',
        text: `Datasheet aplicado (${finalPower} kW / ${finalCurrent} A). Atenção: a rede detectada (${GRID_INFO[spec.grid].label}) difere da selecionada (${GRID_INFO[sheet.electrical.grid].label}) — ajuste manualmente se necessário.`,
      });
    } else {
      onToast({
        type: 'ok',
        text: `Datasheet aplicado: ${labelParts || 'Inversor'} • ${finalPower} kW • Imax ${finalCurrent} A • ${spec.mpptCount} MPPT(s).`,
      });
    }
  };

  const triggerDatasheetUpload = (inverterId: string) => {
    activeDatasheetInverterIdRef.current = inverterId;
    datasheetInputRef.current?.click();
  };

  const handleDatasheetFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    const targetId = activeDatasheetInverterIdRef.current;
    if (!file || !targetId || !sheet) return;

    const currentInv = sheet.electrical.inverters.find((i) => i.id === targetId);
    const kitInvItem = sheet.kit.items.find((it) =>
      it.description.toLowerCase().includes('inversor')
    );
    const targetModelHint =
      (currentInv?.label || '').trim() ||
      (kitInvItem?.description || '').trim() ||
      sheet.kit.description.trim();

    let targetPowerKw = currentInv && currentInv.acPowerKw > 0 ? currentInv.acPowerKw : 0;
    if (targetPowerKw <= 0 && targetModelHint) {
      const m = /(\d+(?:[.,]\d+)?)\s*(?:kw|k)\b/i.exec(targetModelHint);
      if (m) {
        targetPowerKw = Number(m[1].replace(',', '.')) || 0;
      }
    }

    setParsingDatasheetId(targetId);
    const { data, error } = await parseInverterDatasheetFile(file, {
      targetPowerKw: targetPowerKw > 0 ? targetPowerKw : undefined,
      targetModelHint: targetModelHint || undefined,
    });
    setParsingDatasheetId(null);

    if (error || !data) {
      onToast({ type: 'err', text: error || 'Não foi possível ler o datasheet do inversor.' });
      return;
    }

    if (draft.id) {
      const { error: upErr } = await uploadProposalDocument(draft.id, file, 'datasheet', profileId);
      if (!upErr) setDocsRefreshSignal((s) => s + 1);
    }

    const modelsList = Array.isArray(data.models) && data.models.length > 0 ? data.models : [data];

    if (modelsList.length > 1) {
      let bestIdx = 0;
      if (targetModelHint) {
        const hintLow = targetModelHint.toLowerCase();
        const exactIdx = modelsList.findIndex(
          (m) => m.model && hintLow.includes(m.model.toLowerCase())
        );
        if (exactIdx >= 0) bestIdx = exactIdx;
      }
      if (bestIdx === 0 && targetPowerKw > 0) {
        let bestDiff = Math.abs(modelsList[0].nominalAcPowerKw - targetPowerKw);
        for (let i = 1; i < modelsList.length; i++) {
          const d = Math.abs(modelsList[i].nominalAcPowerKw - targetPowerKw);
          if (d < bestDiff) {
            bestDiff = d;
            bestIdx = i;
          }
        }
      }

      setDatasheetModelsByInvId((prev) => ({
        ...prev,
        [targetId]: { manufacturer: data.manufacturer, models: modelsList },
      }));
      setPendingDatasheetSelection({
        inverterId: targetId,
        manufacturer: data.manufacturer,
        models: modelsList,
        selectedIdx: bestIdx,
        targetPowerKw,
      });
      return;
    }

    // Fallback de segurança caso a função tenha retornado 1 modelo com potência diferente do kit/linha
    if (
      targetPowerKw > 0 &&
      data.nominalAcPowerKw > 0 &&
      Math.abs(data.nominalAcPowerKw - targetPowerKw) >= 2
    ) {
      const ratio = targetPowerKw / data.nominalAcPowerKw;
      const proportionalCurrentA =
        Math.round((data.maxAcOutputCurrentA > 0 ? data.maxAcOutputCurrentA * ratio : 0) * 10) / 10;
      setPendingDatasheetMismatch({
        inverterId: targetId,
        manufacturer: data.manufacturer,
        spec: data,
        targetPowerKw,
        proportionalCurrentA,
      });
      return;
    }

    applyDatasheetModel(targetId, data.manufacturer, data);
  };

  // --- Calcular dimensionamento NBR 5410 ---
  const handleCalculateSizing = () => {
    if (!sheet) return;
    const result = buildElectricalInsumos(sheet.electrical, sheet.kit.moduleQuantity, catalog);
    setSummaries(result.summaries);
    updateSheet((prev) => ({
      ...prev,
      insumos: [...result.lines, ...prev.insumos.filter((l) => l.source === 'manual')],
      sizingWarnings: result.warnings,
    }));
    if (result.lines.length === 0) {
      onToast({ type: 'err', text: result.warnings[0] || 'Nada foi calculado.' });
    } else {
      onToast({
        type: 'ok',
        text: `Dimensionamento NBR 5410 concluído: ${result.lines.length} linha(s) de insumos calculadas${result.warnings.length > 0 ? ` (${result.warnings.length} alerta(s))` : ''}.`,
      });
    }
  };

  // --- Adicionar insumo do catálogo ---
  const handleAddCatalogInsumo = () => {
    if (!quickCatalogKey) return;
    const found = catalog.find((c) => c.item_key === quickCatalogKey);
    if (!found) return;
    updateSheet((prev) => ({
      ...prev,
      insumos: [
        ...prev.insumos,
        {
          id: makeId('ins'),
          description: found.name,
          unit: found.unit,
          quantity: 1,
          unitPriceBrl: Number(found.price_brl) || 0,
          catalogKey: found.item_key,
          source: 'manual',
          priceMissing: Number(found.price_brl) <= 0,
        },
      ],
    }));
    setQuickCatalogKey('');
  };

  // --- Aplicar na proposta do cliente ---
  const handleConfirmApplyToProposal = () => {
    if (!sheet || !totals) return;

    const scopeLines = buildExecutiveClientScopeFromCostSheet(sheet, draft.category);
    const investmentItems = buildClientInvestmentItemsFromCostSheet(sheet, totals, draft.category);

    setDraft((prev) => {
      let nextSolarAttachment = prev.solarAttachment;
      let nextOptions = prev.options;
      let nextTitle = prev.title;

      if (prev.category === 'solar_bess' && kwp > 0) {
        const totalAcKw =
          sheet.electrical.inverters.reduce(
            (sum, inv) =>
              sum + Math.max(0, Number(inv.acPowerKw) || 0) * Math.max(1, Math.round(inv.quantity || 1)),
            0
          ) ||
          prev.solarAttachment?.acPowerKw ||
          kwp;

        const cityKey = prev.solarAttachment?.cityKey || SOLAR_CITIES[0].key;
        const cityMeta = SOLAR_CITIES.find((c) => c.key === cityKey) ?? SOLAR_CITIES[0];
        const hsp = prev.solarAttachment?.hsp || cityMeta.hsp;
        const orientation = prev.solarAttachment?.orientation || 'norte';
        const tiltDegrees = prev.solarAttachment?.tiltDegrees ?? 15;
        const prPercent = prev.solarAttachment?.prPercent ?? 79;
        const tariffBrl = prev.solarAttachment?.tariffBrl ?? 1.1;

        const est = calculateSolarEstimate({
          dcPowerKwp: kwp,
          acPowerKw: totalAcKw,
          hsp,
          prPercent,
          tariffBrl,
          cityKey,
          orientation,
          tiltDegrees,
        });

        if (est.isValid) {
          nextOptions = { ...prev.options, includeSolarAttachment: true };
          nextSolarAttachment = {
            simulationId: prev.solarAttachment?.simulationId || `cost-${Date.now()}`,
            projectName: prev.client.name.trim()
              ? `${prev.proposalNumber} — ${prev.client.name.trim()}`
              : `UFV ${kwp.toFixed(2).replace('.', ',')} kWp`,
            cityKey,
            cityLabel: prev.solarAttachment?.cityLabel || cityMeta.label,
            hsp,
            orientation,
            tiltDegrees,
            dataSourceLabel: est.dataSourceLabel,
            dcPowerKwp: kwp,
            acPowerKw: totalAcKw,
            modulePowerWp: sheet.kit.moduleWp > 0 ? sheet.kit.moduleWp : null,
            moduleQuantity: sheet.kit.moduleQuantity > 0 ? sheet.kit.moduleQuantity : null,
            inverterUnitKw:
              sheet.electrical.inverters.length === 1 && sheet.electrical.inverters[0].acPowerKw > 0
                ? sheet.electrical.inverters[0].acPowerKw
                : null,
            inverterQuantity:
              sheet.electrical.inverters.reduce((s, i) => s + Math.max(1, Math.round(i.quantity || 1)), 0) ||
              null,
            prPercent,
            tariffBrl,
            dailyKwh: est.dailyKwh,
            monthlyKwh: est.monthlyKwh,
            annualKwh: est.annualKwh,
            monthlySavingsBrl: est.monthlySavingsBrl,
            annualSavingsBrl: est.annualSavingsBrl,
            regulatoryClass: est.regulatoryClass,
          };
        }

        const isAutoTitle =
          !prev.title.trim() ||
          /^sistema fotovoltaico\s+[\d.,]+\s*kwp/i.test(prev.title.trim()) ||
          prev.title.includes('Conectado à Rede');
        if (isAutoTitle && sheet.kit.moduleQuantity > 0 && sheet.kit.moduleWp > 0) {
          nextTitle = `Sistema Fotovoltaico ${kwp.toFixed(2).replace('.', ',')} kWp (${sheet.kit.moduleQuantity} Módulos ${sheet.kit.moduleWp} Wp)`;
        }
      }

      return {
        ...prev,
        title: nextTitle,
        pricingMode: 'grouped',
        scopeItems: scopeLines.length > 0 ? scopeLines : prev.scopeItems,
        investmentItems,
        discountValue: 0,
        options: nextOptions,
        solarAttachment: nextSolarAttachment,
      };
    });

    setApplyModalOpen(false);
    onToast({
      type: 'ok',
      text: `Proposta e Anexo Solar sincronizados: ${scopeLines.length} item(ns) no escopo, ${kwp.toFixed(2).replace('.', ',')} kWp e total de ${formatCurrencyBrl(totals.grandTotal)} (sem expor BDI, impostos ou rateios).`,
    });
  };

  if (catalogLoading) {
    return (
      <div className="flex items-center justify-center rounded-2xl border border-slate-200 bg-white py-14 text-xs text-walco-graphite-600">
        <Loader2 className="mr-2 h-5 w-5 animate-spin text-walco-navy-900" />
        <span>Carregando catálogo e planilha de custos...</span>
      </div>
    );
  }

  if (!sheet || !totals) {
    return (
      <section className="rounded-2xl border border-amber-200 bg-white p-8 text-center shadow-sm">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600 ring-1 ring-amber-200">
          <Lock className="h-6 w-6" />
        </div>
        <h3 className="mt-4 text-lg font-bold text-walco-navy-900">
          Engenharia de Custos &amp; Dimensionamento (Uso Interno)
        </h3>
        <p className="mx-auto mt-1.5 max-w-xl text-xs leading-relaxed text-walco-graphite-600 sm:text-sm">
          Monte a composição real de custos da usina com <strong>Kit</strong>,{' '}
          <strong>Insumos NBR 5410 automáticos</strong> (cabos, disjuntores, DPS, QDC e
          eletrodutos), <strong>Mão de Obra</strong>, <strong>Contingência</strong>,{' '}
          <strong>BDI</strong> e <strong>Impostos</strong>. Esses dados ficam isolados e nunca são
          exibidos ao cliente.
        </p>
        {canEdit && (
          <button
            type="button"
            onClick={handleInitSheet}
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-walco-navy-900 px-5 py-3 text-xs font-bold text-white shadow-sm hover:bg-walco-navy-800"
          >
            <Calculator className="h-4 w-4 text-walco-green-400" />
            <span>Iniciar planilha de custos</span>
          </button>
        )}
      </section>
    );
  }

  return (
    <div className="space-y-5">
      {/* Banner de sigilo interno */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
        <div className="flex items-center gap-2 font-semibold">
          <Lock className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            Ambiente estritamente interno (Admin / Operador). BDI, impostos, rateios e custos nunca
            são salvos no payload visível ao cliente.
          </span>
        </div>
        <a
          href="#/modulo/catalogo"
          className="font-bold text-amber-900 underline hover:text-amber-700"
        >
          Abrir Catálogo &amp; Preços
        </a>
      </div>

      {/* Hidden file inputs para IA */}
      <input
        ref={quoteInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        onChange={(e) => void handleQuoteFileChange(e)}
        className="hidden"
      />
      <input
        ref={datasheetInputRef}
        type="file"
        accept=".pdf,.png,.jpg,.jpeg,.webp"
        onChange={(e) => void handleDatasheetFileChange(e)}
        className="hidden"
      />

      {/* A. KIT / EQUIPAMENTOS (1.1.1) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              {isSolarCategory
                ? '1.1.1 — Kit / Equipamentos do Fornecedor'
                : '1.1.1 — Equipamentos e Lista de Materiais do Fornecedor'}
            </h3>
            <p className="text-xs text-walco-graphite-600">
              {isItemizedKit
                ? 'Edite preços, quantidades ou exclua itens — o total é recalculado automaticamente.'
                : 'Valor fechado do kit + subitens inclusos (sem duplicar preço).'}
              {kwp > 0 && (
                <span className="ml-2 rounded bg-walco-green-500/15 px-2 py-0.5 font-bold text-walco-green-800">
                  {kwp.toFixed(2).replace('.', ',')} kWp
                </span>
              )}
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              disabled={parsingQuote}
              onClick={() => quoteInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-walco-navy-900 px-3.5 py-2 text-xs font-bold text-white hover:bg-walco-navy-800 disabled:opacity-60"
            >
              {parsingQuote ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-walco-green-400" />
              ) : (
                <Sparkles className="h-3.5 w-3.5 text-walco-green-400" />
              )}
              <span>
                {parsingQuote ? 'Lendo orçamento...' : 'Importar orçamento do fornecedor (IA)'}
              </span>
            </button>
          )}
        </div>

        {/* Seletor de modo: Kit fechado vs Preço por item */}
        <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-200 bg-walco-surface p-2">
          <span className="pl-1 text-[11px] font-bold text-walco-navy-900 uppercase">
            Modo de precificação 1.1.1:
          </span>
          <div className="inline-flex rounded-lg border border-slate-200 bg-white p-0.5">
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                updateSheet((p) => switchKitPricingMode(p, 'fechado'));
                setLastQuoteTotalDiff(null);
              }}
              className={`rounded-md px-3 py-1 text-[11px] font-bold transition-colors ${
                !isItemizedKit
                  ? 'bg-walco-navy-900 text-white'
                  : 'text-slate-600 hover:text-walco-navy-900'
              }`}
            >
              Kit fechado (valor único)
            </button>
            <button
              type="button"
              disabled={!canEdit}
              onClick={() => {
                updateSheet((p) => switchKitPricingMode(p, 'itemizado'));
                setLastQuoteTotalDiff(null);
              }}
              className={`rounded-md px-3 py-1 text-[11px] font-bold transition-colors ${
                isItemizedKit
                  ? 'bg-walco-green-500 text-walco-navy-950'
                  : 'text-slate-600 hover:text-walco-navy-900'
              }`}
            >
              Preço por item (recalcula total)
            </button>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-12">
          <div className="sm:col-span-4">
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Fornecedor / Distribuidor
            </label>
            <input
              type="text"
              value={sheet.kit.supplier}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({ ...p, kit: { ...p.kit, supplier: e.target.value } }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              placeholder="Ex.: Distribuidor Regional"
            />
          </div>
          <div className="sm:col-span-5">
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              {isSolarCategory ? 'Descrição do Kit' : 'Descrição do Orçamento / Lote'}
            </label>
            <input
              type="text"
              value={sheet.kit.description}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({ ...p, kit: { ...p.kit, description: e.target.value } }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
              placeholder={
                isSolarCategory
                  ? 'Ex.: Kit Gerador 30 kW Trifásico 380V'
                  : 'Ex.: Materiais para Adequação RSD'
              }
            />
          </div>
          <div className="sm:col-span-3">
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              {isItemizedKit ? 'Total dos Itens (auto)' : 'Valor Total do Kit (R$)'}
            </label>
            {isItemizedKit ? (
              <div className="mt-1 flex items-center justify-between rounded-lg border border-walco-green-500/40 bg-walco-green-500/10 px-3 py-2 text-xs font-extrabold text-walco-navy-950">
                <span>{formatCurrencyBrl(totals.kitTotal)}</span>
                <span className="text-[9px] font-bold tracking-wider text-walco-green-800 uppercase">
                  Auto
                </span>
              </div>
            ) : (
              <CostDecimalInput
                value={sheet.kit.priceBrl}
                disabled={!canEdit}
                onChange={(num) => updateSheet((p) => ({ ...p, kit: { ...p.kit, priceBrl: num } }))}
                className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold text-walco-navy-900"
              />
            )}
          </div>

          {(isSolarCategory || showSolarToolsForNonSolar) && (
            <>
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                  Potência do Módulo (Wp)
                </label>
                <CostDecimalInput
                  value={sheet.kit.moduleWp}
                  disabled={!canEdit}
                  placeholder="Ex.: 600"
                  onChange={(num) => updateSheet((p) => ({ ...p, kit: { ...p.kit, moduleWp: num } }))}
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
                  Quantidade de Módulos
                </label>
                <CostDecimalInput
                  value={sheet.kit.moduleQuantity}
                  disabled={!canEdit}
                  placeholder="Ex.: 48"
                  onChange={(num) =>
                    updateSheet((p) =>
                      refreshLaborQuantities({
                        ...p,
                        kit: { ...p.kit, moduleQuantity: Math.round(num) },
                      })
                    )
                  }
                  className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
                />
              </div>
              <div className="sm:col-span-4 flex items-end">
                <div className="w-full rounded-lg border border-slate-200 bg-walco-surface px-3 py-2 text-xs">
                  <span className="text-slate-500">Potência total:</span>{' '}
                  <strong className="text-walco-navy-900">
                    {kwp.toFixed(2).replace('.', ',')} kWp
                  </strong>
                </div>
              </div>
            </>
          )}
        </div>

        {/* Aviso opcional de divergência entre soma dos itens lidos e total da cotação */}
        {lastQuoteTotalDiff && isItemizedKit && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-3.5 py-2 text-[11px] text-amber-950">
            <div className="flex items-center gap-2">
              <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-amber-600" />
              <span>
                Soma dos itens lidos (<strong>{formatCurrencyBrl(lastQuoteTotalDiff.itemsSum)}</strong>
                ) difere do total impresso na cotação (
                <strong>{formatCurrencyBrl(lastQuoteTotalDiff.quoteTotal)}</strong>).
              </span>
            </div>
            <div className="flex items-center gap-2">
              {canEdit && (
                <button
                  type="button"
                  onClick={() => {
                    const diff =
                      Math.round((lastQuoteTotalDiff.quoteTotal - lastQuoteTotalDiff.itemsSum) * 100) /
                      100;
                    updateSheet((p) => ({
                      ...p,
                      kit: {
                        ...p.kit,
                        items: [
                          ...p.kit.items,
                          {
                            id: makeId('kit'),
                            description:
                              diff < 0
                                ? 'Desconto / Ajuste comercial do fornecedor'
                                : 'Ajuste / Acréscimo do fornecedor',
                            unit: 'vb',
                            quantity: 1,
                            unitPriceBrl: diff,
                            originalUnitPriceBrl: diff,
                            source: 'manual',
                          },
                        ],
                      },
                    }));
                    setLastQuoteTotalDiff(null);
                  }}
                  className="rounded-lg bg-amber-500 px-2.5 py-1 font-bold text-walco-navy-950 hover:bg-amber-400"
                >
                  + Adicionar ajuste/desconto
                </button>
              )}
              <button
                type="button"
                onClick={() => setLastQuoteTotalDiff(null)}
                className="text-amber-800 hover:text-amber-950"
                aria-label="Fechar aviso"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}

        {/* Subitens do kit / lista de materiais */}
        <div className="mt-4">
          <div className="mb-2 flex items-center justify-between">
            <span className="text-[11px] font-bold text-walco-graphite-600 uppercase">
              {isItemizedKit
                ? 'Itens com preço individual (alterar ou excluir recalcula o total)'
                : 'Itens inclusos no kit (descritivo — valor R$ 0,00 por padrão)'}
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  updateSheet((p) => ({
                    ...p,
                    kit: {
                      ...p.kit,
                      items: [
                        ...p.kit.items,
                        {
                          id: makeId('kit'),
                          description: '',
                          unit: 'un',
                          quantity: 1,
                          unitPriceBrl: 0,
                          source: 'manual',
                          note: isItemizedKit ? undefined : 'Incluso no kit',
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900 hover:bg-walco-surface"
              >
                <Plus className="h-3 w-3 text-walco-green-600" />
                <span>{isItemizedKit ? 'Adicionar Item' : 'Item do Kit'}</span>
              </button>
            )}
          </div>

          {sheet.kit.items.length > 0 && (
            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full min-w-[660px] text-left text-xs">
                <thead className="bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
                  <tr>
                    <th className="px-3 py-2">Descrição</th>
                    <th className="w-20 px-2 py-2">Un.</th>
                    <th className="w-20 px-2 py-2">Qtd.</th>
                    {isItemizedKit ? (
                      <>
                        <th className="w-28 px-2 py-2">Vl. Unit. (R$)</th>
                        <th className="w-28 px-2 py-2 text-right">Total</th>
                      </>
                    ) : (
                      <th className="w-32 px-2 py-2 text-right">Situação</th>
                    )}
                    <th className="w-10 px-2 py-2" />
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {sheet.kit.items.map((it) => (
                    <tr key={it.id}>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={it.description}
                          disabled={!canEdit}
                          onChange={(e) =>
                            updateSheet((p) => ({
                              ...p,
                              kit: {
                                ...p.kit,
                                items: p.kit.items.map((x) =>
                                  x.id === it.id ? { ...x, description: e.target.value } : x
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                        {it.note && <div className="mt-0.5 text-[10px] text-slate-500">{it.note}</div>}
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={it.unit}
                          disabled={!canEdit}
                          onChange={(e) =>
                            updateSheet((p) => ({
                              ...p,
                              kit: {
                                ...p.kit,
                                items: p.kit.items.map((x) =>
                                  x.id === it.id ? { ...x, unit: e.target.value } : x
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <CostDecimalInput
                          value={it.quantity}
                          disabled={!canEdit}
                          onChange={(num) =>
                            updateSheet((p) => ({
                              ...p,
                              kit: {
                                ...p.kit,
                                items: p.kit.items.map((x) =>
                                  x.id === it.id ? { ...x, quantity: num } : x
                                ),
                              },
                            }))
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      {isItemizedKit ? (
                        <>
                          <td className="px-2 py-1.5">
                            <CostDecimalInput
                              value={it.unitPriceBrl}
                              disabled={!canEdit}
                              onChange={(num) =>
                                updateSheet((p) => ({
                                  ...p,
                                  kit: {
                                    ...p.kit,
                                    items: p.kit.items.map((x) =>
                                      x.id === it.id
                                        ? {
                                            ...x,
                                            unitPriceBrl: num,
                                            originalUnitPriceBrl: num > 0 ? num : x.originalUnitPriceBrl,
                                          }
                                        : x
                                    ),
                                  },
                                }))
                              }
                              className="w-full rounded border border-slate-200 px-2 py-1 text-xs font-semibold text-walco-navy-900"
                            />
                          </td>
                          <td className="px-2 py-1.5 text-right font-bold text-walco-navy-900">
                            {formatCurrencyBrl(lineTotal(it))}
                          </td>
                        </>
                      ) : (
                        <td className="px-2 py-1.5 text-right text-[11px] font-semibold text-walco-green-700">
                          {it.unitPriceBrl > 0 ? formatCurrencyBrl(lineTotal(it)) : 'Incluso no kit'}
                        </td>
                      )}
                      <td className="px-2 py-1.5 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSheet((p) => ({
                                ...p,
                                kit: {
                                  ...p.kit,
                                  items: p.kit.items.filter((x) => x.id !== it.id),
                                },
                              }))
                            }
                            className="text-slate-400 hover:text-rose-600"
                            aria-label="Remover item"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
                {isItemizedKit && (
                  <tfoot className="border-t border-slate-200 bg-walco-surface">
                    <tr>
                      <td
                        colSpan={4}
                        className="px-3 py-2 text-right text-[11px] font-bold text-walco-navy-900 uppercase"
                      >
                        Subtotal dos itens (1.1.1)
                      </td>
                      <td className="px-2 py-2 text-right text-xs font-extrabold text-walco-navy-950">
                        {formatCurrencyBrl(totals.kitTotal)}
                      </td>
                      <td />
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          )}
        </div>
      </section>

      {/* B. DIMENSIONAMENTO ELÉTRICO NBR 5410 */}
      {!isSolarCategory && !showSolarToolsForNonSolar ? (
        <button
          type="button"
          onClick={() => setShowSolarToolsForNonSolar(true)}
          className="flex w-full items-center justify-between rounded-2xl border border-dashed border-slate-300 bg-white px-5 py-3.5 text-left text-xs font-bold text-walco-navy-900 hover:border-walco-green-500 hover:bg-walco-surface"
        >
          <span className="flex items-center gap-2">
            <Zap className="h-4 w-4 text-walco-green-600" />
            <span>Dimensionamento Elétrico CA/CC (NBR 5410) e Campos Solares (opcional)</span>
          </span>
          <span className="text-[11px] font-semibold text-walco-green-700">Mostrar</span>
        </button>
      ) : (
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        {!isSolarCategory && (
          <div className="mb-3 flex justify-end">
            <button
              type="button"
              onClick={() => setShowSolarToolsForNonSolar(false)}
              className="text-[11px] font-semibold text-slate-500 underline hover:text-walco-navy-900"
            >
              Recolher dimensionamento solar / NBR 5410
            </button>
          </div>
        )}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="flex items-center gap-2 text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              <Zap className="h-4 w-4 text-walco-green-600" />
              <span>Dimensionamento Elétrico CA/CC (NBR 5410)</span>
            </h3>
            <p className="text-xs text-walco-graphite-600">
              Calcula automaticamente bitola de cabos, disjuntor, DPS, QDC e eletroduto com base na
              corrente do(s) inversor(es) e metragem.
            </p>
          </div>
          {canEdit && (
            <button
              type="button"
              onClick={handleCalculateSizing}
              className="inline-flex items-center gap-1.5 rounded-xl bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 shadow-sm hover:bg-walco-green-400"
            >
              <Calculator className="h-4 w-4" />
              <span>Calcular dimensionamento e insumos</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Tipo de Rede / Tensão
            </label>
            <select
              value={sheet.electrical.grid}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: { ...p.electrical, grid: e.target.value as GridType },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
            >
              {(Object.entries(GRID_INFO) as Array<[GridType, { label: string }]>).map(
                ([k, meta]) => (
                  <option key={k} value={k}>
                    {meta.label}
                  </option>
                )
              )}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Material do Eletroduto
            </label>
            <select
              value={sheet.electrical.conduitMaterial}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: {
                    ...p.electrical,
                    conduitMaterial: e.target.value as ConduitMaterial,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
            >
              {(
                Object.entries(CONDUIT_MATERIAL_LABELS) as Array<[ConduitMaterial, string]>
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Inversor → QDC (m)
            </label>
            <CostDecimalInput
              value={sheet.electrical.inverterToQdcM}
              disabled={!canEdit}
              placeholder="5"
              onChange={(num) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: { ...p.electrical, inverterToQdcM: num },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>

          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              QDC → Ponto de Conexão (m)
            </label>
            <CostDecimalInput
              value={sheet.electrical.qdcToConnectionM}
              disabled={!canEdit}
              placeholder="20"
              onChange={(num) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: { ...p.electrical, qdcToConnectionM: num },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs"
            />
          </div>
        </div>

        <p className="mt-1.5 text-[11px] text-walco-graphite-600">
          Estimativa padrão 15–20 m; ajuste se houver indícios de maior distância.
        </p>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Isolação do Cabo CA
            </label>
            <select
              value={sheet.electrical.cableInsulation ?? 'hepr_90'}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: {
                    ...p.electrical,
                    cableInsulation: e.target.value as CableInsulationType,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              {(
                Object.entries(CABLE_INSULATION_LABELS) as Array<[CableInsulationType, string]>
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Método NBR 5410
            </label>
            <select
              value={sheet.electrical.installMethod ?? 'B1'}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: {
                    ...p.electrical,
                    installMethod: e.target.value as CableInstallMethod,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              {(
                Object.entries(INSTALL_METHOD_LABELS) as Array<[CableInstallMethod, string]>
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Neutro Trifásico
            </label>
            <select
              value={sheet.electrical.neutralMode ?? 'auto_nbr'}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: {
                    ...p.electrical,
                    neutralMode: e.target.value as NeutralSizingMode,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              {(
                Object.entries(NEUTRAL_MODE_LABELS) as Array<[NeutralSizingMode, string]>
              ).map(([k, label]) => (
                <option key={k} value={k}>
                  {label}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Limite Cabo Único (Paralelo)
            </label>
            <select
              value={String(sheet.electrical.maxSingleCableMm2 ?? 95)}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: {
                    ...p.electrical,
                    maxSingleCableMm2: Number(e.target.value) || 95,
                  },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
            >
              <option value="70">70 mm² (paralelo acima)</option>
              <option value="95">95 mm² (paralelo acima — padrão)</option>
              <option value="120">120 mm² (paralelo acima)</option>
              <option value="240">240 mm² (sem paralelo)</option>
            </select>
          </div>
        </div>

        <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase">
              Queda Máx. (%)
            </label>
            <CostDecimalInput
              value={sheet.electrical.voltageDropMaxPct}
              disabled={!canEdit}
              placeholder="2"
              onChange={(num) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: { ...p.electrical, voltageDropMaxPct: num },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase">
              Sobra Cabos (%)
            </label>
            <CostDecimalInput
              value={sheet.electrical.cableWastePct}
              disabled={!canEdit}
              placeholder="10"
              onChange={(num) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: { ...p.electrical, cableWastePct: num },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase">
              Acessórios Eletrod. (%)
            </label>
            <CostDecimalInput
              value={sheet.electrical.conduitAccessoriesPct}
              disabled={!canEdit}
              placeholder="30"
              onChange={(num) =>
                updateSheet((p) => ({
                  ...p,
                  electrical: { ...p.electrical, conduitAccessoriesPct: num },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-slate-600 uppercase">
              Disjuntor Geral
            </label>
            <select
              value={
                sheet.electrical.includeGeneralBreaker === null
                  ? 'auto'
                  : sheet.electrical.includeGeneralBreaker
                    ? 'yes'
                    : 'no'
              }
              disabled={!canEdit}
              onChange={(e) => {
                const v = e.target.value;
                updateSheet((p) => ({
                  ...p,
                  electrical: {
                    ...p.electrical,
                    includeGeneralBreaker: v === 'auto' ? null : v === 'yes',
                  },
                }));
              }}
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
            >
              <option value="auto">Auto (&gt;1 inversor)</option>
              <option value="yes">Sempre incluir</option>
              <option value="no">Não incluir</option>
            </select>
          </div>
          <div className="flex items-end pb-1">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-walco-navy-900">
              <input
                type="checkbox"
                checked={sheet.electrical.includeDcStringBox}
                disabled={!canEdit}
                onChange={(e) =>
                  updateSheet((p) => ({
                    ...p,
                    electrical: { ...p.electrical, includeDcStringBox: e.target.checked },
                  }))
                }
                className="h-4 w-4 accent-walco-green-600"
              />
              <span>Incluir String Box CC</span>
            </label>
          </div>
        </div>

        {/* Lista de Inversores */}
        <div className="mt-4 space-y-2.5 border-t border-slate-100 pt-4">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-walco-navy-900 uppercase">
              Inversores do Projeto
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  updateSheet((p) => ({
                    ...p,
                    electrical: {
                      ...p.electrical,
                      inverters: [
                        ...p.electrical.inverters,
                        {
                          id: makeId('inv'),
                          label: '',
                          quantity: 1,
                          acPowerKw: 0,
                          maxAcCurrentA: null,
                          recommendedCableMm2: null,
                          recommendedBreakerA: null,
                          mpptCount: 2,
                        },
                      ],
                    },
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1 text-[11px] font-semibold text-walco-navy-900 hover:bg-walco-surface"
              >
                <Plus className="h-3 w-3 text-walco-green-600" />
                <span>Adicionar Inversor</span>
              </button>
            )}
          </div>

          {sheet.electrical.inverters.map((inv) => (
            <div
              key={inv.id}
              className="rounded-xl border border-slate-200 bg-walco-surface p-3 space-y-2"
            >
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-12">
                <div className="sm:col-span-4">
                  <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                    Modelo / Identificação
                  </label>
                  <input
                    type="text"
                    value={inv.label}
                    disabled={!canEdit}
                    placeholder="Ex.: Inversor 30 kW Trifásico"
                    onChange={(e) =>
                      updateSheet((p) => ({
                        ...p,
                        electrical: {
                          ...p.electrical,
                          inverters: p.electrical.inverters.map((x) =>
                            x.id === inv.id ? { ...x, label: e.target.value } : x
                          ),
                        },
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                    Qtd.
                  </label>
                  <CostDecimalInput
                    value={inv.quantity}
                    disabled={!canEdit}
                    placeholder="1"
                    onChange={(num) =>
                      updateSheet((p) => ({
                        ...p,
                        electrical: {
                          ...p.electrical,
                          inverters: p.electrical.inverters.map((x) =>
                            x.id === inv.id ? { ...x, quantity: Math.max(1, Math.round(num)) } : x
                          ),
                        },
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                    Pot. CA (kW)
                  </label>
                  <CostDecimalInput
                    value={inv.acPowerKw}
                    disabled={!canEdit}
                    placeholder="30"
                    onChange={(num) =>
                      updateSheet((p) => ({
                        ...p,
                        electrical: {
                          ...p.electrical,
                          inverters: p.electrical.inverters.map((x) =>
                            x.id === inv.id ? { ...x, acPowerKw: num } : x
                          ),
                        },
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-bold text-walco-navy-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                    Imax CA (A)
                  </label>
                  <CostDecimalInput
                    value={inv.maxAcCurrentA ?? 0}
                    disabled={!canEdit}
                    placeholder="Auto"
                    onChange={(num) =>
                      updateSheet((p) => ({
                        ...p,
                        electrical: {
                          ...p.electrical,
                          inverters: p.electrical.inverters.map((x) =>
                            x.id === inv.id ? { ...x, maxAcCurrentA: num > 0 ? num : null } : x
                          ),
                        },
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-[10px] font-semibold text-slate-600 uppercase">
                    MPPTs
                  </label>
                  <CostDecimalInput
                    value={inv.mpptCount}
                    disabled={!canEdit}
                    placeholder="2"
                    onChange={(num) =>
                      updateSheet((p) => ({
                        ...p,
                        electrical: {
                          ...p.electrical,
                          inverters: p.electrical.inverters.map((x) =>
                            x.id === inv.id ? { ...x, mpptCount: Math.max(1, Math.round(num)) } : x
                          ),
                        },
                      }))
                    }
                    className="mt-0.5 w-full rounded border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-[10px] text-slate-500">
                  {inv.recommendedCableMm2 || inv.recommendedBreakerA ? (
                    <span className="font-semibold text-walco-navy-800">
                      Datasheet — Cabo mín.: {inv.recommendedCableMm2 ?? '—'} mm² • Disjuntor:{' '}
                      {inv.recommendedBreakerA ?? '—'} A
                    </span>
                  ) : (
                    <span>Opcional: envie o datasheet para extrair Imax CA e recomendações automaticamente.</span>
                  )}
                  {canEdit && datasheetModelsByInvId[inv.id]?.models.length > 1 && (
                    <select
                      defaultValue=""
                      onChange={(e) => {
                        const idx = Number(e.target.value);
                        const entry = datasheetModelsByInvId[inv.id];
                        if (!entry || Number.isNaN(idx) || !entry.models[idx]) return;
                        applyDatasheetModel(inv.id, entry.manufacturer, entry.models[idx]);
                        e.target.value = '';
                      }}
                      className="rounded border border-walco-navy-600/30 bg-white px-2 py-0.5 text-[10px] font-bold text-walco-navy-900"
                    >
                      <option value="">Trocar modelo do datasheet...</option>
                      {datasheetModelsByInvId[inv.id].models.map((m, idx) => (
                        <option key={`${m.model}-${idx}`} value={idx}>
                          {m.model} — {m.nominalAcPowerKw} kW / {m.maxAcOutputCurrentA} A
                        </option>
                      ))}
                    </select>
                  )}
                </div>
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <button
                      type="button"
                      disabled={parsingDatasheetId === inv.id}
                      onClick={() => triggerDatasheetUpload(inv.id)}
                      className="inline-flex items-center gap-1 rounded-lg border border-walco-navy-900/25 bg-white px-2.5 py-1 text-[11px] font-bold text-walco-navy-900 hover:bg-walco-navy-900 hover:text-white disabled:opacity-60"
                    >
                      {parsingDatasheetId === inv.id ? (
                        <Loader2 className="h-3 w-3 animate-spin" />
                      ) : (
                        <FileUp className="h-3 w-3" />
                      )}
                      <span>
                        {parsingDatasheetId === inv.id ? 'Lendo...' : 'Ler datasheet (IA)'}
                      </span>
                    </button>
                  )}
                  {canEdit && sheet.electrical.inverters.length > 1 && (
                    <button
                      type="button"
                      onClick={() =>
                        updateSheet((p) => ({
                          ...p,
                          electrical: {
                            ...p.electrical,
                            inverters: p.electrical.inverters.filter((x) => x.id !== inv.id),
                          },
                        }))
                      }
                      className="rounded-lg border border-rose-200 bg-white p-1 text-rose-600"
                      aria-label="Remover inversor"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                    </button>
                  )}
                </div>
              </div>
            </div>
          ))}
        </div>

        {/* Resumo técnico por circuito */}
        {summaries.length > 0 && (
          <div className="mt-4 grid grid-cols-1 gap-2.5 md:grid-cols-2">
            {summaries.map((sum, i) => (
              <div
                key={`${sum.label}-${i}`}
                className="rounded-xl border border-walco-green-500/30 bg-walco-green-500/5 p-3 text-xs"
              >
                <div className="font-bold text-walco-navy-900">
                  {sum.quantity > 1 ? `${sum.quantity}x ` : ''}
                  {sum.label} ({sum.lengthM} m)
                </div>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-walco-graphite-700">
                  <span>In: {sum.currentA.toFixed(1).replace('.', ',')} A</span>
                  <span>Ib: {sum.ib.toFixed(2).replace('.', ',')} A</span>
                  <span>
                    Disj.: <strong>{sum.breakerPoles}P {sum.breakerA} A</strong>
                  </span>
                  <span>
                    Cabo:{' '}
                    <strong>
                      {sum.parallelPerPhase && sum.parallelPerPhase > 1
                        ? `${sum.parallelPerPhase}× ${String(sum.phaseMm2).replace('.', ',')} mm²/fase`
                        : `${String(sum.phaseMm2).replace('.', ',')} mm²`}
                    </strong>{' '}
                    (
                    {sum.neutralMm2 && sum.neutralMm2 > 0
                      ? `N ${String(sum.neutralMm2).replace('.', ',')} mm² • `
                      : ''}
                    PE {String(sum.peMm2).replace('.', ',')} mm²)
                  </span>
                  <span>ΔV: {sum.voltageDropPct.toFixed(2).replace('.', ',')}%</span>
                  <span>
                    {sum.conduitSize === 'Eletrocalha' ? (
                      <>
                        Infra: <strong>Eletrocalha / Leito</strong>
                      </>
                    ) : (
                      <>
                        Eletrod.: <strong>{sum.conduitRuns}× {sum.conduitSize}</strong>
                      </>
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* Alertas de dimensionamento */}
        {sheet.sizingWarnings.length > 0 && (
          <div className="mt-3 rounded-xl border border-amber-300 bg-amber-50 p-3 text-xs text-amber-950">
            <div className="flex items-center gap-1.5 font-bold">
              <AlertTriangle className="h-4 w-4 text-amber-600" />
              <span>Alertas técnicos do dimensionamento</span>
            </div>
            <ul className="mt-1 list-disc space-y-0.5 pl-5 text-[11px]">
              {sheet.sizingWarnings.map((w, idx) => (
                <li key={idx}>{w}</li>
              ))}
            </ul>
          </div>
        )}
      </section>
      )}

      {/* C. INSUMOS (1.1.2) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              1.1.2 — Insumos CA/CC e Infraestrutura
            </h3>
            <p className="text-xs text-walco-graphite-600">
              Subtotal: <strong className="text-walco-navy-900">{formatCurrencyBrl(totals.insumosTotal)}</strong>
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-2">
              {quickCatalogOptions.length > 0 && (
                <div className="flex items-center gap-1">
                  <select
                    value={quickCatalogKey}
                    onChange={(e) => setQuickCatalogKey(e.target.value)}
                    className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                  >
                    <option value="">Adicionar do catálogo...</option>
                    {quickCatalogOptions.map((c) => (
                      <option key={c.item_key} value={c.item_key}>
                        {c.name} ({formatCurrencyBrl(c.price_brl)})
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    disabled={!quickCatalogKey}
                    onClick={handleAddCatalogInsumo}
                    className="rounded-lg bg-walco-navy-900 px-2.5 py-1.5 text-xs font-bold text-white disabled:opacity-40"
                  >
                    +
                  </button>
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  updateSheet((p) => ({
                    ...p,
                    insumos: [
                      ...p.insumos,
                      {
                        id: makeId('ins'),
                        description: '',
                        unit: 'un',
                        quantity: 1,
                        unitPriceBrl: 0,
                        source: 'manual',
                      },
                    ],
                  }))
                }
                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-semibold text-walco-navy-900 hover:bg-walco-surface"
              >
                <Plus className="h-3.5 w-3.5 text-walco-green-600" />
                <span>Adicionar insumo manual</span>
              </button>
            </div>
          )}
        </div>

        {missingPriceCount > 0 && (
          <div className="mt-3 flex items-center gap-2 rounded-xl border border-rose-300 bg-rose-50 px-3.5 py-2.5 text-xs font-semibold text-rose-900">
            <AlertTriangle className="h-4 w-4 shrink-0 text-rose-600" />
            <span>
              Há itens sem preço — o orçamento ficaria abaixo do custo real. Cadastre em{' '}
              <a href="#/modulo/catalogo" className="underline">
                Catálogo &amp; Preços
              </a>
              .
            </span>
          </div>
        )}

        <div className="mt-3 overflow-x-auto rounded-xl border border-slate-200">
          <table className="w-full min-w-[700px] text-left text-xs">
            <thead className="bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
              <tr>
                <th className="px-3 py-2">Descrição</th>
                <th className="w-20 px-2 py-2">Un.</th>
                <th className="w-20 px-2 py-2">Qtd.</th>
                <th className="w-28 px-2 py-2">Unit. (R$)</th>
                <th className="w-28 px-2 py-2 text-right">Total</th>
                <th className="w-10 px-2 py-2" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {sheet.insumos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-6 text-center text-slate-400">
                    Clique em &quot;Calcular dimensionamento e insumos&quot; acima ou adicione
                    insumos manualmente.
                  </td>
                </tr>
              ) : (
                sheet.insumos.map((it) => {
                  const isMissing = it.priceMissing || it.unitPriceBrl <= 0;
                  return (
                    <tr key={it.id} className={isMissing ? 'bg-rose-50/40' : ''}>
                      <td className="px-2 py-1.5">
                        <div className="flex items-center gap-1.5">
                          <input
                            type="text"
                            value={it.description}
                            disabled={!canEdit}
                            onChange={(e) =>
                              updateSheet((p) => ({
                                ...p,
                                insumos: p.insumos.map((x) =>
                                  x.id === it.id ? { ...x, description: e.target.value } : x
                                ),
                              }))
                            }
                            className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                          />
                          {it.source === 'auto' && (
                            <span className="shrink-0 rounded bg-sky-100 px-1.5 py-0.5 text-[9px] font-bold text-sky-800 uppercase">
                              auto
                            </span>
                          )}
                          {isMissing && (
                            <span className="shrink-0 rounded bg-rose-100 px-1.5 py-0.5 text-[9px] font-bold text-rose-800 uppercase">
                              Sem preço
                            </span>
                          )}
                        </div>
                        {it.note && <div className="mt-0.5 text-[10px] text-slate-500">{it.note}</div>}
                      </td>
                      <td className="px-2 py-1.5">
                        <input
                          type="text"
                          value={it.unit}
                          disabled={!canEdit}
                          onChange={(e) =>
                            updateSheet((p) => ({
                              ...p,
                              insumos: p.insumos.map((x) =>
                                x.id === it.id ? { ...x, unit: e.target.value } : x
                              ),
                            }))
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <CostDecimalInput
                          value={it.quantity}
                          disabled={!canEdit}
                          onChange={(num) =>
                            updateSheet((p) => ({
                              ...p,
                              insumos: p.insumos.map((x) =>
                                x.id === it.id ? { ...x, quantity: num } : x
                              ),
                            }))
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5">
                        <CostDecimalInput
                          value={it.unitPriceBrl}
                          disabled={!canEdit}
                          onChange={(num) =>
                            updateSheet((p) => ({
                              ...p,
                              insumos: p.insumos.map((x) =>
                                x.id === it.id
                                  ? { ...x, unitPriceBrl: num, priceMissing: num <= 0 }
                                  : x
                              ),
                            }))
                          }
                          className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                        />
                      </td>
                      <td className="px-2 py-1.5 text-right font-bold text-walco-navy-900">
                        {formatCurrencyBrl(lineTotal(it))}
                      </td>
                      <td className="px-2 py-1.5 text-right">
                        {canEdit && (
                          <button
                            type="button"
                            onClick={() =>
                              updateSheet((p) => ({
                                ...p,
                                insumos: p.insumos.filter((x) => x.id !== it.id),
                              }))
                            }
                            className="text-slate-400 hover:text-rose-600"
                            aria-label="Remover insumo"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* D. MÃO DE OBRA (1.3.1 / 1.3.2) */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
              1.3 — Mão de Obra Direta e Rateios Indiretos
            </h3>
            <p className="text-xs text-walco-graphite-600">
              Subtotal Mão de Obra:{' '}
              <strong className="text-walco-navy-900">{formatCurrencyBrl(totals.laborSubtotal)}</strong>
            </p>
          </div>
          {canEdit && (
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="text-[10px] font-bold text-slate-500 uppercase">R$/mód:</span>
              {LABOR_PER_MODULE_CHIPS.map((price) => (
                <button
                  key={price}
                  type="button"
                  onClick={() =>
                    updateSheet((p) => ({
                      ...p,
                      labor: {
                        ...p.labor,
                        direct: p.labor.direct.map((l) =>
                          l.catalogKey === 'mo:instalacao_modulo'
                            ? { ...l, unitPriceBrl: price }
                            : l
                        ),
                      },
                    }))
                  }
                  className="rounded-full border border-slate-300 bg-walco-surface px-2.5 py-0.5 text-[11px] font-bold text-walco-navy-900 hover:border-walco-green-500 hover:bg-walco-green-500/10"
                >
                  R$ {price}
                </button>
              ))}
            </div>
          )}
        </div>

        {/* 1.3.1 Direta */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold text-walco-navy-800 uppercase">
              1.3.1 Custos Diretos ({formatCurrencyBrl(totals.laborDirect)})
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  updateSheet((p) => ({
                    ...p,
                    labor: {
                      ...p.labor,
                      direct: [
                        ...p.labor.direct,
                        { id: makeId('mo'), description: '', unit: 'un', quantity: 1, unitPriceBrl: 0, source: 'manual' },
                      ],
                    },
                  }))
                }
                className="text-[11px] font-bold text-walco-navy-900 underline"
              >
                + Adicionar
              </button>
            )}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
                <tr>
                  <th className="px-3 py-1.5">Descrição</th>
                  <th className="w-20 px-2 py-1.5">Un.</th>
                  <th className="w-20 px-2 py-1.5">Qtd.</th>
                  <th className="w-28 px-2 py-1.5">Unit. (R$)</th>
                  <th className="w-28 px-2 py-1.5 text-right">Total</th>
                  <th className="w-10 px-2 py-1.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sheet.labor.direct.map((it) => (
                  <tr key={it.id}>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={it.description}
                        disabled={!canEdit}
                        onChange={(e) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              direct: p.labor.direct.map((x) =>
                                x.id === it.id ? { ...x, description: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={it.unit}
                        disabled={!canEdit}
                        onChange={(e) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              direct: p.labor.direct.map((x) =>
                                x.id === it.id ? { ...x, unit: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <CostDecimalInput
                        value={it.quantity}
                        disabled={!canEdit}
                        onChange={(num) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              direct: p.labor.direct.map((x) =>
                                x.id === it.id ? { ...x, quantity: num, source: 'manual' } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <CostDecimalInput
                        value={it.unitPriceBrl}
                        disabled={!canEdit}
                        onChange={(num) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              direct: p.labor.direct.map((x) =>
                                x.id === it.id ? { ...x, unitPriceBrl: num } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-walco-navy-900">
                      {formatCurrencyBrl(lineTotal(it))}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSheet((p) => ({
                              ...p,
                              labor: {
                                ...p.labor,
                                direct: p.labor.direct.filter((x) => x.id !== it.id),
                              },
                            }))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* 1.3.2 Indireta */}
        <div>
          <div className="mb-1.5 flex items-center justify-between">
            <span className="text-[11px] font-bold text-walco-navy-800 uppercase">
              1.3.2 Custos Indiretos / Rateios ({formatCurrencyBrl(totals.laborIndirect)})
            </span>
            {canEdit && (
              <button
                type="button"
                onClick={() =>
                  updateSheet((p) => ({
                    ...p,
                    labor: {
                      ...p.labor,
                      indirect: [
                        ...p.labor.indirect,
                        { id: makeId('rat'), description: '', unit: 'un', quantity: 1, unitPriceBrl: 0, source: 'manual' },
                      ],
                    },
                  }))
                }
                className="text-[11px] font-bold text-walco-navy-900 underline"
              >
                + Adicionar
              </button>
            )}
          </div>
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[600px] text-left text-xs">
              <thead className="bg-walco-surface text-[10px] font-bold text-walco-navy-900 uppercase">
                <tr>
                  <th className="px-3 py-1.5">Descrição</th>
                  <th className="w-20 px-2 py-1.5">Un.</th>
                  <th className="w-20 px-2 py-1.5">Qtd.</th>
                  <th className="w-28 px-2 py-1.5">Unit. (R$)</th>
                  <th className="w-28 px-2 py-1.5 text-right">Total</th>
                  <th className="w-10 px-2 py-1.5" />
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {sheet.labor.indirect.map((it) => (
                  <tr key={it.id}>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={it.description}
                        disabled={!canEdit}
                        onChange={(e) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              indirect: p.labor.indirect.map((x) =>
                                x.id === it.id ? { ...x, description: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <input
                        type="text"
                        value={it.unit}
                        disabled={!canEdit}
                        onChange={(e) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              indirect: p.labor.indirect.map((x) =>
                                x.id === it.id ? { ...x, unit: e.target.value } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <CostDecimalInput
                        value={it.quantity}
                        disabled={!canEdit}
                        onChange={(num) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              indirect: p.labor.indirect.map((x) =>
                                x.id === it.id ? { ...x, quantity: num } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5">
                      <CostDecimalInput
                        value={it.unitPriceBrl}
                        disabled={!canEdit}
                        onChange={(num) =>
                          updateSheet((p) => ({
                            ...p,
                            labor: {
                              ...p.labor,
                              indirect: p.labor.indirect.map((x) =>
                                x.id === it.id ? { ...x, unitPriceBrl: num } : x
                              ),
                            },
                          }))
                        }
                        className="w-full rounded border border-slate-200 px-2 py-1 text-xs"
                      />
                    </td>
                    <td className="px-2 py-1.5 text-right font-bold text-walco-navy-900">
                      {formatCurrencyBrl(lineTotal(it))}
                    </td>
                    <td className="px-2 py-1.5 text-right">
                      {canEdit && (
                        <button
                          type="button"
                          onClick={() =>
                            updateSheet((p) => ({
                              ...p,
                              labor: {
                                ...p.labor,
                                indirect: p.labor.indirect.filter((x) => x.id !== it.id),
                              },
                            }))
                          }
                          className="text-slate-400 hover:text-rose-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* E. FECHAMENTO FINANCEIRO */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
          Fechamento Financeiro (Contingência, BDI e Impostos)
        </h3>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
          <div className="sm:col-span-2 lg:col-span-1">
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Regime de Incidência
            </label>
            <select
              value={sheet.financial.regime}
              disabled={!canEdit}
              onChange={(e) =>
                updateSheet((p) => ({
                  ...p,
                  financial: { ...p.financial, regime: e.target.value as CostFinancialRegime },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs font-semibold"
            >
              <option value="mo_only">
                Faturamento direto do material — BDI/Impostos só sobre mão de obra (padrão)
              </option>
              <option value="insumos_mo">Insumos + mão de obra com BDI/Impostos</option>
              <option value="turnkey">Turnkey integral (100% com BDI/Impostos)</option>
            </select>
          </div>
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Contingência Técnica (%)
            </label>
            <CostDecimalInput
              value={sheet.financial.contingencyPct}
              disabled={!canEdit}
              onChange={(num) =>
                updateSheet((p) => ({
                  ...p,
                  financial: { ...p.financial, contingencyPct: num },
                }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              BDI (%)
            </label>
            <CostDecimalInput
              value={sheet.financial.bdiPct}
              disabled={!canEdit}
              onChange={(num) =>
                updateSheet((p) => ({ ...p, financial: { ...p.financial, bdiPct: num } }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
            />
          </div>
          <div>
            <label className="block text-[10px] font-bold text-walco-navy-900 uppercase">
              Impostos (%)
            </label>
            <CostDecimalInput
              value={sheet.financial.taxPct}
              disabled={!canEdit}
              onChange={(num) =>
                updateSheet((p) => ({ ...p, financial: { ...p.financial, taxPct: num } }))
              }
              className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2 text-xs font-bold"
            />
          </div>
        </div>

        {!isSolarCategory && (
          <div className="mt-3 flex flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-walco-surface px-3.5 py-2.5">
            <label className="inline-flex cursor-pointer items-center gap-2 text-xs font-semibold text-walco-navy-900">
              <input
                type="checkbox"
                checked={Boolean(sheet.kit.includeKwpDivision)}
                disabled={!canEdit}
                onChange={(e) =>
                  updateSheet((p) => ({
                    ...p,
                    kit: {
                      ...p.kit,
                      includeKwpDivision: e.target.checked,
                    },
                  }))
                }
                className="h-4 w-4 accent-walco-green-600"
              />
              <span>Informar divisão por kWp (opcional)</span>
            </label>
            {sheet.kit.includeKwpDivision && (
              <div className="flex items-center gap-2">
                <span className="text-[11px] font-semibold text-slate-600">
                  Potência de referência (kWp):
                </span>
                <CostDecimalInput
                  value={sheet.kit.customKwp ?? 0}
                  disabled={!canEdit}
                  placeholder="Ex.: 30,00"
                  onChange={(num) =>
                    updateSheet((p) => ({
                      ...p,
                      kit: {
                        ...p.kit,
                        customKwp: num > 0 ? num : null,
                      },
                    }))
                  }
                  className="w-28 rounded-lg border border-slate-300 bg-white px-2.5 py-1 text-xs font-bold text-walco-navy-900"
                />
              </div>
            )}
          </div>
        )}

        <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-4">
          <div className="rounded-xl border border-sky-200 bg-sky-50 p-3">
            <div className="text-[10px] font-bold text-sky-900 uppercase">
              Material Fat. Direto
            </div>
            <div className="mt-1 text-sm font-extrabold text-sky-950">
              {formatCurrencyBrl(totals.materialDirect)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-3">
            <div className="text-[10px] font-bold text-emerald-900 uppercase">Subtotal MO</div>
            <div className="mt-1 text-sm font-extrabold text-emerald-950">
              {formatCurrencyBrl(totals.laborSubtotal)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3">
            <div className="text-[10px] font-bold text-slate-600 uppercase">Contingência</div>
            <div className="mt-1 text-sm font-extrabold text-walco-navy-900">
              {formatCurrencyBrl(totals.contingency)}
            </div>
          </div>
          <div className="rounded-xl border border-rose-200 bg-rose-50 p-3">
            <div className="text-[10px] font-bold text-rose-900 uppercase">Impostos</div>
            <div className="mt-1 text-sm font-extrabold text-rose-950">
              {formatCurrencyBrl(totals.taxBrl)}
            </div>
          </div>
          <div className="rounded-xl border border-walco-green-500/30 bg-walco-green-500/10 p-3">
            <div className="text-[10px] font-bold text-walco-green-900 uppercase">BDI</div>
            <div className="mt-1 text-sm font-extrabold text-walco-green-900">
              {formatCurrencyBrl(totals.bdiBrl)}
            </div>
          </div>
          <div className="rounded-xl border border-slate-200 bg-walco-surface p-3">
            <div className="text-[10px] font-bold text-walco-navy-900 uppercase">
              Preço Venda MO / Serv.
            </div>
            <div className="mt-1 text-sm font-extrabold text-walco-navy-900">
              {formatCurrencyBrl(totals.salePrice)}
            </div>
          </div>
          <div className="rounded-xl bg-walco-navy-900 p-3 text-white">
            <div className="text-[10px] font-bold text-walco-green-400 uppercase">Total Geral</div>
            <div className="mt-1 text-base font-extrabold">
              {formatCurrencyBrl(totals.grandTotal)}
            </div>
          </div>
          <div className="rounded-xl border border-walco-navy-900/20 bg-white p-3">
            <div className="text-[10px] font-bold text-walco-navy-900 uppercase">Valor / kWp</div>
            <div className="mt-1 text-base font-extrabold text-walco-navy-900">
              {kwp > 0 ? formatCurrencyBrl(totals.perKwp) : isSolarCategory ? '—' : 'Opcional'}
            </div>
          </div>
        </div>

        {hasProposalDivergence && (
          <div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-amber-300 bg-amber-50 px-4 py-2.5 text-xs text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>
                O total calculado na Etapa 0 (<strong>{formatCurrencyBrl(totals.grandTotal)}</strong>)
                ainda não foi aplicado na proposta (atual:{' '}
                <strong>{formatCurrencyBrl(currentProposalTotal)}</strong>).
              </span>
            </div>
            {canEdit && (
              <button
                type="button"
                onClick={() => setApplyModalOpen(true)}
                className="rounded-lg bg-amber-500 px-3 py-1.5 text-[11px] font-bold text-walco-navy-950 hover:bg-amber-400"
              >
                Sincronizar agora
              </button>
            )}
          </div>
        )}
      </section>

      {/* F. APLICAR NA PROPOSTA DO CLIENTE + G. EXPORTAR */}
      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
            Sincronizar com a Proposta do Cliente
          </h3>
          <p className="mt-1 text-xs text-walco-graphite-600">
            Preenche Escopo (Etapa 2) e Investimento (Etapa 3) sem expor BDI, impostos ou rateios.
          </p>
          <select
            value={sheet.clientPresentation}
            disabled={!canEdit}
            onChange={(e) =>
              updateSheet((p) => ({
                ...p,
                clientPresentation: e.target.value as ClientPresentationMode,
              }))
            }
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold"
          >
            <option value="tres_blocos">
              Formato Padrão — 3 Blocos (Kit / Infraestrutura / Engenharia e Serviços)
            </option>
            <option value="faturamento_direto">
              Formato B — Faturamento Direto + Serviços (2 linhas)
            </option>
            <option value="turnkey">Formato C — Turnkey / Chave na Mão (1 linha)</option>
          </select>
          {canEdit && (
            <button
              type="button"
              onClick={() => setApplyModalOpen(true)}
              className="mt-3 inline-flex w-full items-center justify-center gap-2 rounded-xl bg-walco-green-500 px-4 py-2.5 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
            >
              <CheckCircle2 className="h-4 w-4" />
              <span>Aplicar na proposta do cliente</span>
            </button>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
          <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
            Exportar Memória de Cálculo Interna
          </h3>
          <p className="mt-1 text-xs text-walco-graphite-600">
            Planilha confidencial para conferência de engenharia ou diretoria.
          </p>
          <fieldset className="mt-3 space-y-1.5 rounded-xl border border-slate-200 bg-walco-surface p-3">
            <legend className="px-1 text-[10px] font-bold text-walco-navy-900 uppercase">
              Exibição dos equipamentos (1.1.1)
            </legend>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-walco-navy-900">
              <input
                type="radio"
                name="kitExportMode"
                checked={exportKitMode === 'total_only'}
                onChange={() => setExportKitMode('total_only')}
                className="h-3.5 w-3.5 accent-walco-navy-900"
              />
              <span>Somente valor total dos equipamentos / kit</span>
            </label>
            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-walco-navy-900">
              <input
                type="radio"
                name="kitExportMode"
                checked={exportKitMode === 'itemized'}
                onChange={() => setExportKitMode('itemized')}
                className="h-3.5 w-3.5 accent-walco-navy-900"
              />
              <span>Detalhar valores item por item</span>
            </label>
          </fieldset>
          <div className="mt-3 flex flex-col gap-2 sm:flex-row">
            <button
              type="button"
              onClick={() => {
                if (totals.grandTotal <= 0) {
                  onToast({
                    type: 'err',
                    text: 'Preencha os custos na Etapa 0 antes de exportar a memória de cálculo.',
                  });
                  return;
                }
                const name = exportCostSheetCsv(sheet, totals, {
                  proposalNumber: draft.proposalNumber,
                  clientName: draft.client.name,
                  brandName,
                  dateIso: draft.issueDate,
                  kitExportMode: exportKitMode,
                });
                onToast({ type: 'ok', text: `CSV exportado: ${name}` });
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-xs font-bold text-walco-navy-900 hover:bg-walco-surface"
            >
              <FileSpreadsheet className="h-4 w-4 text-walco-green-600" />
              <span>Exportar memória (CSV)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                if (totals.grandTotal <= 0) {
                  onToast({
                    type: 'err',
                    text: 'Preencha os custos na Etapa 0 antes de exportar a memória de cálculo.',
                  });
                  return;
                }
                const name = exportCostSheetPdf(sheet, totals, {
                  proposalNumber: draft.proposalNumber,
                  clientName: draft.client.name,
                  brandName,
                  dateIso: draft.issueDate,
                  kitExportMode: exportKitMode,
                });
                onToast({ type: 'ok', text: `PDF interno exportado: ${name}` });
              }}
              className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-walco-navy-900 px-3.5 py-2.5 text-xs font-bold text-white hover:bg-walco-navy-800"
            >
              <Download className="h-4 w-4 text-walco-green-400" />
              <span>Exportar memória (PDF interno)</span>
            </button>
          </div>
        </div>
      </section>

      {/* H. DOCUMENTOS & ORÇAMENTOS */}
      <section className="rounded-2xl border border-slate-200/90 bg-white p-5 shadow-sm">
        <div className="mb-3 flex items-center gap-2">
          <FileText className="h-4 w-4 text-walco-navy-700" />
          <h3 className="text-sm font-bold tracking-wide text-walco-navy-900 uppercase">
            Documentos &amp; Orçamentos Anexos (Privado)
          </h3>
        </div>
        <ProposalDocumentsPanel
          proposalId={draft.id}
          userId={profileId}
          canEdit={canEdit}
          onToast={onToast}
          refreshSignal={docsRefreshSignal}
        />
      </section>

      <ConfirmDialogModal
        open={applyModalOpen}
        title="Aplicar composição na proposta do cliente?"
        description={
          isSolarCategory
            ? 'Esta ação substituirá os itens de Escopo (Etapa 2), os blocos de Investimento (Etapa 3) e atualizará o Anexo de Geração Solar para a potência da Etapa 0. Nenhum valor de BDI, impostos ou rateios internos será exposto ao cliente.'
            : 'Esta ação substituirá os itens de Escopo (Etapa 2) e os blocos de Investimento (Etapa 3) com base na composição da Etapa 0. Nenhum valor de BDI, impostos ou rateios internos será exposto ao cliente.'
        }
        highlightText={`Novo total da proposta: ${formatCurrencyBrl(totals.grandTotal)}${kwp > 0 ? ` • ${kwp.toFixed(2).replace('.', ',')} kWp` : ''}`}
        confirmLabel="Aplicar na Proposta"
        variant="warning"
        onConfirm={handleConfirmApplyToProposal}
        onCancel={() => setApplyModalOpen(false)}
      />

      {/* Modal de escolha quando o datasheet contém múltiplos modelos */}
      {pendingDatasheetSelection && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-walco-navy-950/75 p-4 backdrop-blur-sm"
          onClick={() => setPendingDatasheetSelection(null)}
        >
          <div
            className="w-full max-w-xl rounded-2xl border border-slate-200 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
              <div>
                <h3 className="text-base font-bold text-walco-navy-950">
                  Datasheet com Múltiplos Modelos — Escolha o Inversor
                </h3>
                <p className="mt-0.5 text-xs text-walco-graphite-600">
                  Foram encontrados <strong>{pendingDatasheetSelection.models.length}</strong>{' '}
                  modelos neste PDF
                  {pendingDatasheetSelection.targetPowerKw > 0
                    ? ` (pré-selecionado o mais próximo de ${pendingDatasheetSelection.targetPowerKw} kW)`
                    : ''}
                  . Confirme qual modelo é o desta proposta:
                </p>
              </div>
              <button
                type="button"
                onClick={() => setPendingDatasheetSelection(null)}
                className="rounded-lg p-1 text-slate-400 hover:bg-slate-100"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="mt-4 max-h-72 space-y-2 overflow-y-auto pr-1">
              {pendingDatasheetSelection.models.map((m, idx) => {
                const selected = pendingDatasheetSelection.selectedIdx === idx;
                return (
                  <button
                    key={`${m.model}-${idx}`}
                    type="button"
                    onClick={() =>
                      setPendingDatasheetSelection((p) => (p ? { ...p, selectedIdx: idx } : null))
                    }
                    className={`flex w-full items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left text-xs transition-all ${
                      selected
                        ? 'border-walco-green-500 bg-walco-green-500/10 ring-2 ring-walco-green-500/30'
                        : 'border-slate-200 bg-white hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <div className="font-bold text-walco-navy-950">
                        {pendingDatasheetSelection.manufacturer
                          ? `${pendingDatasheetSelection.manufacturer} `
                          : ''}
                        {m.model}
                      </div>
                      <div className="mt-0.5 text-[11px] text-walco-graphite-600">
                        {GRID_INFO[m.grid].label} • {m.mpptCount} MPPT(s)
                        {m.recommendedAcCableMm2 > 0 ? ` • Cabo ${m.recommendedAcCableMm2} mm²` : ''}
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-extrabold text-walco-navy-900">
                        {m.nominalAcPowerKw} kW
                      </div>
                      <div className="text-[11px] font-semibold text-walco-green-700">
                        Imax {m.maxAcOutputCurrentA} A
                      </div>
                    </div>
                  </button>
                );
              })}
            </div>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setPendingDatasheetSelection(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold text-slate-700"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const sel = pendingDatasheetSelection;
                  const chosen = sel.models[sel.selectedIdx];
                  if (chosen) {
                    applyDatasheetModel(sel.inverterId, sel.manufacturer, chosen);
                  }
                  setPendingDatasheetSelection(null);
                }}
                className="rounded-xl bg-walco-green-500 px-4 py-2 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
              >
                Aplicar Modelo Selecionado
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal de proteção quando datasheet único diverge da potência da linha/kit */}
      {pendingDatasheetMismatch && (
        <div
          className="fixed inset-0 z-[70] flex items-center justify-center bg-walco-navy-950/75 p-4 backdrop-blur-sm"
          onClick={() => setPendingDatasheetMismatch(null)}
        >
          <div
            className="w-full max-w-md rounded-2xl border border-amber-300 bg-white p-6 shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start gap-2.5 text-amber-950">
              <AlertTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" />
              <div>
                <h3 className="text-base font-bold">Potência divergente no datasheet</h3>
                <p className="mt-1.5 text-xs leading-relaxed text-walco-graphite-700">
                  O datasheet retornou{' '}
                  <strong>
                    {pendingDatasheetMismatch.spec.nominalAcPowerKw} kW (
                    {pendingDatasheetMismatch.spec.maxAcOutputCurrentA} A)
                  </strong>
                  , mas o kit/linha indica{' '}
                  <strong>{pendingDatasheetMismatch.targetPowerKw} kW</strong>. Isso é comum quando
                  o PDF cobre vários modelos (ex.: 30K a 70K). Qual deseja usar?
                </p>
              </div>
            </div>

            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  const m = pendingDatasheetMismatch;
                  applyDatasheetModel(
                    m.inverterId,
                    m.manufacturer,
                    m.spec,
                    m.targetPowerKw,
                    m.proportionalCurrentA > 0 ? m.proportionalCurrentA : undefined
                  );
                  setPendingDatasheetMismatch(null);
                }}
                className="w-full rounded-xl bg-walco-green-500 px-4 py-2.5 text-xs font-bold text-walco-navy-950 hover:bg-walco-green-400"
              >
                Manter {pendingDatasheetMismatch.targetPowerKw} kW (corrente proporcional ~
                {pendingDatasheetMismatch.proportionalCurrentA} A)
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = pendingDatasheetMismatch;
                  applyDatasheetModel(m.inverterId, m.manufacturer, m.spec);
                  setPendingDatasheetMismatch(null);
                }}
                className="w-full rounded-xl border border-slate-300 bg-white px-4 py-2.5 text-xs font-bold text-walco-navy-900 hover:bg-walco-surface"
              >
                Usar {pendingDatasheetMismatch.spec.nominalAcPowerKw} kW do datasheet (
                {pendingDatasheetMismatch.spec.maxAcOutputCurrentA} A)
              </button>
              <button
                type="button"
                onClick={() => setPendingDatasheetMismatch(null)}
                className="w-full rounded-xl px-4 py-2 text-xs font-semibold text-slate-500 hover:bg-slate-50"
              >
                Cancelar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
