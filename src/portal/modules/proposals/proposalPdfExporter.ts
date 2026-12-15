import { jsPDF } from 'jspdf';
import { COMPANY_CONFIG } from '../../../config/company';
import { SOLAR_ORIENTATIONS } from '../solar-calculator/solarCities';
import {
  calculateSolarEstimate,
  formatEquipmentSummary,
} from '../solar-calculator/solarMath';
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
  options?: {
    maxWidth?: number;
    format?: 'png' | 'jpeg';
    quality?: number;
    cropAspectRatio?: number;
    bottomFadeNavy?: boolean;
  }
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

  /**
   * Card unificado "PREPARADO ESPECIALMENTE PARA" (usado na Capa e, quando sem capa, no topo da Pág. 1).
   */
  function drawPreparedForCard(startY: number, includeMetaDates: boolean): number {
    const metaEntries: string[] = [];
    if (draft.client.contactName.trim()) {
      metaEntries.push(`A/C / Responsável: ${draft.client.contactName.trim()}`);
    }
    if (draft.client.document.trim()) {
      metaEntries.push(`CPF / CNPJ: ${draft.client.document.trim()}`);
    }
    const contactLineParts: string[] = [];
    if (draft.client.phone.trim()) contactLineParts.push(`Tel/WhatsApp: ${draft.client.phone.trim()}`);
    if (draft.client.email.trim()) contactLineParts.push(`E-mail: ${draft.client.email.trim()}`);
    if (contactLineParts.length > 0) {
      metaEntries.push(contactLineParts.join('  •  '));
    }
    if (draft.client.address.trim()) {
      metaEntries.push(`Endereço / Obra: ${draft.client.address.trim()}`);
    }
    if (includeMetaDates) {
      metaEntries.push(
        `Proposta Nº ${s(draft.proposalNumber)}  •  Emissão: ${formatIsoDateBr(draft.issueDate)}  •  Validade: ${formatIsoDateBr(draft.validUntil)}`
      );
    }

    const wrappedEntries = (
      metaEntries.length > 0 ? metaEntries : ['Dados do cliente não informados.']
    ).map((entry) => doc.splitTextToSize(entry, contentW - 14) as string[]);

    const innerLineH = 4.3;
    const entryGap = 1.6;
    const totalMetaH = wrappedEntries.reduce(
      (acc, lines, idx) => acc + lines.length * innerLineH + (idx > 0 ? entryGap : 0),
      0
    );
    const clientCardH = Math.max(30, 20.5 + totalMetaH + 3.5);

    doc.setFillColor(244, 247, 250);
    doc.setDrawColor(214, 222, 232);
    doc.setLineWidth(0.3);
    doc.roundedRect(marginX, startY, contentW, clientCardH, 2.5, 2.5, 'FD');

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.5);
    doc.setTextColor(10, 42, 94);
    doc.text('PREPARADO ESPECIALMENTE PARA', marginX + 6, startY + 6.5);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(3, 21, 46);
    const clientNameLines = doc.splitTextToSize(
      s(draft.client.name.trim() || 'Cliente a Informar'),
      contentW - 12
    );
    doc.text(clientNameLines[0], marginX + 6, startY + 13.5);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(55, 65, 81);
    let metaY = startY + 20.5;
    wrappedEntries.forEach((lines) => {
      doc.text(lines, marginX + 6, metaY);
      metaY += lines.length * innerLineH + entryGap;
    });

    return startY + clientCardH;
  }

  // ---------------------------------------------------------------------------
  // CAPA EXECUTIVA MODERNA (Opcional, ativa por padrão)
  // ---------------------------------------------------------------------------
  if (draft.options.includeCover) {
    doc.setFillColor(255, 255, 255);
    doc.rect(0, 0, pageW, pageH, 'F');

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
    doc.text(PROPOSAL_CATEGORY_LABELS[draft.category], pageW - marginX - 33, 125.5, {
      align: 'center',
      maxWidth: 72,
    });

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

    // Card unificado do cliente na capa (sem redundância nas páginas internas)
    drawPreparedForCard(cy, false);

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
  // PÁGINAS INTERNAS — CABEÇALHO, SEÇÕES 1–9 + ANEXO ESTRATÉGICO
  // ---------------------------------------------------------------------------
  const topStartY = 30;
  const maxContentY = pageH - 20;
  let y = topStartY;

  function drawInternalPageHeader(): void {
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

  // Sem capa executiva: título compacto + card unificado "PREPARADO ESPECIALMENTE PARA"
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
    y += 5;

    y = drawPreparedForCard(y, true) + 7;
  }

  function ensureSpace(neededHeight: number): void {
    if (y + neededHeight > maxContentY) {
      doc.addPage();
      drawInternalPageHeader();
      y = topStartY;
    }
  }

  // Cabeçalho editorial limpo (sem retângulo vertical verde antes do número)
  function drawSectionHeading(title: string): void {
    ensureSpace(14);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(3, 21, 46);
    doc.text(title, marginX, y);

    doc.setDrawColor(226, 232, 240);
    doc.setLineWidth(0.3);
    doc.line(marginX, y + 1.8, pageW - marginX, y + 1.8);
    y += 6.8;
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

  // Parágrafo justificado com recuo de primeira linha (sem afetar listas com marcadores)
  function drawJustifiedIndentedParagraph(
    paragraph: string,
    startX = marginX,
    maxW = contentW,
    fontSize = 9,
    lineH = 4.4,
    indentMm = 10
  ): void {
    const words = s(paragraph).trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(31, 41, 55);

    const firstLineMaxW = Math.max(20, maxW - indentMm);
    let line1Count = 1;
    for (let i = 2; i <= words.length; i++) {
      const candidate = words.slice(0, i).join(' ');
      if (doc.getTextWidth(candidate) <= firstLineMaxW) {
        line1Count = i;
      } else {
        break;
      }
    }

    const line1Words = words.slice(0, line1Count);
    const remainingText = words.slice(line1Count).join(' ');
    const restLines = remainingText ? (doc.splitTextToSize(remainingText, maxW) as string[]) : [];
    const totalLines = 1 + restLines.length;

    ensureSpace(totalLines * lineH + 2.6);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(fontSize);
    doc.setTextColor(31, 41, 55);

    if (!remainingText || line1Words.length === 1) {
      doc.text(line1Words.join(' '), startX + indentMm, y);
    } else {
      const totalWordsW = line1Words.reduce((sum, w) => sum + doc.getTextWidth(w), 0);
      const gapW = (firstLineMaxW - totalWordsW) / (line1Words.length - 1);
      let wx = startX + indentMm;
      for (const word of line1Words) {
        doc.text(word, wx, y);
        wx += doc.getTextWidth(word) + gapW;
      }
    }

    if (remainingText) {
      doc.text(remainingText, startX, y + lineH, { align: 'justify', maxWidth: maxW });
    }

    y += totalLines * lineH + 2.4;
  }

  // Bloco de parágrafos com alinhamento JUSTIFICADO e recuo de primeira linha
  function drawJustifiedParagraphBlock(
    text: string,
    startX = marginX,
    maxW = contentW,
    fontSize = 9,
    lineH = 4.4
  ): void {
    const paragraphs = s(text)
      .split(/\n+/)
      .map((p) => p.trim())
      .filter(Boolean);

    for (const p of paragraphs) {
      drawJustifiedIndentedParagraph(p, startX, maxW, fontSize, lineH, 10);
    }
    y += 3.2;
  }

  // ---------------------------------------------------------------------------
  // 1. APRESENTAÇÃO E OBJETIVO (unificada após remoção da Seção Identificação redundante)
  // ---------------------------------------------------------------------------
  drawSectionHeading('1. APRESENTAÇÃO E OBJETIVO');
  drawJustifiedParagraphBlock(draft.presentationText);

  // ---------------------------------------------------------------------------
  // 2. ESCOPO DOS SERVIÇOS E PRODUTOS
  // ---------------------------------------------------------------------------
  drawSectionHeading('2. ESCOPO DOS SERVIÇOS E PRODUTOS');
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
  // 3. PRAZO E CONDIÇÕES DE EXECUÇÃO
  // ---------------------------------------------------------------------------
  drawSectionHeading('3. PRAZO E CONDIÇÕES DE EXECUÇÃO');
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
  // CONDIÇÕES COMERCIAIS + 4. INVESTIMENTO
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

  drawSectionHeading('4. INVESTIMENTO');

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
  // 5. FORMA DE PAGAMENTO
  // ---------------------------------------------------------------------------
  drawSectionHeading('5. FORMA DE PAGAMENTO');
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
  // 6. GARANTIA
  // ---------------------------------------------------------------------------
  drawSectionHeading('6. GARANTIA');
  drawJustifiedParagraphBlock(draft.warrantyText);

  // ---------------------------------------------------------------------------
  // 7. RESPONSABILIDADES E EXCLUSÕES
  // ---------------------------------------------------------------------------
  drawSectionHeading('7. RESPONSABILIDADES E EXCLUSÕES');
  const respBullets: Array<{ prefix: string; text: string }> = [
    { prefix: 'A WALCO:', text: draft.responsibilities.walco },
    { prefix: 'O CLIENTE:', text: draft.responsibilities.client },
    { prefix: 'NÃO ESTÃO INCLUSOS:', text: draft.responsibilities.exclusions },
  ];
  for (const b of respBullets) {
    const full = `${b.prefix} ${s(b.text).trim()}`;
    const lines = doc.splitTextToSize(full, contentW - 6);
    const h = lines.length * 4.3 + 2.4;
    ensureSpace(h);

    doc.setFillColor(110, 196, 20);
    doc.circle(marginX + 1.8, y - 1.1, 0.9, 'F');
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.8);
    doc.setTextColor(31, 41, 55);
    doc.text(full, marginX + 5, y, { align: 'justify', maxWidth: contentW - 6 });
    y += h;
  }
  y += 4;

  // ---------------------------------------------------------------------------
  // 8. OBSERVAÇÕES E CONDIÇÕES GERAIS
  // ---------------------------------------------------------------------------
  drawSectionHeading('8. OBSERVAÇÕES E CONDIÇÕES GERAIS');
  drawJustifiedParagraphBlock(draft.generalNotesText);

  // ---------------------------------------------------------------------------
  // 9. ACEITE DA PROPOSTA (mantido íntegro na mesma página)
  // ---------------------------------------------------------------------------
  ensureSpace(66);
  drawSectionHeading('9. ACEITE DA PROPOSTA');

  const acceptTxt =
    'Ao assinar abaixo, o cliente declara estar de acordo com o escopo técnico, valores, prazos e condições gerais apresentados nesta proposta comercial.';
  drawJustifiedIndentedParagraph(acceptTxt, marginX, contentW, 9, 4.4, 10);
  y += 12;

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
  // ANEXO TÉCNICO COMPLETO — ÚLTIMA PÁGINA EXCLUSIVA (espelhando Calculadora FV)
  // ---------------------------------------------------------------------------
  if (draft.options.includeSolarAttachment && draft.solarAttachment) {
    const att = draft.solarAttachment;
    const calc = calculateSolarEstimate({
      dcPowerKwp: att.dcPowerKwp,
      acPowerKw: att.acPowerKw,
      hsp: att.hsp,
      prPercent: att.prPercent,
      tariffBrl: att.tariffBrl,
      cityKey: att.cityKey,
      orientation: att.orientation,
      tiltDegrees: att.tiltDegrees,
    });
    const chartImg = renderSeasonalityChartDataUrl(calc.monthlySeries, calc.monthlyKwh);
    const fmtInt = (v: number) => Math.round(v).toLocaleString('pt-BR');
    const fmtDec = (v: number, dec = 2) =>
      new Intl.NumberFormat('pt-BR', {
        minimumFractionDigits: dec,
        maximumFractionDigits: dec,
      }).format(v);

    doc.addPage();
    drawInternalPageHeader();
    y = topStartY;

    drawSectionHeading('ANEXO TÉCNICO — ESTIMATIVA DE GERAÇÃO SOLAR FOTOVOLTAICA');

    // Cabeçalho técnico do projeto + Badge regulatório Lei 14.300
    const isMicro = calc.regulatoryClass === 'microgeracao';
    doc.setFillColor(isMicro ? 236 : 254, isMicro ? 253 : 243, isMicro ? 245 : 199);
    doc.setDrawColor(isMicro ? 16 : 245, isMicro ? 185 : 158, isMicro ? 129 : 11);
    doc.roundedRect(pageW - marginX - 58, y - 1, 58, 7, 2, 2, 'FD');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.4);
    doc.setTextColor(isMicro ? 6 : 146, isMicro ? 95 : 64, isMicro ? 70 : 14);
    doc.text(`Lei 14.300: ${calc.regulatoryLabel}`, pageW - marginX - 29, y + 3.6, {
      align: 'center',
    });

    const orientLabel =
      SOLAR_ORIENTATIONS.find((o) => o.key === att.orientation)?.label ?? 'Norte (0°)';
    const tiltInfo = att.tiltDegrees !== undefined ? `${att.tiltDegrees}°` : '15°';
    const dataSourceInfo = att.dataSourceLabel || calc.dataSourceLabel;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.5);
    doc.setTextColor(5, 28, 61);
    const attTitleLines = doc.splitTextToSize(
      att.projectName || 'Estudo Técnico de Geração Fotovoltaica',
      contentW - 64
    );
    doc.text(attTitleLines[0], marginX, y + 2.8);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(75, 85, 99);
    doc.text(
      `${att.cityLabel} (HSP ${fmtDec(att.hsp, 2)}) • ${orientLabel} • Inclinação ${tiltInfo}`,
      marginX,
      y + 7.4,
      { maxWidth: contentW - 64 }
    );
    y += 11.5;

    // 4 Cards KPI (2x2) completos
    const cardGap = 4;
    const cardW = (contentW - cardGap) / 2;
    const cardH = 20;

    // Card 1: Geração Média Mensal (Walco Navy)
    doc.setFillColor(3, 21, 46);
    doc.roundedRect(marginX, y, cardW, cardH, 2.2, 2.2, 'F');
    doc.setTextColor(140, 224, 0);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('ESTIMATIVA DE GERAÇÃO MÉDIA MENSAL', marginX + 4, y + 5.2);
    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13.5);
    doc.text(`${fmtInt(calc.monthlyKwh)} kWh/mês`, marginX + 4, y + 12.2);
    doc.setTextColor(203, 213, 225);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(
      `PR Líquido: ${fmtDec(calc.netPrPercent, 2)}% (Base ${fmtDec(att.prPercent, 1)}% - ${fmtDec(calc.clippingLossPercent, 1)}% clipping)`,
      marginX + 4,
      y + 17.3
    );

    // Card 2: Geração Diária e Anual
    const c2x = marginX + cardW + cardGap;
    doc.setFillColor(244, 247, 250);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(c2x, y, cardW, cardH, 2.2, 2.2, 'FD');
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('ESTIMATIVA DE GERAÇÃO DIÁRIA E ANUAL', c2x + 4, y + 5.2);
    doc.setTextColor(5, 28, 61);
    doc.setFontSize(13);
    doc.text(`${fmtDec(calc.dailyKwh, 1)} kWh/dia`, c2x + 4, y + 12.2);
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(
      `Estimativa Anual (365 dias): ${fmtInt(calc.annualKwh)} kWh/ano`,
      c2x + 4,
      y + 17.3
    );

    // Card 3: Overload CC/CA
    const row2y = y + cardH + 3.5;
    doc.setFillColor(244, 247, 250);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(marginX, row2y, cardW, cardH, 2.2, 2.2, 'FD');
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text(`OVERLOAD CC/CA • ${calc.overloadStatusLabel.toUpperCase()}`, marginX + 4, row2y + 5.2);
    doc.setTextColor(
      calc.highOverloadAlert ? 190 : 5,
      calc.highOverloadAlert ? 18 : 28,
      calc.highOverloadAlert ? 60 : 61
    );
    doc.setFontSize(13);
    doc.text(`${fmtDec(calc.overloadPercent, 1)}%`, marginX + 4, row2y + 12.2);
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.2);
    doc.text(
      `CC: ${fmtDec(att.dcPowerKwp, 2)} kWp  |  CA: ${fmtDec(att.acPowerKw, 2)} kW  |  Clipping: ${fmtDec(calc.clippingLossPercent, 1)}%`,
      marginX + 4,
      row2y + 17.3
    );

    // Card 4: Economia Financeira Estimada
    doc.setFillColor(244, 247, 250);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(c2x, row2y, cardW, cardH, 2.2, 2.2, 'FD');
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.text('ESTIMATIVA DE ECONOMIA FINANCEIRA', c2x + 4, row2y + 5.2);
    doc.setTextColor(4, 120, 87);
    doc.setFontSize(13);
    doc.text(`${formatCurrencyBrl(calc.monthlySavingsBrl)}/mês`, c2x + 4, row2y + 12.2);
    doc.setTextColor(75, 85, 99);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.4);
    doc.text(
      `Tarifa ${formatCurrencyBrl(att.tariffBrl)}/kWh  |  Est. Anual: ${formatCurrencyBrl(calc.annualSavingsBrl)}`,
      c2x + 4,
      row2y + 17.3
    );

    y = row2y + cardH + 4;

    // Faixa de Equipamentos Especificados (quando disponível)
    const equipmentStr = formatEquipmentSummary({
      modulePowerWp: att.modulePowerWp,
      moduleQuantity: att.moduleQuantity,
      inverterUnitKw: att.inverterUnitKw,
      inverterQuantity: att.inverterQuantity,
    });
    if (equipmentStr) {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(203, 213, 225);
      doc.roundedRect(marginX, y, contentW, 8.2, 1.8, 1.8, 'FD');
      doc.setTextColor(5, 28, 61);
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.6);
      doc.text('Equipamentos Especificados:', marginX + 3.5, y + 5.3);
      doc.setFont('helvetica', 'normal');
      doc.setTextColor(51, 65, 85);
      doc.text(equipmentStr, marginX + 44, y + 5.3, { maxWidth: contentW - 47 });
      y += 11.2;
    }

    // Gráfico de Sazonalidade Mensal em alta resolução
    doc.setTextColor(5, 28, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.8);
    doc.text('Estimativa de Sazonalidade Mensal (Jan a Dez)', marginX, y + 2.5);
    y += 4.5;

    if (chartImg) {
      const chartH = 55;
      doc.setDrawColor(226, 232, 240);
      doc.roundedRect(marginX, y, contentW, chartH, 2, 2, 'S');
      doc.addImage(
        chartImg,
        'JPEG',
        marginX + 1,
        y + 1,
        contentW - 2,
        chartH - 2,
        undefined,
        'FAST'
      );
      y += chartH + 4.5;
    }

    // Tabela completa 12 meses (Jan–Jun e Jul–Dez lado a lado)
    doc.setTextColor(5, 28, 61);
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(9.2);
    doc.text('Estimativa Mensal de Geração e Estimativa de Economia', marginX, y + 2);
    y += 4.2;

    const halfW = (contentW - 4) / 2;
    const rowH = 5.6;

    const drawHalfTable = (
      rows: typeof calc.monthlySeries,
      startX: number,
      startY: number
    ) => {
      doc.setFillColor(5, 28, 61);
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

        doc.setTextColor(5, 28, 61);
        doc.text(`${fmtInt(pt.generationKwh)} kWh`, startX + 34, ry + 3.9);

        doc.setTextColor(31, 41, 55);
        doc.text(formatCurrencyBrl(pt.savingsBrl), startX + halfW - 2.5, ry + 3.9, {
          align: 'right',
        });
      });
    };

    drawHalfTable(calc.monthlySeries.slice(0, 6), marginX, y);
    drawHalfTable(calc.monthlySeries.slice(6, 12), marginX + halfW + 4, y);
    y += rowH * 7 + 4.5;

    const annexNote = `Nota técnica: As estimativas de geração e de economia financeira apresentadas neste anexo foram calculadas para irradiação média local (HSP) de ${att.hsp.toFixed(2).replace('.', ',')} kWh/m²/dia (${dataSourceInfo}), orientação ${orientLabel}, inclinação de ${tiltInfo}, Performance Ratio base de ${att.prPercent.toFixed(1).replace('.', ',')}% (eficiência líquida final ${calc.netPrPercent.toFixed(1).replace('.', ',')}%) e tarifa de referência de ${formatCurrencyBrl(att.tariffBrl)}/kWh (${calc.regulatoryLabel} - Lei 14.300). Valores reais variam conforme sazonalidade climática, sombreamento, inclinação, limpeza dos módulos e tarifa vigente.`;
    doc.setFont('helvetica', 'italic');
    doc.setFontSize(7.4);
    doc.setTextColor(100, 116, 139);
    doc.text(annexNote, marginX, y, { align: 'justify', maxWidth: contentW });
  }

  // ---------------------------------------------------------------------------
  // RODAPÉ LIMPO EM TODAS AS PÁGINAS INTERNAS (sem sobreposição de site/telefone)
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
    doc.text(
      `${COMPANY_CONFIG.commercialIdentity.toUpperCase()} | PROPOSTA COMERCIAL`,
      marginX,
      pageH - 10
    );

    doc.setFont('helvetica', 'normal');
    doc.setTextColor(100, 116, 139);
    doc.text(`Página ${p} de ${totalPages}`, pageW - marginX, pageH - 10, { align: 'right' });
  }

  const clientSlug = draft.client.name.trim() || 'Cliente';
  const fileName = `${sanitizeFilename(draft.proposalNumber)}_${sanitizeFilename(clientSlug)}.pdf`;
  doc.save(fileName);
  return fileName;
}
