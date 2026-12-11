import { jsPDF } from 'jspdf';
import { COMPANY_CONFIG } from '../../../config/company';
import { calculateSolarEstimate } from '../solar-calculator/solarMath';
import { renderSeasonalityChartDataUrl } from '../solar-calculator/solarReportExporter';
import {
  computeProposalTotals,
  COVER_THEME_OPTIONS,
  formatCurrencyBrl,
  formatIsoDateBr,
  numberToBrlWords,
  PROPOSAL_CATEGORY_LABELS,
  WALCO_METHODOLOGY_STEPS,
} from './proposalTemplates';
import type { ProposalDraft } from './proposalTypes';

interface LoadedImageAsset {
  dataUrl: string;
  ratio: number;
}

function sanitizeFilename(raw: string): string {
  const clean = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return clean || 'Proposta_Comercial_Walco';
}

function s(val: unknown): string {
  return String(val ?? '');
}

async function loadImageAsset(
  url: string,
  options?: { maxWidth?: number; format?: 'png' | 'jpeg'; quality?: number; cropAspectRatio?: number; bottomFadeNavy?: boolean }
): Promise<LoadedImageAsset | null> {
  try {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    await new Promise<void>((resolve, reject) => {
      img.onload = () => resolve();
      img.onerror = () => reject(new Error(`Falha ao carregar ${url}`));
      img.src = url;
    });

    const natW = Math.max(1, img.naturalWidth);
    const natH = Math.max(1, img.naturalHeight);
    const targetMaxW = options?.maxWidth ?? 700;

    let sx = 0;
    let sy = 0;
    let sw = natW;
    let sh = natH;

    if (options?.cropAspectRatio && options.cropAspectRatio > 0) {
      const natRatio = natW / natH;
      if (natRatio > options.cropAspectRatio) {
        sw = Math.round(natH * options.cropAspectRatio);
        sx = Math.round((natW - sw) / 2);
      } else if (natRatio < options.cropAspectRatio) {
        sh = Math.round(natW / options.cropAspectRatio);
        sy = Math.round((natH - sh) / 2);
      }
    }

    const outW = Math.min(targetMaxW, sw);
    const outRatio = sw / Math.max(1, sh);
    const outH = Math.max(1, Math.round(outW / outRatio));

    const canvas = document.createElement('canvas');
    canvas.width = outW;
    canvas.height = outH;
    const ctx = canvas.getContext('2d');
    if (!ctx) return null;

    ctx.drawImage(img, sx, sy, sw, sh, 0, 0, outW, outH);

    if (options?.bottomFadeNavy) {
      const grad = ctx.createLinearGradient(0, outH * 0.45, 0, outH);
      grad.addColorStop(0, 'rgba(3, 21, 46, 0)');
      grad.addColorStop(1, 'rgba(3, 21, 46, 0.72)');
      ctx.fillStyle = grad;
      ctx.fillRect(0, 0, outW, outH);
    }

    const mime = options?.format === 'jpeg' ? 'image/jpeg' : 'image/png';
    const quality = options?.quality ?? 0.88;
    return {
      dataUrl: canvas.toDataURL(mime, quality),
      ratio: outRatio,
    };
  } catch {
    return null;
  }
}

export async function exportCommercialProposalPdf(draft: ProposalDraft): Promise<string> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageW = 210;
  const pageH = 297;
  const marginX = 14;
  const contentW = pageW - marginX * 2; // 182mm
  const totals = computeProposalTotals(draft);

  const coverThemeObj =
    COVER_THEME_OPTIONS.find((opt) => opt.key === draft.options.coverTheme) ?? COVER_THEME_OPTIONS[0];

  const [logoLight, logoDark, coverPhoto] = await Promise.all([
    loadImageAsset('/brand/walco-logo-light.png', { maxWidth: 600, format: 'png' }),
    draft.options.includeCover
      ? loadImageAsset('/brand/walco-logo-dark.png', { maxWidth: 650, format: 'png' })
      : Promise.resolve(null),
    draft.options.includeCover
      ? loadImageAsset(coverThemeObj.imagePath, {
          maxWidth: 1400,
          format: 'jpeg',
          quality: 0.85,
          cropAspectRatio: 210 / 106,
          bottomFadeNavy: true,
        })
      : Promise.resolve(null),
  ]);

  const firstContentPage = draft.options.includeCover ? 2 : 1;

  // ---------------------------------------------------------------------------
  // CAPA EXECUTIVA MODERNA (Opcional, ativa por padrão)
  // ---------------------------------------------------------------------------
  if (draft.options.includeCover) {
    // Fundo branco base
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');

    // Imagem Hero superior
    if (coverPhoto) {
      doc.addImage(coverPhoto.dataUrl, 'JPEG', 0, 0, pageW, 106, undefined, 'FAST');
    } else {
      doc.setFillColor(5, 28, 61);
      doc.rect(0, 0, pageW, 106, 'F');
    }

    // Faixa diagonal verde-energia (#6EC414) + bloco azul-marinho (#03152E)
    doc.setFillColor(110, 196, 20);
    doc.triangle(0, 96, pageW, 82, pageW, 86, 'F');
    doc.triangle(0, 96, pageW, 86, 0, 100, 'F');

    doc.setFillColor(3, 21, 46);
    doc.triangle(0, 99, pageW, 85, pageW, 106, 'F');
    doc.triangle(0, 99, pageW, 106, 0, 106, 'F');
    doc.rect(0, 106, pageW, 38, 'F');

    // Logo oficial Walco na capa escura
    if (logoDark) {
      const logoH = 14.5;
      const logoW = logoH * logoDark.ratio;
      doc.addImage(logoDark.dataUrl, 'PNG', marginX, 111.5, logoW, logoH, undefined, 'FAST');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(18);
      doc.setTextColor(255, 255, 255);
      doc.text('WALCO', marginX, 121);
    }

    // Selo e Slogan à direita na faixa escura
    doc.setFillColor(16, 46, 90);
    doc.setDrawColor(110, 196, 20);
    doc.setLineWidth(0.35);
    doc.roundedRect(pageW - marginX - 66, 111, 66, 8, 4, 4, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(122, 201, 24);
    doc.text('PROPOSTA COMERCIAL', pageW - marginX - 33, 116.2, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(203, 213, 225);
    doc.text(PROPOSAL_CATEGORY_LABELS[draft.category], pageW - marginX, 126, { align: 'right' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(148, 163, 184);
    doc.text(COMPANY_CONFIG.commercialIdentity.toUpperCase(), marginX, 136);

    // Corpo claro da capa
    let cy = 157;

    doc.setFillColor(110, 196, 20);
    doc.rect(marginX, cy - 4, 16, 1.3, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(3, 21, 46);
    const coverTitleLines = doc.splitTextToSize(
      s(draft.title || 'Proposta Técnica e Comercial'),
      contentW
    );
    doc.text(coverTitleLines, marginX, cy + 4);
    cy += 4 + coverTitleLines.length * 7.2;

    if (draft.subtitle.trim()) {
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(10);
      doc.setTextColor(75, 85, 99);
      const subLines = doc.splitTextToSize(s(draft.subtitle), contentW);
      doc.text(subLines, marginX, cy);
      cy += subLines.length * 5 + 3;
    } else {
      cy += 3;
    }

    // Card Proposta Nº + Emissão + Validade
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(203, 213, 225);
    doc.setLineWidth(0.35);
    doc.roundedRect(marginX, cy, contentW, 18, 2.5, 2.5, 'FD');
    doc.setFillColor(110, 196, 20);
    doc.rect(marginX, cy, 2.2, 18, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(75, 85, 99);
    doc.text('PROPOSTA Nº', marginX + 7, cy + 6);
    doc.text('DATA DE EMISSÃO', marginX + 72, cy + 6);
    doc.text('VALIDADE DA PROPOSTA', marginX + 128, cy + 6);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(3, 21, 46);
    doc.text(s(draft.proposalNumber), marginX + 7, cy + 13);
    doc.text(formatIsoDateBr(draft.issueDate), marginX + 72, cy + 13);
    doc.setTextColor(62, 154, 22);
    doc.text(formatIsoDateBr(draft.validUntil), marginX + 128, cy + 13);

    cy += 24;

    // Card Destinatário (Cliente)
    const clientMetaLines: string[] = [];
    if (draft.client.contactName.trim()) {
      clientMetaLines.push(`A/C / Responsável: ${draft.client.contactName.trim()}`);
    }
    if (draft.client.document.trim()) {
      clientMetaLines.push(`CPF / CNPJ: ${draft.client.document.trim()}`);
    }
    const contactLineParts: string[] = [];
    if (draft.client.phone.trim()) contactLineParts.push(`Tel/WhatsApp: ${draft.client.phone.trim()}`);
    if (draft.client.email.trim()) contactLineParts.push(`E-mail: ${draft.client.email.trim()}`);
    if (contactLineParts.length > 0) {
      clientMetaLines.push(contactLineParts.join('  •  '));
    }
    if (draft.client.address.trim()) {
      clientMetaLines.push(`Endereço / Obra: ${draft.client.address.trim()}`);
    }

    const wrappedMeta = doc.splitTextToSize(
      clientMetaLines.length > 0 ? clientMetaLines.join('\n') : 'Dados cadastrais detalhados na Seção 1.',
      contentW - 14
    );
    const clientCardH = Math.max(28, 17 + wrappedMeta.length * 4.5 + 4);

    doc.setFillColor(244, 247, 250);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, cy, contentW, clientCardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(10, 42, 94);
    doc.text('PREPARADO ESPECIALMENTE PARA', marginX + 6, cy + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(3, 21, 46);
    const clientNameLines = doc.splitTextToSize(
      s(draft.client.name.trim() || 'Cliente a Informar'),
      contentW - 12
    );
    doc.text(clientNameLines[0], marginX + 6, cy + 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(55, 65, 81);
    doc.text(wrappedMeta, marginX + 6, cy + 19);

    // Rodapé executivo da capa (#03152E)
    const coverFootY = pageH - 29;
    doc.setFillColor(3, 21, 46);
    doc.rect(0, coverFootY, pageW, 29, 'F');
    doc.setFillColor(110, 196, 20);
    doc.rect(0, coverFootY, pageW, 1.2, 'F');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(255, 255, 255);
    doc.text(COMPANY_CONFIG.commercialIdentity, marginX, coverFootY + 8.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(203, 213, 225);
    doc.text(COMPANY_CONFIG.contact.location, marginX, coverFootY + 14);

    const extraCorp = [draft.issuer.companyRegistration.trim(), draft.issuer.companyAddress.trim()]
      .filter(Boolean)
      .join(' • ');
    if (extraCorp) {
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(extraCorp, marginX, coverFootY + 19.5);
    }

    // Links clicáveis no rodapé da capa
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(122, 201, 24);
    const phoneTxt = COMPANY_CONFIG.contact.phoneDisplay;
    const emailTxt = COMPANY_CONFIG.contact.email;
    const siteTxt = 'walco.com.br';
    doc.text(phoneTxt, pageW - marginX, coverFootY + 8.5, { align: 'right' });
    doc.link(pageW - marginX - 38, coverFootY + 5, 38, 5, {
      url: `https://wa.me/${COMPANY_CONFIG.contact.whatsappDigits}`,
    });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(226, 232, 240);
    doc.text(emailTxt, pageW - marginX, coverFootY + 14, { align: 'right' });
    doc.link(pageW - marginX - 50, coverFootY + 10.5, 50, 5, {
      url: `mailto:${emailTxt}`,
    });

    doc.setTextColor(122, 201, 24);
    doc.text(siteTxt, pageW - marginX, coverFootY + 19.5, { align: 'right' });
    doc.link(pageW - marginX - 30, coverFootY + 16, 30, 5, {
      url: COMPANY_CONFIG.websiteUrl,
    });

    doc.addPage();
  }

  // ---------------------------------------------------------------------------
  // PÁGINAS INTERNAS — CABEÇALHO, SEÇÕES 1–10 E PAGINAÇÃO INTELIGENTE
  // ---------------------------------------------------------------------------
  const topStartY = 30;
  const maxContentY = pageH - 20;
  let y = topStartY;

  function drawInternalPageHeader(): void {
    // Barra superior Navy + Verde
    doc.setFillColor(3, 21, 46);
    doc.rect(0, 0, pageW * 0.72, 2.2, 'F');
    doc.setFillColor(110, 196, 20);
    doc.rect(pageW * 0.72, 0, pageW * 0.28, 2.2, 'F');

    if (logoLight) {
      const h = 11;
      const w = h * logoLight.ratio;
      doc.addImage(logoLight.dataUrl, 'PNG', marginX, 6.5, w, h, undefined, 'FAST');
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(3, 21, 46);
      doc.text('WALCO', marginX, 14);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(3, 21, 46);
    doc.text('PROPOSTA COMERCIAL', pageW - marginX, 11, { align: 'right' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(62, 154, 22);
    doc.text(
      `Nº ${s(draft.proposalNumber)} • Validade: ${formatIsoDateBr(draft.validUntil)}`,
      pageW - marginX,
      16,
      { align: 'right' }
    );

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.35);
    doc.line(marginX, 21, pageW - marginX, 21);
  }

  drawInternalPageHeader();

  // Se não há capa executiva, exibe título executivo compacto no topo da página 1
  if (!draft.options.includeCover) {
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(15);
    doc.setTextColor(3, 21, 46);
    const titleLines = doc.splitTextToSize(s(draft.title || 'Proposta Comercial'), contentW);
    doc.text(titleLines, marginX, y);
    y += titleLines.length * 6;

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(9.5);
    doc.setTextColor(62, 154, 22);
    doc.text(s(draft.subtitle || COMPANY_CONFIG.slogan), marginX, y);
    y += 7;
  }

  function ensureSpace(neededHeight: number): void {
    if (y + neededHeight > maxContentY) {
      doc.addPage();
      drawInternalPageHeader();
      y = topStartY;
    }
  }

  function drawSectionHeading(title: string): void {
    ensureSpace(14);
    doc.setFillColor(110, 196, 20);
    doc.rect(marginX, y - 3.6, 2.2, 4.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(3, 21, 46);
    doc.text(title, marginX + 4.8, y);
    y += 5.5;
  }

  function drawKeyValueTable(rows: Array<{ label: string; value: string }>): void {
    const labelColW = 50;
    const valueColW = contentW - labelColW;
    const lineH = 4.3;

    for (const row of rows) {
      const valueLines = doc.splitTextToSize(s(row.value || '—'), valueColW - 6);
      const labelLines = doc.splitTextToSize(s(row.label), labelColW - 5);
      const maxLines = Math.max(valueLines.length, labelLines.length, 1);
      const rowH = Math.max(7.2, maxLines * lineH + 3.2);

      ensureSpace(rowH);

      doc.setFillColor(244, 247, 250);
      doc.setDrawColor(214, 222, 232);
      doc.setLineWidth(0.25);
      doc.rect(marginX, y, labelColW, rowH, 'FD');

      doc.setFillColor(255, 255, 255);
      doc.rect(marginX + labelColW, y, valueColW, rowH, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(10, 42, 94);
      doc.text(labelLines, marginX + 3, y + 4.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(31, 41, 55);
      doc.text(valueLines, marginX + labelColW + 3, y + 4.8);

      y += rowH;
    }
    y += 5.5;
  }

  function drawParagraphBlock(text: string): void {
    const paragraphs = s(text)
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const p of paragraphs) {
      const lines = doc.splitTextToSize(p, contentW);
      const blockH = lines.length * 4.4 + 2.5;
      ensureSpace(blockH);
      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(31, 41, 55);
      doc.text(lines, marginX, y);
      y += lines.length * 4.4 + 2;
    }
    y += 3.5;
  }

  // ---------------------------------------------------------------------------
  // 1. IDENTIFICAÇÃO
  // ---------------------------------------------------------------------------
  drawSectionHeading('1. IDENTIFICAÇÃO');
  const idRows: Array<{ label: string; value: string }> = [
    { label: 'CLIENTE / EMPRESA', value: draft.client.name.trim() || 'A informar' },
    { label: 'RESPONSÁVEL', value: draft.client.contactName.trim() || 'A informar' },
  ];
  if (draft.client.document.trim()) {
    idRows.push({ label: 'CPF / CNPJ', value: draft.client.document.trim() });
  }
  const clientContactCombined = [draft.client.phone.trim(), draft.client.email.trim()]
    .filter(Boolean)
    .join('  •  ');
  if (clientContactCombined) {
    idRows.push({ label: 'CONTATO', value: clientContactCombined });
  }
  if (draft.client.address.trim()) {
    idRows.push({ label: 'ENDEREÇO / OBRA', value: draft.client.address.trim() });
  }
  idRows.push({
    label: 'EMISSÃO / VALIDADE',
    value: `Emitida em ${formatIsoDateBr(draft.issueDate)} • Válida até ${formatIsoDateBr(draft.validUntil)}`,
  });
  drawKeyValueTable(idRows);

  // ---------------------------------------------------------------------------
  // 2. APRESENTAÇÃO E OBJETIVO
  // ---------------------------------------------------------------------------
  drawSectionHeading('2. APRESENTAÇÃO E OBJETIVO');
  drawParagraphBlock(draft.presentationText);

  // ---------------------------------------------------------------------------
  // 3. ESCOPO DOS SERVIÇOS E PRODUTOS
  // ---------------------------------------------------------------------------
  drawSectionHeading('3. ESCOPO DOS SERVIÇOS E PRODUTOS');
  const scopeCols = [13, 72, 28, 69]; // Total = 182mm

  function drawScopeHeader(): void {
    doc.setFillColor(10, 42, 94);
    doc.rect(marginX, y, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    doc.text('ITEM', marginX + scopeCols[0] / 2, y + 5.2, { align: 'center' });
    doc.text('DESCRIÇÃO / ESPECIFICAÇÃO', marginX + scopeCols[0] + 2.5, y + 5.2);
    doc.text('UNID. / QTD.', marginX + scopeCols[0] + scopeCols[1] + scopeCols[2] / 2, y + 5.2, {
      align: 'center',
    });
    doc.text('OBSERVAÇÕES', marginX + scopeCols[0] + scopeCols[1] + scopeCols[2] + 2.5, y + 5.2);
    y += 8;
  }

  ensureSpace(18);
  drawScopeHeader();

  const scopeList = draft.scopeItems.length > 0 ? draft.scopeItems : [];
  scopeList.forEach((item, idx) => {
    const descLines = doc.splitTextToSize(s(item.description || 'Item técnico'), scopeCols[1] - 5);
    const noteLines = doc.splitTextToSize(s(item.notes || '—'), scopeCols[3] - 5);
    const qtyText = item.included
      ? 'Incluso'
      : `${s(item.quantity || '1')}${item.unit ? ` ${s(item.unit)}` : ''}`;
    const qtyLines = doc.splitTextToSize(qtyText, scopeCols[2] - 4);

    const maxLines = Math.max(descLines.length, noteLines.length, qtyLines.length, 1);
    const rowH = Math.max(7.8, maxLines * 4.1 + 3.4);

    if (y + rowH > maxContentY) {
      doc.addPage();
      drawInternalPageHeader();
      y = topStartY;
      drawScopeHeader();
    }

    const isEven = idx % 2 === 1;
    doc.setFillColor(isEven ? 248 : 255, isEven ? 250 : 255, isEven ? 252 : 255);
    doc.setDrawColor(214, 222, 232);
    doc.setLineWidth(0.22);
    doc.rect(marginX, y, contentW, rowH, 'FD');

    // Divisórias verticais sutis
    const x1 = marginX + scopeCols[0];
    const x2 = x1 + scopeCols[1];
    const x3 = x2 + scopeCols[2];
    doc.line(x1, y, x1, y + rowH);
    doc.line(x2, y, x2, y + rowH);
    doc.line(x3, y, x3, y + rowH);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(10, 42, 94);
    doc.text(String(idx + 1).padStart(2, '0'), marginX + scopeCols[0] / 2, y + 5, {
      align: 'center',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.4);
    doc.setTextColor(31, 41, 55);
    doc.text(descLines, x1 + 2.5, y + 4.9);

    if (item.included) {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(62, 154, 22);
    } else {
      doc.setFont('helvetica', 'bold');
      doc.setTextColor(3, 21, 46);
    }
    doc.text(qtyLines, x2 + scopeCols[2] / 2, y + 4.9, { align: 'center' });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(75, 85, 99);
    doc.text(noteLines, x3 + 2.5, y + 4.9);

    y += rowH;
  });

  y += 6;

  // ---------------------------------------------------------------------------
  // ANEXO OPCIONAL — ESTUDO TÉCNICO SOLAR FV
  // ---------------------------------------------------------------------------
  if (draft.options.includeSolarAttachment && draft.solarAttachment) {
    const att = draft.solarAttachment;
    const calc = calculateSolarEstimate({
      dcPowerKwp: att.dcPowerKwp,
      acPowerKw: att.acPowerKw,
      hsp: att.hsp,
      prPercent: att.prPercent,
      tariffBrl: att.tariffBrl,
    });
    const chartImg = renderSeasonalityChartDataUrl(calc.monthlySeries, att.monthlyKwh);

    ensureSpace(88);
    drawSectionHeading('ANEXO TÉCNICO — ESTIMATIVA DE GERAÇÃO SOLAR FOTOVOLTAICA');

    const kpiW = (contentW - 6) / 3;
    const kpiData = [
      {
        label: 'POTÊNCIA DO SISTEMA',
        value: `${att.dcPowerKwp.toFixed(2).replace('.', ',')} kWp`,
        sub: `Inversor ${att.acPowerKw.toFixed(2).replace('.', ',')} kW • ${att.cityLabel}`,
      },
      {
        label: 'ESTIMATIVA DE GERAÇÃO',
        value: `${Math.round(att.monthlyKwh).toLocaleString('pt-BR')} kWh/mês`,
        sub: `Estimativa anual: ${Math.round(att.annualKwh).toLocaleString('pt-BR')} kWh/ano`,
      },
      {
        label: 'ESTIMATIVA DE ECONOMIA',
        value: formatCurrencyBrl(att.monthlySavingsBrl) + '/mês',
        sub: `Estimativa anual: ${formatCurrencyBrl(att.annualSavingsBrl)}/ano`,
      },
    ];

    kpiData.forEach((card, i) => {
      const cx = marginX + i * (kpiW + 3);
      doc.setFillColor(i === 0 ? 5 : 244, i === 0 ? 28 : 247, i === 0 ? 61 : 250);
      doc.setDrawColor(214, 222, 232);
      doc.roundedRect(cx, y, kpiW, 20, 2, 2, 'FD');

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7);
      doc.setTextColor(i === 0 ? 122 : 10, i === 0 ? 201 : 42, i === 0 ? 24 : 94);
      doc.text(card.label, cx + 3.5, y + 5.5);

      doc.setFontSize(10.5);
      doc.setTextColor(i === 0 ? 255 : 3, i === 0 ? 255 : 21, i === 0 ? 255 : 46);
      doc.text(card.value, cx + 3.5, y + 11.8);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(6.8);
      doc.setTextColor(i === 0 ? 203 : 75, i === 0 ? 213 : 85, i === 0 ? 225 : 99);
      const subLines = doc.splitTextToSize(card.sub, kpiW - 7);
      doc.text(subLines[0], cx + 3.5, y + 17);
    });

    y += 23;

    if (chartImg) {
      const chartH = 44;
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, y, contentW, chartH + 4, 2, 2, 'S');
      doc.addImage(chartImg, 'PNG', marginX + 2, y + 2, contentW - 4, chartH, undefined, 'FAST');
      y += chartH + 6.5;
    }

    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(
      `Nota técnica: Estimativas de geração e economia calculadas para HSP ${att.hsp.toFixed(2).replace('.', ',')} kWh/m²/dia, PR ${att.prPercent.toFixed(1).replace('.', ',')}% e tarifa ref. ${formatCurrencyBrl(att.tariffBrl)}/kWh (${att.regulatoryClass === 'microgeracao' ? 'Microgeração' : 'Minigeração'} - Lei 14.300).`,
      marginX,
      y,
      { maxWidth: contentW }
    );
    y += 9;
  }

  // ---------------------------------------------------------------------------
  // 4. PRAZO E CONDIÇÕES DE EXECUÇÃO
  // ---------------------------------------------------------------------------
  drawSectionHeading('4. PRAZO E CONDIÇÕES DE EXECUÇÃO');
  drawKeyValueTable([
    { label: 'PRAZO ESTIMADO', value: draft.execution.estimatedTerm },
    { label: 'INÍCIO PREVISTO', value: draft.execution.expectedStart },
    {
      label: 'LOCAL',
      value: draft.execution.siteLocation.trim() || draft.client.address.trim() || 'A definir',
    },
    { label: 'VALIDADE DA PROPOSTA', value: formatIsoDateBr(draft.validUntil) },
    { label: 'CONDIÇÕES', value: draft.execution.conditions },
  ]);

  // ---------------------------------------------------------------------------
  // METODOLOGIA DE ATENDIMENTO WALCO (Opcional)
  // ---------------------------------------------------------------------------
  if (draft.options.includeMethodology) {
    ensureSpace(58);
    drawSectionHeading('METODOLOGIA DE EXECUÇÃO WALCO');
    for (const st of WALCO_METHODOLOGY_STEPS) {
      const descLines = doc.splitTextToSize(st.description, contentW - 18);
      const stepH = Math.max(10.5, 4.5 + descLines.length * 4 + 2);
      ensureSpace(stepH);

      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, y, contentW, stepH, 1.8, 1.8, 'FD');

      doc.setFillColor(5, 28, 61);
      doc.roundedRect(marginX + 2.5, y + 2.2, 8.5, 6.2, 1.5, 1.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8);
      doc.setTextColor(122, 201, 24);
      doc.text(st.step, marginX + 6.75, y + 6.5, { align: 'center' });

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(8.8);
      doc.setTextColor(3, 21, 46);
      doc.text(st.title, marginX + 14, y + 5.6);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8);
      doc.setTextColor(75, 85, 99);
      doc.text(descLines, marginX + 14, y + 9.8);

      y += stepH + 2;
    }
    y += 4;
  }

  // ---------------------------------------------------------------------------
  // CONDIÇÕES COMERCIAIS + 5. INVESTIMENTO
  // ---------------------------------------------------------------------------
  ensureSpace(34);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(13.5);
  doc.setTextColor(3, 21, 46);
  doc.text('CONDIÇÕES COMERCIAIS', marginX, y);
  y += 2;
  doc.setFillColor(110, 196, 20);
  doc.rect(marginX, y, 36, 0.9, 'F');
  y += 6.5;

  drawSectionHeading('5. INVESTIMENTO');

  const isItemized = draft.pricingMode === 'itemized';
  const invCols = isItemized ? [13, 89, 24, 28, 28] : [14, 114, 20, 34];

  function drawInvHeader(): void {
    doc.setFillColor(10, 42, 94);
    doc.rect(marginX, y, contentW, 8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.8);
    doc.setTextColor(255, 255, 255);
    doc.text('ITEM', marginX + invCols[0] / 2, y + 5.2, { align: 'center' });
    doc.text('DESCRIÇÃO', marginX + invCols[0] + 2.5, y + 5.2);
    doc.text('QTD.', marginX + invCols[0] + invCols[1] + invCols[2] / 2, y + 5.2, { align: 'center' });

    if (isItemized) {
      doc.text(
        'UNIT. (R$)',
        marginX + invCols[0] + invCols[1] + invCols[2] + invCols[3] - 2.5,
        y + 5.2,
        { align: 'right' }
      );
      doc.text('SUBTOTAL (R$)', marginX + contentW - 2.5, y + 5.2, { align: 'right' });
    } else {
      doc.text('VALOR (R$)', marginX + contentW - 2.5, y + 5.2, { align: 'right' });
    }
    y += 8;
  }

  ensureSpace(16);
  drawInvHeader();

  totals.pricedRows.forEach((row, idx) => {
    const descLines = doc.splitTextToSize(s(row.description), invCols[1] - 5);
    const qtyLines = doc.splitTextToSize(s(row.quantity), invCols[2] - 3);
    const rowH = Math.max(7.6, Math.max(descLines.length, qtyLines.length, 1) * 4.1 + 3.2);

    if (y + rowH > maxContentY) {
      doc.addPage();
      drawInternalPageHeader();
      y = topStartY;
      drawInvHeader();
    }

    const isEven = idx % 2 === 1;
    doc.setFillColor(isEven ? 248 : 255, isEven ? 250 : 255, isEven ? 252 : 255);
    doc.setDrawColor(214, 222, 232);
    doc.setLineWidth(0.22);
    doc.rect(marginX, y, contentW, rowH, 'FD');

    let cx = marginX + invCols[0];
    doc.line(cx, y, cx, y + rowH);
    cx += invCols[1];
    doc.line(cx, y, cx, y + rowH);
    cx += invCols[2];
    doc.line(cx, y, cx, y + rowH);
    if (isItemized) {
      cx += invCols[3];
      doc.line(cx, y, cx, y + rowH);
    }

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.2);
    doc.setTextColor(10, 42, 94);
    doc.text(String(idx + 1).padStart(2, '0'), marginX + invCols[0] / 2, y + 4.9, {
      align: 'center',
    });

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(31, 41, 55);
    doc.text(descLines, marginX + invCols[0] + 2.5, y + 4.9);

    const isIncluded = row.quantity === 'Incluso';
    doc.setFont('helvetica', isIncluded ? 'bold' : 'normal');
    if (isIncluded) {
      doc.setTextColor(62, 154, 22);
    } else {
      doc.setTextColor(31, 41, 55);
    }
    doc.text(qtyLines, marginX + invCols[0] + invCols[1] + invCols[2] / 2, y + 4.9, {
      align: 'center',
    });

    if (isItemized) {
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(75, 85, 99);
      doc.text(
        isIncluded ? '—' : formatCurrencyBrl(row.unitPriceBrl ?? 0),
        marginX + invCols[0] + invCols[1] + invCols[2] + invCols[3] - 2.5,
        y + 4.9,
        { align: 'right' }
      );
    }

    doc.setFont('helvetica', 'bold');
    if (isIncluded) {
      doc.setTextColor(62, 154, 22);
    } else {
      doc.setTextColor(3, 21, 46);
    }
    doc.text(
      isIncluded ? 'Incluso' : formatCurrencyBrl(row.valueBrl),
      marginX + contentW - 2.5,
      y + 4.9,
      { align: 'right' }
    );

    y += rowH;
  });

  // Linha de Subtotal + Desconto (quando houver desconto)
  if (totals.discountBrl > 0) {
    ensureSpace(15);
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(214, 222, 232);
    doc.rect(marginX, y, contentW, 7.2, 'FD');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(75, 85, 99);
    doc.text('SUBTOTAL', marginX + 3, y + 4.8);
    doc.text(formatCurrencyBrl(totals.subtotalBrl), marginX + contentW - 2.5, y + 4.8, {
      align: 'right',
    });
    y += 7.2;

    doc.setFillColor(254, 249, 195);
    doc.setDrawColor(214, 222, 232);
    doc.rect(marginX, y, contentW, 7.2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8.5);
    doc.setTextColor(120, 53, 15);
    doc.text('DESCONTO COMERCIAL', marginX + 3, y + 4.8);
    doc.text(`- ${formatCurrencyBrl(totals.discountBrl)}`, marginX + contentW - 2.5, y + 4.8, {
      align: 'right',
    });
    y += 7.2;
  }

  // Barra destacada do Valor Total (igual inspiração verde/navy)
  const wordsText = draft.options.showAmountInWords
    ? `(${numberToBrlWords(totals.totalBrl)})`
    : '';
  const wordsLines = wordsText ? doc.splitTextToSize(wordsText, contentW - 6) : [];
  const totalBoxH = wordsLines.length > 0 ? 11 + wordsLines.length * 3.8 : 10.5;

  ensureSpace(totalBoxH + 4);
  doc.setFillColor(236, 248, 225);
  doc.setDrawColor(110, 196, 20);
  doc.setLineWidth(0.5);
  doc.rect(marginX, y, contentW, totalBoxH, 'FD');

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(3, 21, 46);
  doc.text('VALOR TOTAL DA PROPOSTA', marginX + 3.5, y + 6.8);

  doc.setFontSize(12);
  doc.setTextColor(3, 21, 46);
  doc.text(formatCurrencyBrl(totals.totalBrl), marginX + contentW - 3.5, y + 7, {
    align: 'right',
  });

  if (wordsLines.length > 0) {
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(8);
    doc.setTextColor(62, 154, 22);
    doc.text(wordsLines, marginX + 3.5, y + 11.4);
  }

  y += totalBoxH + 7;

  // ---------------------------------------------------------------------------
  // 6. FORMA DE PAGAMENTO
  // ---------------------------------------------------------------------------
  drawSectionHeading('6. FORMA DE PAGAMENTO');
  const paymentRows: Array<{ label: string; value: string }> = [
    { label: 'CONDIÇÃO', value: draft.payment.condition },
    { label: 'DADOS DE COBRANÇA', value: draft.payment.billingInfo },
  ];
  if (draft.payment.showFinancingNote) {
    paymentRows.push({
      label: 'FINANCIAMENTO',
      value:
        'Compatível com linhas de crédito solar/empresarial (Banco do Brasil, Caixa, BNDES/FINAME e bancos parceiros), sujeito à análise cadastral.',
    });
  }
  drawKeyValueTable(paymentRows);

  // ---------------------------------------------------------------------------
  // 7. GARANTIA
  // ---------------------------------------------------------------------------
  drawSectionHeading('7. GARANTIA');
  drawParagraphBlock(draft.warrantyText);

  // ---------------------------------------------------------------------------
  // 8. RESPONSABILIDADES E EXCLUSÕES
  // ---------------------------------------------------------------------------
  drawSectionHeading('8. RESPONSABILIDADES E EXCLUSÕES');
  const respBullets: Array<{ prefix: string; text: string }> = [
    { prefix: 'A WALCO:', text: draft.responsibilities.walco },
    { prefix: 'O CLIENTE:', text: draft.responsibilities.client },
    { prefix: 'NÃO ESTÃO INCLUSOS:', text: draft.responsibilities.exclusions },
  ];
  for (const b of respBullets) {
    const full = `${b.prefix} ${s(b.text).trim()}`;
    const lines = doc.splitTextToSize(full, contentW - 6);
    const h = lines.length * 4.3 + 2.2;
    ensureSpace(h);

    doc.setFillColor(110, 196, 20);
    doc.circle(marginX + 1.8, y - 1.1, 0.9, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(31, 41, 55);
    doc.text(lines, marginX + 5, y);
    y += h;
  }
  y += 4;

  // ---------------------------------------------------------------------------
  // 9. OBSERVAÇÕES E CONDIÇÕES GERAIS
  // ---------------------------------------------------------------------------
  drawSectionHeading('9. OBSERVAÇÕES E CONDIÇÕES GERAIS');
  drawParagraphBlock(draft.generalNotesText);

  // ---------------------------------------------------------------------------
  // 10. ACEITE DA PROPOSTA (mantido íntegro na mesma página)
  // ---------------------------------------------------------------------------
  ensureSpace(64);
  drawSectionHeading('10. ACEITE DA PROPOSTA');

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(31, 41, 55);
  const acceptLines = doc.splitTextToSize(
    'Ao assinar abaixo, o cliente declara estar de acordo com o escopo, valores, prazos e condições apresentados nesta proposta.',
    contentW
  );
  doc.text(acceptLines, marginX, y);
  y += acceptLines.length * 4.4 + 14;

  // Linhas de assinatura lado a lado
  const sigW = 82;
  const rightSigX = pageW - marginX - sigW;

  doc.setDrawColor(100, 116, 139);
  doc.setLineWidth(0.35);
  doc.line(marginX, y, marginX + sigW, y);
  doc.line(rightSigX, y, rightSigX + sigW, y);

  y += 4.5;
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(8.5);
  doc.setTextColor(10, 42, 94);
  doc.text(COMPANY_CONFIG.commercialIdentity.toUpperCase(), marginX, y);
  doc.text(
    s(draft.client.name.trim() || 'CLIENTE / CONTRATANTE').toUpperCase(),
    rightSigX,
    y,
    { maxWidth: sigW }
  );

  y += 4.4;
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(8.2);
  doc.setTextColor(55, 65, 81);
  const issuerLabel = [
    draft.issuer.name.trim() || COMPANY_CONFIG.brandName,
    draft.issuer.registration.trim(),
  ]
    .filter(Boolean)
    .join(' • ');
  doc.text(`${issuerLabel} | Data: ___/___/_____`, marginX, y, { maxWidth: sigW });

  const clientSigSub = draft.client.contactName.trim()
    ? `${draft.client.contactName.trim()} | Data: ___/___/_____`
    : 'Assinatura / Responsável | Data: ___/___/_____';
  doc.text(clientSigSub, rightSigX, y, { maxWidth: sigW });

  if (draft.issuer.roleTitle.trim()) {
    y += 4;
    doc.setFontSize(7.5);
    doc.setTextColor(100, 116, 139);
    doc.text(draft.issuer.roleTitle.trim(), marginX, y);
  }

  y += 11;
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(9.5);
  doc.setTextColor(62, 154, 22);
  doc.text(
    s(draft.closingMessage.trim() || 'Obrigado pela oportunidade. Será um prazer atender a sua empresa.'),
    marginX,
    y,
    { maxWidth: contentW }
  );

  // ---------------------------------------------------------------------------
  // RODAPÉ EM TODAS AS PÁGINAS INTERNAS
  // ---------------------------------------------------------------------------
  const totalPages = doc.getNumberOfPages();
  for (let p = firstContentPage; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, pageH - 14.5, pageW - marginX, pageH - 14.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(10, 42, 94);
    doc.text(`${COMPANY_CONFIG.commercialIdentity.toUpperCase()} | PROPOSTA COMERCIAL`, marginX, pageH - 10);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(62, 154, 22);
    doc.text('walco.com.br', pageW / 2 - 10, pageH - 10);
    doc.link(pageW / 2 - 10, pageH - 13, 20, 4.5, { url: COMPANY_CONFIG.websiteUrl });

    doc.setTextColor(100, 116, 139);
    doc.text(COMPANY_CONFIG.contact.phoneDisplay, pageW / 2 + 14, pageH - 10);
    doc.link(pageW / 2 + 14, pageH - 13, 26, 4.5, {
      url: `https://wa.me/${COMPANY_CONFIG.contact.whatsappDigits}`,
    });

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 10, { align: 'right' });
  }

  const clientSlug = draft.client.name.trim() || 'Cliente';
  const fileName = `${sanitizeFilename(draft.proposalNumber)}_${sanitizeFilename(clientSlug)}.pdf`;
  doc.save(fileName);
  return fileName;
}
