import { jsPDF } from 'jspdf';
import { WALCO_DEFAULT_ISSUER } from '../../shared/issuerCompaniesService';
import { hexToRgb } from '../proposals/issuerBranding';
import type { IssuerCompanySnapshot } from '../proposals/proposalTypes';
import { SOLAR_ORIENTATIONS } from './solarCities';
import {
  formatEquipmentSummary,
  type MonthlyGenerationPoint,
  type SolarCalculationInput,
  type SolarCalculationResult,
  type SolarEquipmentDetails,
} from './solarMath';
import {
  calculateSolarPayback,
  type PaybackCalculationResult,
  type PaybackConfig,
} from './solarPaybackMath';

export interface SolarReportExportParams {
  projectName?: string;
  clientName?: string;
  cityLabel: string;
  input: SolarCalculationInput;
  result: SolarCalculationResult;
  equipment?: SolarEquipmentDetails;
  issuer?: IssuerCompanySnapshot | null;
  investmentBrl?: number;
  paybackConfig?: Partial<PaybackConfig>;
  billConsumptionKwh?: number;
}

function fmtNum(value: number, decimals = 1): string {
  return new Intl.NumberFormat('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
}

function fmtCurrency(value: number): string {
  return new Intl.NumberFormat('pt-BR', {
    style: 'currency',
    currency: 'BRL',
    maximumFractionDigits: 2,
  }).format(value);
}

function sanitizeFilename(raw: string, brandFallback = 'Walco'): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || `Estudo_Solar_${brandFallback}`;
}

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function loadImageDataUrl(url: string): Promise<{ dataUrl: string; ratio: number } | null> {
  if (!url) return null;
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error('Falha ao carregar imagem'));
      img.src = url;
    });
    const maxLogoW = 600;
    const scale = img.naturalWidth > maxLogoW ? maxLogoW / img.naturalWidth : 1;
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.naturalWidth * scale));
    canvas.height = Math.max(1, Math.round(img.naturalHeight * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    return {
      dataUrl: canvas.toDataURL('image/png'),
      ratio: img.naturalWidth / Math.max(1, img.naturalHeight),
    };
  } catch {
    return null;
  }
}

/**
 * Renderiza o gráfico de sazonalidade mensal em canvas 3x DPI para inclusão nítida no PDF.
 */
export function renderSeasonalityChartDataUrl(
  series: MonthlyGenerationPoint[],
  averageMonthlyKwh: number
): string {
  const width = 1560;
  const height = 560;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const padLeft = 105;
  const padRight = 36;
  const padTop = 78;
  const padBottom = 68;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const maxKwh = Math.max(
    averageMonthlyKwh * 1.25,
    ...series.map((p) => p.generationKwh * 1.15),
    10
  );

  // Gridlines & Y labels
  ctx.strokeStyle = '#E2E8F0';
  ctx.lineWidth = 2;
  ctx.fillStyle = '#64748B';
  ctx.font = '600 22px Inter, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';

  const steps = 4;
  for (let i = 0; i <= steps; i++) {
    const val = (maxKwh / steps) * i;
    const y = padTop + plotH - (val / maxKwh) * plotH;
    ctx.beginPath();
    ctx.moveTo(padLeft, y);
    ctx.lineTo(width - padRight, y);
    ctx.stroke();
    ctx.fillText(`${fmtNum(val, 0)}`, padLeft - 14, y);
  }

  // Legend at top
  ctx.textAlign = 'left';
  ctx.font = '600 22px Inter, Arial, sans-serif';
  const legends = [
    { color: '#10B981', label: 'Acima da média (≥ +6%)' },
    { color: '#004B9B', label: 'Próximo à média' },
    { color: '#0A2A5E', label: 'Abaixo da média (≤ -6%)' },
  ];
  let lx = padLeft;
  for (const leg of legends) {
    ctx.fillStyle = leg.color;
    ctx.fillRect(lx, 18, 20, 20);
    ctx.fillStyle = '#334155';
    ctx.fillText(leg.label, lx + 30, 28);
    lx += ctx.measureText(leg.label).width + 68;
  }

  // Bars
  const slotW = plotW / Math.max(1, series.length);
  const barW = Math.min(72, slotW * 0.62);

  series.forEach((point, idx) => {
    const barH = (point.generationKwh / maxKwh) * plotH;
    const x = padLeft + idx * slotW + (slotW - barW) / 2;
    const y = padTop + plotH - barH;

    ctx.fillStyle =
      point.season === 'seco'
        ? '#10B981'
        : point.season === 'chuvoso'
          ? '#0A2A5E'
          : '#004B9B';

    const r = Math.min(10, barW / 2, barH / 2);
    ctx.beginPath();
    ctx.moveTo(x, y + barH);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.lineTo(x + barW - r, y);
    ctx.quadraticCurveTo(x + barW, y, x + barW, y + r);
    ctx.lineTo(x + barW, y + barH);
    ctx.closePath();
    ctx.fill();

    // Value label above bar
    ctx.fillStyle = '#051C3D';
    ctx.font = '700 20px Inter, Arial, sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(fmtNum(point.generationKwh, 0), x + barW / 2, y - 6);

    // X-axis month label
    ctx.fillStyle = '#334155';
    ctx.font = '700 22px Inter, Arial, sans-serif';
    ctx.textBaseline = 'top';
    ctx.fillText(point.shortLabel, x + barW / 2, padTop + plotH + 14);
  });

  // Dashed average line
  if (averageMonthlyKwh > 0) {
    const avgY = padTop + plotH - (averageMonthlyKwh / maxKwh) * plotH;
    ctx.save();
    ctx.setLineDash([12, 8]);
    ctx.strokeStyle = '#F59E0B';
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.moveTo(padLeft, avgY);
    ctx.lineTo(width - padRight, avgY);
    ctx.stroke();
    ctx.restore();
  }

  return canvas.toDataURL('image/jpeg', 0.94);
}

function fmtCompactBrl(value: number): string {
  const abs = Math.abs(value);
  const sign = value < 0 ? '-' : '';
  if (abs >= 1_000_000) {
    return `${sign}R$ ${(abs / 1_000_000).toFixed(1).replace('.', ',')}M`;
  }
  if (abs >= 1_000) {
    return `${sign}R$ ${Math.round(abs / 1_000)}k`;
  }
  return `${sign}R$ ${Math.round(abs)}`;
}

/**
 * Renderiza o gráfico de Fluxo de Caixa Acumulado (Ano 0 a 25) em canvas 3x DPI para inclusão no PDF.
 */
export function renderPaybackChartDataUrl(payback: PaybackCalculationResult): string {
  if (!payback.isValid || payback.yearlySeries.length === 0) return '';

  const width = 1560;
  const height = 520;
  const canvas = document.createElement('canvas');
  canvas.width = width;
  canvas.height = height;
  const ctx = canvas.getContext('2d');
  if (!ctx) return '';

  ctx.fillStyle = '#FFFFFF';
  ctx.fillRect(0, 0, width, height);

  const points: Array<{ year: number; cum: number }> = [
    { year: 0, cum: -payback.investmentBrl },
    ...payback.yearlySeries.map((r) => ({ year: r.yearIndex, cum: r.cumulativeCashFlowBrl })),
  ];

  const padLeft = 148;
  const padRight = 36;
  const padTop = 64;
  const padBottom = 68;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const rawMax = Math.max(payback.investmentBrl * 0.25, ...points.map((p) => p.cum)) * 1.08;
  const minVal = Math.min(-payback.investmentBrl * 1.15, -rawMax * 0.18);
  const maxVal = rawMax;
  const span = Math.max(1, maxVal - minVal);
  const valToY = (v: number): number => padTop + ((maxVal - v) / span) * plotH;
  const zeroY = valToY(0);

  // Legenda superior + Badge Payback
  ctx.font = '600 22px Inter, Arial, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#0A2A5E';
  ctx.fillRect(padLeft, 18, 20, 20);
  ctx.fillStyle = '#1F2937';
  ctx.textAlign = 'left';
  ctx.fillText('Saldo em amortização', padLeft + 28, 28);

  ctx.fillStyle = '#10B981';
  ctx.fillRect(padLeft + 305, 18, 20, 20);
  ctx.fillStyle = '#1F2937';
  ctx.fillText('Lucro acumulado', padLeft + 333, 28);

  // Pill de Payback à direita
  const pillText = `Payback Simples: ${payback.simplePaybackLabel}`;
  ctx.font = '700 21px Inter, Arial, sans-serif';
  const pillW = ctx.measureText(pillText).width + 36;
  const pillX = width - padRight - pillW;
  ctx.fillStyle = '#ECFDF5';
  ctx.strokeStyle = '#10B981';
  ctx.lineWidth = 2.5;
  ctx.beginPath();
  ctx.roundRect(pillX, 11, pillW, 34, 17);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = '#065F46';
  ctx.textAlign = 'center';
  ctx.fillText(pillText, pillX + pillW / 2, 28);

  // Linha base R$ 0 desenhada primeiro para proteger contra colisão de labels no eixo Y
  ctx.fillStyle = '#B45309';
  ctx.font = '700 20px Inter, Arial, sans-serif';
  ctx.textAlign = 'right';
  ctx.textBaseline = 'middle';
  ctx.fillText('R$ 0', padLeft - 14, zeroY);

  const drawnLabelYs: number[] = [zeroY];
  const MIN_GAP_PX = 30;

  // Grid horizontal com guarda de distância mínima entre labels
  ctx.font = '600 20px Inter, Arial, sans-serif';
  const candidateTicks = [-payback.investmentBrl, maxVal / 3, (maxVal * 2) / 3, maxVal];
  for (const val of candidateTicks) {
    const ty = valToY(val);
    if (Math.abs(val) < 1) continue;
    ctx.strokeStyle = '#E2E8F0';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(padLeft, ty);
    ctx.lineTo(width - padRight, ty);
    ctx.stroke();

    const canDrawLabel =
      ty >= padTop - 6 &&
      ty <= padTop + plotH + 6 &&
      drawnLabelYs.every((prevY) => Math.abs(prevY - ty) >= MIN_GAP_PX);

    if (canDrawLabel) {
      ctx.fillStyle = '#475569';
      ctx.fillText(fmtCompactBrl(val), padLeft - 14, ty);
      drawnLabelYs.push(ty);
    }
  }

  // Barras Ano 0 a 25
  const slotW = plotW / points.length;
  const barW = Math.max(18, slotW * 0.66);

  points.forEach((pt, idx) => {
    const cx = padLeft + idx * slotW + slotW / 2;
    const x = cx - barW / 2;
    const yVal = valToY(pt.cum);
    const barTop = Math.min(zeroY, yVal);
    const barH = Math.max(3, Math.abs(yVal - zeroY));

    ctx.fillStyle = pt.cum < 0 ? '#0A2A5E' : '#10B981';
    ctx.beginPath();
    ctx.roundRect(x, barTop, barW, barH, 4);
    ctx.fill();

    if (pt.year === 0 || pt.year % 5 === 0 || pt.year === payback.config.horizonYears) {
      ctx.fillStyle = '#334155';
      ctx.font = '700 20px Inter, Arial, sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(`Ano ${pt.year}`, cx, padTop + plotH + 14);
    }
  });

  // Linha de equilíbrio R$ 0 tracejada em âmbar
  ctx.save();
  ctx.setLineDash([12, 8]);
  ctx.strokeStyle = '#F59E0B';
  ctx.lineWidth = 3.5;
  ctx.beginPath();
  ctx.moveTo(padLeft, zeroY);
  ctx.lineTo(width - padRight, zeroY);
  ctx.stroke();
  ctx.restore();

  return canvas.toDataURL('image/jpeg', 0.94);
}

export async function exportSolarProposalPdf(params: SolarReportExportParams): Promise<void> {
  const { projectName, clientName, cityLabel, input, result, equipment } = params;
  const brand = params.issuer ?? WALCO_DEFAULT_ISSUER;
  const PRIMARY = hexToRgb(brand.primaryColor, [5, 28, 61]);
  const ACCENT = hexToRgb(brand.accentColor, [110, 196, 20]);

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });
  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const contentW = pageW - marginX * 2;
  const topStartY = 30;
  let y = topStartY;

  const dateStr = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short' }).format(new Date());
  const logoLight = await loadImageDataUrl(brand.logoLightUrl || brand.logoDarkUrl);

  const drawInternalHeader = () => {
    doc.setFillColor(3, 21, 46);
    doc.rect(0, 0, pageW * 0.72, 2.2, 'F');
    doc.setFillColor(...ACCENT);
    doc.rect(pageW * 0.72, 0, pageW * 0.28, 2.2, 'F');

    if (logoLight) {
      const h = 11;
      const w = h * logoLight.ratio;
      doc.addImage(logoLight.dataUrl, 'PNG', marginX, 6.5, w, h, undefined, 'FAST');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(3, 21, 46);
      doc.text(brand.brandName.toUpperCase(), marginX, 14);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(3, 21, 46);
    doc.text('ANEXO TÉCNICO', pageW - marginX, 11, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(62, 154, 22);
    doc.text(`Emitido em ${dateStr} • ${brand.legalName}`, pageW - marginX, 16, {
      align: 'right',
    });

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(marginX, 21, pageW - marginX, 21);
  };

  const drawSectionHeading = (title: string) => {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(3, 21, 46);
    doc.text(title, marginX, y);
    y += 1.8;
    doc.setFillColor(...ACCENT);
    doc.rect(marginX, y, 28, 0.7, 'F');
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.25);
    doc.line(marginX + 28, y + 0.35, pageW - marginX, y + 0.35);
    y += 6.2;
  };

  // =========================================================================
  // PÁGINA 1 — ANEXO TÉCNICO — ESTIMATIVA DE GERAÇÃO SOLAR FOTOVOLTAICA
  // =========================================================================
  drawInternalHeader();
  drawSectionHeading('ANEXO TÉCNICO — ESTIMATIVA DE GERAÇÃO SOLAR FOTOVOLTAICA');

  // Badge regulatório Lei 14.300 à direita
  const isMicro = result.regulatoryClass === 'microgeracao';
  doc.setFillColor(isMicro ? 236 : 254, isMicro ? 253 : 243, isMicro ? 245 : 199);
  doc.setDrawColor(isMicro ? 16 : 245, isMicro ? 185 : 158, isMicro ? 129 : 11);
  doc.roundedRect(pageW - marginX - 58, y - 1, 58, 7, 2, 2, 'FD');
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.4);
  doc.setTextColor(isMicro ? 6 : 146, isMicro ? 95 : 64, isMicro ? 70 : 14);
  doc.text(`Lei 14.300: ${result.regulatoryLabel}`, pageW - marginX - 29, y + 3.6, {
    align: 'center',
  });

  const orientLabel =
    SOLAR_ORIENTATIONS.find((o) => o.key === input.orientation)?.label ?? 'Norte (0°)';
  const tiltInfo = input.tiltDegrees !== undefined ? `${input.tiltDegrees}°` : '15°';
  const titleText = projectName?.trim() || 'Estudo Técnico de Geração Fotovoltaica';

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...PRIMARY);
  const titleLines = doc.splitTextToSize(titleText, contentW - 64);
  doc.text(titleLines[0], marginX, y + 2.8);

  const compText =
    params.billConsumptionKwh && params.billConsumptionKwh > 0
      ? ` • Consumo Fatura: ${fmtNum(params.billConsumptionKwh, 0)} kWh/mês (${Math.round((result.monthlyKwh / params.billConsumptionKwh) * 100)}% comp.)`
      : '';
  const metaText = [
    clientName?.trim() ? `Cliente: ${clientName.trim()}` : '',
    `${cityLabel} (HSP ${fmtNum(input.hsp, 2)}) • ${orientLabel} • Inclinação ${tiltInfo}${compText}`,
  ]
    .filter(Boolean)
    .join(' • ');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.6);
  doc.setTextColor(75, 85, 99);
  doc.text(metaText, marginX, y + 7.4, { maxWidth: contentW - 64 });
  y += 11.5;

  // 4 Cards KPI (2x2)
  const cardGap = 4;
  const cardW = (contentW - cardGap) / 2;
  const cardH = 20;

  // Card 1: Geração Média Mensal (Destaque Escuro)
  doc.setFillColor(3, 21, 46);
  doc.roundedRect(marginX, y, cardW, cardH, 2.2, 2.2, 'F');
  doc.setTextColor(140, 224, 0);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('ESTIMATIVA DE GERAÇÃO MÉDIA MENSAL', marginX + 4, y + 5.2);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(13.5);
  doc.text(`${fmtNum(result.monthlyKwh, 0)} kWh/mês`, marginX + 4, y + 12.2);
  doc.setTextColor(203, 213, 225);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(
    `PR Líquido: ${fmtNum(result.netPrPercent, 2)}% (Base ${fmtNum(input.prPercent, 1)}% - ${fmtNum(result.clippingLossPercent, 1)}% clipping)`,
    marginX + 4,
    y + 17.3
  );

  // Card 2: Diária e Anual
  const c2x = marginX + cardW + cardGap;
  doc.setFillColor(244, 247, 250);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(c2x, y, cardW, cardH, 2.2, 2.2, 'FD');
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('ESTIMATIVA DE GERAÇÃO DIÁRIA E ANUAL', c2x + 4, y + 5.2);
  doc.setTextColor(...PRIMARY);
  doc.setFontSize(13);
  doc.text(`${fmtNum(result.dailyKwh, 1)} kWh/dia`, c2x + 4, y + 12.2);
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(`Estimativa Anual (365 dias): ${fmtNum(result.annualKwh, 0)} kWh/ano`, c2x + 4, y + 17.3);

  // Card 3: Overload CC/CA
  const row2y = y + cardH + 3.5;
  doc.setFillColor(244, 247, 250);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(marginX, row2y, cardW, cardH, 2.2, 2.2, 'FD');
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text(`OVERLOAD CC/CA • ${result.overloadStatusLabel.toUpperCase()}`, marginX + 4, row2y + 5.2);
  doc.setTextColor(
    result.highOverloadAlert ? 190 : PRIMARY[0],
    result.highOverloadAlert ? 18 : PRIMARY[1],
    result.highOverloadAlert ? 60 : PRIMARY[2]
  );
  doc.setFontSize(13);
  doc.text(`${fmtNum(result.overloadPercent, 1)}%`, marginX + 4, row2y + 12.2);
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.2);
  doc.text(
    `CC: ${fmtNum(input.dcPowerKwp, 2)} kWp  |  CA: ${fmtNum(input.acPowerKw, 2)} kW  |  Clipping: ${fmtNum(result.clippingLossPercent, 1)}%`,
    marginX + 4,
    row2y + 17.3
  );

  // Card 4: Economia Financeira
  doc.setFillColor(244, 247, 250);
  doc.setDrawColor(226, 232, 240);
  doc.roundedRect(c2x, row2y, cardW, cardH, 2.2, 2.2, 'FD');
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(7.2);
  doc.text('ESTIMATIVA DE ECONOMIA FINANCEIRA', c2x + 4, row2y + 5.2);
  doc.setTextColor(4, 120, 87);
  doc.setFontSize(13);
  doc.text(`${fmtCurrency(result.monthlySavingsBrl)}/mês`, c2x + 4, row2y + 12.2);
  doc.setTextColor(75, 85, 99);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(7.4);
  doc.text(
    `Tarifa ${fmtCurrency(input.tariffBrl)}/kWh  |  Est. Anual: ${fmtCurrency(result.annualSavingsBrl)}`,
    c2x + 4,
    row2y + 17.3
  );

  y = row2y + cardH + 4.5;

  // Equipamentos Especificados
  const equipmentStr = formatEquipmentSummary(equipment);
  if (equipmentStr) {
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.roundedRect(marginX, y, contentW, 8.2, 1.8, 1.8, 'FD');
    doc.setTextColor(...PRIMARY);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.6);
    doc.text('Equipamentos Especificados:', marginX + 3.5, y + 5.3);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(51, 65, 85);
    doc.text(equipmentStr, marginX + 44, y + 5.3, { maxWidth: contentW - 47 });
    y += 11.2;
  }

  // Gráfico Sazonalidade Mensal
  doc.setTextColor(...PRIMARY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.8);
  doc.text('Estimativa de Sazonalidade Mensal (Jan a Dez)', marginX, y + 2.5);
  y += 4.5;

  const chartUrl = renderSeasonalityChartDataUrl(result.monthlySeries, result.monthlyKwh);
  if (chartUrl) {
    const chartH = 55;
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, y, contentW, chartH, 2, 2, 'S');
    doc.addImage(chartUrl, 'JPEG', marginX + 1, y + 1, contentW - 2, chartH - 2, undefined, 'FAST');
    y += chartH + 4.5;
  }

  // Tabela completa 12 meses (Jan–Jun e Jul–Dez lado a lado)
  doc.setTextColor(...PRIMARY);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.2);
  doc.text('Estimativa Mensal de Geração e Estimativa de Economia', marginX, y + 2);
  y += 4.2;

  const halfW = (contentW - 4) / 2;
  const rowH = 5.6;

  const drawHalfTable = (rows: MonthlyGenerationPoint[], startX: number, startY: number) => {
    doc.setFillColor(...PRIMARY);
    doc.rect(startX, startY, halfW, rowH, 'F');
    doc.setTextColor(255, 255, 255);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(6.5);
    doc.text('Mês', startX + 2.5, startY + 3.9);
    doc.text('Var.', startX + 21, startY + 3.9);
    doc.text('Est. Geração', startX + 34, startY + 3.9);
    doc.text('Est. Economia', startX + halfW - 2.5, startY + 3.9, { align: 'right' });

    rows.forEach((pt, idx) => {
      const ry = startY + rowH * (idx + 1);
      if (idx % 2 === 1) {
        doc.setFillColor(244, 247, 250);
        doc.rect(startX, ry, halfW, rowH, 'F');
      }
      doc.setDrawColor(226, 232, 240);
      doc.line(startX, ry + rowH, startX + halfW, ry + rowH);

      doc.setTextColor(31, 41, 55);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text(pt.fullLabel, startX + 2.5, ry + 3.9);

      doc.setFont('helvetica', 'normal');
      doc.setTextColor(
        pt.deltaPercent >= 0 ? 4 : 180,
        pt.deltaPercent >= 0 ? 120 : 83,
        pt.deltaPercent >= 0 ? 87 : 9
      );
      doc.text(`${pt.deltaPercent >= 0 ? '+' : ''}${pt.deltaPercent}%`, startX + 21, ry + 3.9);

      doc.setTextColor(...PRIMARY);
      doc.text(`${fmtNum(pt.generationKwh, 0)} kWh`, startX + 34, ry + 3.9);

      doc.setTextColor(31, 41, 55);
      doc.text(fmtCurrency(pt.savingsBrl), startX + halfW - 2.5, ry + 3.9, { align: 'right' });
    });
  };

  drawHalfTable(result.monthlySeries.slice(0, 6), marginX, y);
  drawHalfTable(result.monthlySeries.slice(6, 12), marginX + halfW + 4, y);
  y += rowH * 7 + 4.5;

  const annexNote = `Nota técnica: As estimativas de geração e de economia financeira apresentadas neste anexo foram calculadas para irradiação média local (HSP) de ${fmtNum(input.hsp, 2)} kWh/m²/dia (${result.dataSourceLabel}), orientação ${orientLabel}, inclinação de ${tiltInfo}, Performance Ratio base de ${fmtNum(input.prPercent, 1)}% (eficiência líquida final ${fmtNum(result.netPrPercent, 1)}%) e tarifa de referência de ${fmtCurrency(input.tariffBrl)}/kWh (${result.regulatoryLabel} - Lei 14.300). Valores reais variam conforme sazonalidade climática, sombreamento, inclinação, limpeza dos módulos e tarifa vigente.`;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.4);
  doc.setTextColor(100, 116, 139);
  doc.text(annexNote, marginX, y, { align: 'justify', maxWidth: contentW });

  // =========================================================================
  // PÁGINA 2 OPCIONAL — ANEXO TÉCNICO DE PAYBACK (quando investimento > 0)
  // =========================================================================
  const investmentVal = Number(params.investmentBrl) || 0;
  if (investmentVal > 0) {
    const payback = calculateSolarPayback({
      investmentBrl: investmentVal,
      year1AnnualKwh: result.annualKwh,
      tariffBrl: input.tariffBrl,
      config: params.paybackConfig,
    });

    if (payback.isValid) {
      const paybackChartImg = renderPaybackChartDataUrl(payback);
      doc.addPage();
      drawInternalHeader();
      y = topStartY;

      drawSectionHeading('ANEXO TÉCNICO — ESTIMATIVA DE PAYBACK E RETORNO FINANCEIRO (25 ANOS)');

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.8);
      doc.setTextColor(75, 85, 99);
      doc.text(
        `Investimento Base: ${fmtCurrency(payback.investmentBrl)} • Tarifa Inicial: ${fmtCurrency(input.tariffBrl)}/kWh • Reajuste ${fmtNum(payback.config.tariffEscalationPercent, 1)}% a.a. • Degradação ${fmtNum(payback.config.panelDegradationPercent, 2)}% a.a.`,
        marginX,
        y + 1.5,
        { maxWidth: contentW }
      );
      y += 6.5;

      doc.setFillColor(3, 21, 46);
      doc.roundedRect(marginX, y, cardW, cardH, 2.2, 2.2, 'F');
      doc.setTextColor(140, 224, 0);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text('PAYBACK SIMPLES ESTIMADO', marginX + 4, y + 5.2);
      doc.setTextColor(255, 255, 255);
      doc.setFontSize(13.5);
      doc.text(payback.simplePaybackLabel, marginX + 4, y + 12.2);
      doc.setTextColor(203, 213, 225);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.text(
        `Payback Descontado (TMA ${fmtNum(payback.config.discountRatePercent, 1)}%): ${payback.discountedPaybackLabel}`,
        marginX + 4,
        y + 17.3
      );

      doc.setFillColor(244, 247, 250);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(c2x, y, cardW, cardH, 2.2, 2.2, 'FD');
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text('ESTIMATIVA DE ECONOMIA EM 25 ANOS', c2x + 4, y + 5.2);
      doc.setTextColor(4, 120, 87);
      doc.setFontSize(12.5);
      doc.text(fmtCurrency(payback.totalNetSavings25yBrl), c2x + 4, y + 12.2);
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.text(`Lucro Líquido Estimado: ${fmtCurrency(payback.netProfit25yBrl)}`, c2x + 4, y + 17.3);

      const pRow2y = y + cardH + 3.5;
      doc.setFillColor(244, 247, 250);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, pRow2y, cardW, cardH, 2.2, 2.2, 'FD');
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text('ROI E TAXA INTERNA DE RETORNO (TIR)', marginX + 4, pRow2y + 5.2);
      doc.setTextColor(...PRIMARY);
      doc.setFontSize(12.5);
      doc.text(`ROI ${fmtNum(payback.roi25yPercent, 0)}%`, marginX + 4, pRow2y + 12.2);
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.text(
        `TIR Estimada: ${payback.irrPercent !== null ? `${fmtNum(payback.irrPercent, 1)}% a.a.` : 'N/A'}`,
        marginX + 4,
        pRow2y + 17.3
      );

      doc.setFillColor(244, 247, 250);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(c2x, pRow2y, cardW, cardH, 2.2, 2.2, 'FD');
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.2);
      doc.text('VPL E PREMISSAS LEI 14.300', c2x + 4, pRow2y + 5.2);
      doc.setTextColor(...PRIMARY);
      doc.setFontSize(12.5);
      doc.text(fmtCurrency(payback.npvBrl), c2x + 4, pRow2y + 12.2);
      doc.setTextColor(75, 85, 99);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(7.1);
      doc.text(
        `Autoconsumo ${fmtNum(payback.config.simultaneousConsumptionPercent, 0)}% • Fio B ${fmtNum(payback.config.fioBSharePercent, 0)}% (escalonado)`,
        c2x + 4,
        pRow2y + 17.3
      );

      y = pRow2y + cardH + 5;

      doc.setTextColor(...PRIMARY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.text('Fluxo de Caixa Acumulado Estimado (Ano 0 a Ano 25)', marginX, y + 2);
      y += 4;

      if (paybackChartImg) {
        const pChartH = 50;
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(marginX, y, contentW, pChartH, 2, 2, 'S');
        doc.addImage(
          paybackChartImg,
          'JPEG',
          marginX + 1,
          y + 1,
          contentW - 2,
          pChartH - 2,
          undefined,
          'FAST'
        );
        y += pChartH + 4.5;
      }

      doc.setTextColor(...PRIMARY);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.2);
      doc.text('Projeção Anual de Geração, Economia e Saldo Acumulado', marginX, y + 2);
      y += 4;

      const pRowH = 4.9;
      const drawPaybackHalfTable = (
        rows: typeof payback.yearlySeries,
        startX: number,
        startY: number
      ) => {
        doc.setFillColor(...PRIMARY);
        doc.rect(startX, startY, halfW, pRowH, 'F');
        doc.setTextColor(255, 255, 255);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(6.3);
        doc.text('Ano', startX + 2, startY + 3.4);
        doc.text('Est. Geração', startX + 17, startY + 3.4);
        doc.text('Est. Economia', startX + 41, startY + 3.4);
        doc.text('Acumulado', startX + halfW - 2, startY + 3.4, { align: 'right' });

        rows.forEach((row, idx) => {
          const ry = startY + pRowH * (idx + 1);
          if (row.isPaybackYear) {
            doc.setFillColor(236, 253, 245);
            doc.rect(startX, ry, halfW, pRowH, 'F');
          } else if (idx % 2 === 1) {
            doc.setFillColor(244, 247, 250);
            doc.rect(startX, ry, halfW, pRowH, 'F');
          }
          doc.setDrawColor(226, 232, 240);
          doc.line(startX, ry + pRowH, startX + halfW, ry + pRowH);

          doc.setFont('helvetica', row.isPaybackYear ? 'bold' : 'normal');
          doc.setFontSize(6.7);
          doc.setTextColor(
            row.isPaybackYear ? 6 : 31,
            row.isPaybackYear ? 95 : 41,
            row.isPaybackYear ? 70 : 55
          );
          doc.text(`${row.yearIndex} (${row.calendarYear})`, startX + 2, ry + 3.4);

          doc.setTextColor(51, 65, 85);
          doc.text(`${fmtNum(row.generationKwh, 0)} kWh`, startX + 17, ry + 3.4);

          doc.setTextColor(...PRIMARY);
          doc.text(fmtCurrency(row.netCashFlowBrl), startX + 41, ry + 3.4);

          const isNeg = row.cumulativeCashFlowBrl < 0;
          doc.setFont('helvetica', row.isPaybackYear ? 'bold' : 'normal');
          doc.setTextColor(isNeg ? 180 : 4, isNeg ? 83 : 120, isNeg ? 9 : 87);
          doc.text(fmtCurrency(row.cumulativeCashFlowBrl), startX + halfW - 2, ry + 3.4, {
            align: 'right',
          });
        });
      };

      const leftRows = payback.yearlySeries.slice(0, 13);
      const rightRows = payback.yearlySeries.slice(13);
      drawPaybackHalfTable(leftRows, marginX, y);
      if (rightRows.length > 0) {
        drawPaybackHalfTable(rightRows, marginX + halfW + 4, y);
      }
      y += pRowH * (leftRows.length + 1) + 4;

      const omText =
        payback.config.annualMaintenancePercent > 0
          ? `, O&M anual de ${fmtNum(payback.config.annualMaintenancePercent, 1)}% do investimento`
          : '';
      const paybackNote = `Nota explicativa (Lei 14.300): Todos os valores apresentados são estimativas financeiras baseadas em premissas referenciais: reajuste tarifário de ${fmtNum(payback.config.tariffEscalationPercent, 1)}% a.a., degradação média dos módulos de ${fmtNum(payback.config.panelDegradationPercent, 2)}% a.a.${omText} e Taxa Mínima de Atratividade (TMA) de ${fmtNum(payback.config.discountRatePercent, 1)}% a.a. Considera-se ${fmtNum(payback.config.simultaneousConsumptionPercent, 0)}% de autoconsumo simultâneo (isento) e cobrança progressiva do Fio B (${fmtNum(payback.config.fioBSharePercent, 0)}% da tarifa sobre a parcela injetada na rede: 45% em 2025, 60% em 2026, 75% em 2027 e 90% a partir de 2028). O retorno efetivo depende do perfil de consumo real, bandeiras tarifárias e regras da distribuidora.`;
      doc.setFont('helvetica', 'italic');
      doc.setFontSize(7.1);
      doc.setTextColor(100, 116, 139);
      doc.text(paybackNote, marginX, y, { align: 'justify', maxWidth: contentW });
    }
  }

  // =========================================================================
  // RODAPÉ LIMPO EM TODAS AS PÁGINAS (padrão oficial da proposta)
  // =========================================================================
  const totalPages = doc.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageH - 14.5, pageW - marginX, pageH - 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(10, 42, 94);
    doc.text(`${brand.legalName.toUpperCase()} | ANEXO TÉCNICO`, marginX, pageH - 10);

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 10, { align: 'right' });
  }

  const fileSlug = sanitizeFilename(
    projectName?.trim() || clientName?.trim() || cityLabel,
    brand.brandName
  );
  doc.save(`Anexo_Tecnico_Estimativa_Geracao_${fileSlug}.pdf`);
}

/**
 * Gera um relatório HTML autossuficiente com gráfico interativo (tooltip ao passar o mouse/tocar)
 * para enviar ao cliente ou abrir offline em qualquer navegador.
 */
export function exportInteractiveSolarHtml(params: SolarReportExportParams): void {
  const { projectName, clientName, cityLabel, input, result, equipment } = params;
  const brand = params.issuer ?? WALCO_DEFAULT_ISSUER;
  const titleText = projectName?.trim() || 'Anexo Técnico — Estimativa de Geração Solar Fotovoltaica';
  const equipmentStr = formatEquipmentSummary(equipment);
  const dateStr = new Intl.DateTimeFormat('pt-BR', { dateStyle: 'long' }).format(new Date());

  const investmentVal = Number(params.investmentBrl) || 0;
  const payback =
    investmentVal > 0
      ? calculateSolarPayback({
          investmentBrl: investmentVal,
          year1AnnualKwh: result.annualKwh,
          tariffBrl: input.tariffBrl,
          config: params.paybackConfig,
        })
      : null;

  const chartDataJson = JSON.stringify(
    result.monthlySeries.map((pt) => ({
      shortLabel: pt.shortLabel,
      fullLabel: pt.fullLabel,
      kwh: Math.round(pt.generationKwh),
      kwhFormatted: `${fmtNum(pt.generationKwh, 0)} kWh`,
      savingsFormatted: fmtCurrency(pt.savingsBrl),
      deltaText: `${pt.deltaPercent >= 0 ? '+' : ''}${pt.deltaPercent}% vs média`,
      isPositive: pt.deltaPercent >= 0,
      color:
        pt.season === 'seco' ? '#10B981' : pt.season === 'chuvoso' ? '#0A2A5E' : '#004B9B',
    }))
  );

  const html = `<!doctype html>
<html lang="pt-BR">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(titleText)} — ${escapeHtml(brand.legalName)}</title>
  <style>
    :root { --navy-950:#03152E; --navy-900:#051C3D; --navy-800:#0A2A5E; --green:#6EC414; --emerald:#10B981; --surface:#F4F7FA; --text:#1F2937; --muted:#4B5563; }
    * { box-sizing: border-box; }
    body { margin: 0; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; background: var(--surface); color: var(--text); }
    .topbar { background: var(--navy-950); color: #fff; border-bottom: 4px solid var(--green); padding: 20px 24px; }
    .container { max-width: 1020px; margin: 0 auto; }
    .topbar-inner { display: flex; flex-wrap: wrap; align-items: center; justify-content: space-between; gap: 16px; }
    .brand { font-size: 20px; font-weight: 800; letter-spacing: .04em; }
    .brand span { color: #8CE000; }
    .actions { display: flex; flex-wrap: wrap; gap: 10px; }
    .btn { border: 0; border-radius: 10px; padding: 10px 16px; font-size: 13px; font-weight: 700; cursor: pointer; text-decoration: none; display: inline-flex; align-items: center; gap: 6px; }
    .btn-primary { background: var(--green); color: var(--navy-950); }
    .btn-outline { background: rgba(255,255,255,.1); color: #fff; border: 1px solid rgba(255,255,255,.25); }
    main { padding: 24px 16px 40px; }
    .card { background: #fff; border: 1px solid #E2E8F0; border-radius: 16px; padding: 20px; margin-bottom: 18px; box-shadow: 0 2px 8px rgba(5,28,61,.04); }
    .badge { display: inline-block; padding: 5px 12px; border-radius: 999px; font-size: 12px; font-weight: 700; border: 1px solid; }
    .badge-micro { background: #ECFDF5; color: #065F46; border-color: #6EE7B7; }
    .badge-mini { background: #FFFBEB; color: #92400E; border-color: #FCD34D; }
    .kpis { display: grid; grid-template-columns: repeat(auto-fit, minmax(220px, 1fr)); gap: 14px; margin-bottom: 18px; }
    .kpi-navy { background: var(--navy-950); color: #fff; border-color: var(--navy-800); }
    .kpi-label { font-size: 11px; font-weight: 700; text-transform: uppercase; letter-spacing: .08em; color: var(--muted); }
    .kpi-navy .kpi-label { color: #8CE000; }
    .kpi-value { font-size: 26px; font-weight: 800; margin: 8px 0 6px; color: var(--navy-900); }
    .kpi-navy .kpi-value { color: #fff; }
    .kpi-money { color: #047857; }
    .kpi-sub { font-size: 12px; color: var(--muted); }
    .kpi-navy .kpi-sub { color: #CBD5E1; }
    .chart-wrap { position: relative; width: 100%; overflow-x: auto; }
    .chart-svg { width: 100%; min-width: 560px; height: auto; display: block; }
    .bar-rect { cursor: pointer; transition: opacity .15s ease; }
    .bar-rect:hover { opacity: .82; }
    #tooltip { position: fixed; pointer-events: none; background: var(--navy-950); color: #fff; border: 1px solid rgba(255,255,255,.2); border-radius: 12px; padding: 10px 14px; font-size: 12px; box-shadow: 0 12px 28px rgba(0,0,0,.28); opacity: 0; transition: opacity .12s ease; z-index: 99; min-width: 190px; }
    table { width: 100%; border-collapse: collapse; font-size: 13px; }
    th { background: var(--navy-900); color: #fff; text-align: left; padding: 10px 12px; font-size: 11px; text-transform: uppercase; letter-spacing: .06em; }
    td { padding: 9px 12px; border-bottom: 1px solid #E2E8F0; }
    tr:nth-child(even) td { background: #F8FAFC; }
    @media print { .actions { display: none; } body { background: #fff; } .card { box-shadow: none; break-inside: avoid; } }
  </style>
</head>
<body>
  <header class="topbar">
    <div class="container topbar-inner">
      <div>
        <div class="brand">${escapeHtml(brand.brandName.toUpperCase())}${brand.slogan ? ` <span>${escapeHtml(brand.slogan.toUpperCase())}</span>` : ''}</div>
        <div style="font-size:12px;color:#CBD5E1;margin-top:4px;">${escapeHtml(brand.legalName)} • Anexo Técnico Interativo</div>
      </div>
      <div class="actions">
        <button class="btn btn-outline" onclick="window.print()">Imprimir / Salvar PDF</button>
        ${brand.whatsappDigits ? `<a class="btn btn-primary" href="https://wa.me/${escapeHtml(brand.whatsappDigits.replace(/\D/g, ''))}" target="_blank" rel="noopener noreferrer">Falar no WhatsApp</a>` : ''}
      </div>
    </div>
  </header>

  <main class="container">
    <div class="card">
      <div style="display:flex;flex-wrap:wrap;justify-content:space-between;align-items:flex-start;gap:12px;">
        <div>
          <h1 style="margin:0;font-size:22px;color:var(--navy-900);">${escapeHtml(titleText)}</h1>
          <p style="margin:6px 0 0;font-size:13px;color:var(--muted);">
            ${clientName?.trim() ? `Cliente: <strong>${escapeHtml(clientName.trim())}</strong> • ` : ''}
            Localização: <strong>${escapeHtml(cityLabel)}</strong> (HSP ${fmtNum(input.hsp, 2)} kWh/m²/dia) • ${escapeHtml(result.dataSourceLabel)} • Emitido em ${escapeHtml(dateStr)}
          </p>
          ${equipmentStr ? `<p style="margin:6px 0 0;font-size:13px;color:var(--navy-900);"><strong>Equipamentos:</strong> ${escapeHtml(equipmentStr)}</p>` : ''}
        </div>
        <span class="badge ${result.regulatoryClass === 'microgeracao' ? 'badge-micro' : 'badge-mini'}">
          Lei 14.300: ${escapeHtml(result.regulatoryLabel)}
        </span>
      </div>
    </div>

    <div class="kpis">
      <div class="card kpi-navy" style="margin:0;">
        <div class="kpi-label">Estimativa de Geração Média Mensal</div>
        <div class="kpi-value">${fmtNum(result.monthlyKwh, 0)} kWh/mês</div>
        <div class="kpi-sub">PR Líquido: ${fmtNum(result.netPrPercent, 2)}% (Base ${fmtNum(input.prPercent, 1)}%)</div>
      </div>
      <div class="card" style="margin:0;">
        <div class="kpi-label">Estimativa de Geração Diária e Anual</div>
        <div class="kpi-value">${fmtNum(result.dailyKwh, 1)} kWh/dia</div>
        <div class="kpi-sub">Estimativa anual: <strong>${fmtNum(result.annualKwh, 0)} kWh/ano</strong></div>
      </div>
      <div class="card" style="margin:0;">
        <div class="kpi-label">Overload CC/CA (${escapeHtml(result.overloadStatusLabel)})</div>
        <div class="kpi-value">${fmtNum(result.overloadPercent, 1)}%</div>
        <div class="kpi-sub">CC ${fmtNum(input.dcPowerKwp, 2)} kWp / CA ${fmtNum(input.acPowerKw, 2)} kW • Clipping ${fmtNum(result.clippingLossPercent, 1)}%</div>
      </div>
      <div class="card" style="margin:0;">
        <div class="kpi-label">Estimativa de Economia Financeira</div>
        <div class="kpi-value kpi-money">${fmtCurrency(result.monthlySavingsBrl)}/mês</div>
        <div class="kpi-sub">Tarifa ${fmtCurrency(input.tariffBrl)}/kWh • Est. Anual: <strong>${fmtCurrency(result.annualSavingsBrl)}</strong></div>
      </div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 4px;font-size:17px;color:var(--navy-900);">Estimativa de Sazonalidade Mensal Interativa (Jan a Dez)</h2>
      <p style="margin:0 0 14px;font-size:12px;color:var(--muted);">Passe o mouse ou toque em cada barra para ver a estimativa de geração e a estimativa de economia no mês. Média: <strong>${fmtNum(result.monthlyKwh, 0)} kWh/mês</strong>.</p>
      <div class="chart-wrap">
        <svg id="solarChart" class="chart-svg" viewBox="0 0 920 320"></svg>
      </div>
    </div>

    <div class="card">
      <h2 style="margin:0 0 12px;font-size:17px;color:var(--navy-900);">Estimativa Mensal de Geração e Estimativa de Economia</h2>
      <table>
        <thead>
          <tr><th>Mês</th><th>Variação Sazonal</th><th>Estimativa de Geração</th><th>Estimativa de Economia</th></tr>
        </thead>
        <tbody>
          ${result.monthlySeries
            .map(
              (pt) =>
                `<tr><td><strong>${escapeHtml(pt.fullLabel)}</strong></td><td>${pt.deltaPercent >= 0 ? '+' : ''}${pt.deltaPercent}%</td><td><strong>${fmtNum(pt.generationKwh, 0)} kWh</strong></td><td>${fmtCurrency(pt.savingsBrl)}</td></tr>`
            )
            .join('')}
        </tbody>
      </table>
    </div>

    ${
      payback?.isValid
        ? `<div class="card">
      <h2 style="margin:0 0 12px;font-size:17px;color:var(--navy-900);">Estimativa de Payback e Retorno Financeiro (25 Anos • Lei 14.300)</h2>
      <div class="kpis" style="margin-bottom:0;">
        <div class="card kpi-navy" style="margin:0;">
          <div class="kpi-label">Payback Simples Estimado</div>
          <div class="kpi-value" style="font-size:22px;">${escapeHtml(payback.simplePaybackLabel)}</div>
          <div class="kpi-sub">Descontado (TMA ${fmtNum(payback.config.discountRatePercent, 1)}%): ${escapeHtml(payback.discountedPaybackLabel)}</div>
        </div>
        <div class="card" style="margin:0;">
          <div class="kpi-label">Economia Estimada em 25 Anos</div>
          <div class="kpi-value kpi-money" style="font-size:22px;">${fmtCurrency(payback.totalNetSavings25yBrl)}</div>
          <div class="kpi-sub">Invest.: ${fmtCurrency(payback.investmentBrl)} • Lucro: <strong>${fmtCurrency(payback.netProfit25yBrl)}</strong></div>
        </div>
        <div class="card" style="margin:0;">
          <div class="kpi-label">ROI e TIR Estimada</div>
          <div class="kpi-value" style="font-size:22px;">${fmtNum(payback.roi25yPercent, 0)}%</div>
          <div class="kpi-sub">TIR: <strong>${payback.irrPercent !== null ? `${fmtNum(payback.irrPercent, 1)}% a.a.` : 'N/A'}</strong> • VPL: ${fmtCurrency(payback.npvBrl)}</div>
        </div>
      </div>
    </div>`
        : ''
    }
  </main>

  <div id="tooltip"></div>

  <script>
    (function () {
      var data = ${chartDataJson};
      var avg = ${result.monthlyKwh.toFixed(2)};
      var svg = document.getElementById('solarChart');
      var tooltip = document.getElementById('tooltip');
      var W = 920, H = 320, padL = 62, padR = 20, padT = 26, padB = 38;
      var plotW = W - padL - padR, plotH = H - padT - padB;
      var maxVal = Math.max(avg * 1.25, 10);
      for (var i = 0; i < data.length; i++) {
        if (data[i].kwh * 1.15 > maxVal) maxVal = data[i].kwh * 1.15;
      }

      var ns = 'http://www.w3.org/2000/svg';
      function addEl(tag, attrs, text) {
        var el = document.createElementNS(ns, tag);
        for (var k in attrs) el.setAttribute(k, attrs[k]);
        if (text !== undefined) el.textContent = text;
        svg.appendChild(el);
        return el;
      }

      for (var s = 0; s <= 4; s++) {
        var val = (maxVal / 4) * s;
        var y = padT + plotH - (val / maxVal) * plotH;
        addEl('line', { x1: padL, y1: y, x2: W - padR, y2: y, stroke: '#E2E8F0', 'stroke-dasharray': '3 3' });
        addEl('text', { x: padL - 8, y: y + 4, 'text-anchor': 'end', fill: '#64748B', 'font-size': '11' }, Math.round(val).toLocaleString('pt-BR'));
      }

      var slot = plotW / data.length;
      var bw = Math.min(44, slot * 0.62);

      data.forEach(function (d, idx) {
        var bh = (d.kwh / maxVal) * plotH;
        var x = padL + idx * slot + (slot - bw) / 2;
        var y = padT + plotH - bh;
        var rect = addEl('rect', {
          x: x, y: y, width: bw, height: bh, rx: 5, fill: d.color, class: 'bar-rect'
        });
        addEl('text', {
          x: x + bw / 2, y: padT + plotH + 18, 'text-anchor': 'middle', fill: '#334155', 'font-size': '12', 'font-weight': '700'
        }, d.shortLabel);

        function showTip(ev) {
          tooltip.innerHTML =
            '<div style="font-weight:800;margin-bottom:4px;border-bottom:1px solid rgba(255,255,255,.15);padding-bottom:4px;">' + d.fullLabel + ' <span style="color:' + (d.isPositive ? '#34D399' : '#FCD34D') + ';margin-left:6px;">' + d.deltaText + '</span></div>' +
            '<div>Est. Geração: <strong style="color:#8CE000;">' + d.kwhFormatted + '</strong></div>' +
            '<div style="color:#CBD5E1;">Est. Economia: <strong style="color:#fff;">' + d.savingsFormatted + '</strong></div>';
          tooltip.style.opacity = '1';
          var cx = ev.touches ? ev.touches[0].clientX : ev.clientX;
          var cy = ev.touches ? ev.touches[0].clientY : ev.clientY;
          tooltip.style.left = Math.min(window.innerWidth - 215, cx + 12) + 'px';
          tooltip.style.top = Math.max(12, cy - 68) + 'px';
        }
        rect.addEventListener('mousemove', showTip);
        rect.addEventListener('touchstart', showTip, { passive: true });
        rect.addEventListener('mouseleave', function () { tooltip.style.opacity = '0'; });
      });

      if (avg > 0) {
        var avgY = padT + plotH - (avg / maxVal) * plotH;
        addEl('line', { x1: padL, y1: avgY, x2: W - padR, y2: avgY, stroke: '#F59E0B', 'stroke-width': '2', 'stroke-dasharray': '6 4' });
      }
    })();
  </script>
</body>
</html>`;

  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const fileSlug = sanitizeFilename(
    projectName?.trim() || clientName?.trim() || cityLabel,
    brand.brandName
  );
  const brandSlug = sanitizeFilename(brand.brandName, 'Walco');
  link.href = url;
  link.download = `Anexo_Tecnico_Interativo_${brandSlug}_${fileSlug}.html`;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}
