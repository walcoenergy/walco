import { jsPDF } from 'jspdf';
import { formatCurrencyBrl, formatIsoDateBr } from '../proposalTemplates';
import { kwpFromSheet, lineTotal, resolveItemReferenceUnitPrice } from './costMath';
import type { CostSheetTotals, ProposalCostSheet } from './costTypes';

export type KitExportMode = 'total_only' | 'itemized';

export interface CostExportMeta {
  proposalNumber: string;
  clientName: string;
  brandName?: string;
  dateIso?: string;
  kitExportMode?: KitExportMode;
}

function fmtNumBr(n: number, decimals = 2): string {
  const safe = Number.isFinite(n) ? n : 0;
  return safe.toLocaleString('pt-BR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function fmtPdfBrl(val: string): string {
  if (!val) return '';
  if (val === '-') return '-';
  if (val.startsWith('-')) return `-R$ ${val.slice(1)}`;
  return `R$ ${val}`;
}

function csvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return `"${escaped}"`;
}

function sanitizeName(raw: string): string {
  return (
    raw
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-zA-Z0-9_-]+/g, '_')
      .replace(/^_+|_+$/g, '') || 'Proposta'
  );
}

interface ExportRow {
  item: string;
  description: string;
  unit: string;
  qty: string;
  unitPrice: string;
  total: string;
  kind: 'section' | 'subsection' | 'line' | 'closing' | 'grand';
}

export function buildExportRows(
  sheet: ProposalCostSheet,
  totals: CostSheetTotals,
  meta: CostExportMeta
): ExportRow[] {
  const kwp = kwpFromSheet(sheet);
  const kitExportMode: KitExportMode = meta.kitExportMode ?? 'total_only';
  const rows: ExportRow[] = [];

  // 1.1 Equipamentos e Insumos
  rows.push({
    item: '1.1',
    description: `Equipamentos e Insumos${meta.clientName ? ` — ${meta.clientName}` : ''}`,
    unit: 'un',
    qty: '1,00',
    unitPrice: fmtNumBr(totals.kitTotal + totals.insumosTotal),
    total: fmtNumBr(totals.kitTotal + totals.insumosTotal),
    kind: 'section',
  });

  rows.push({
    item: '1.1.1',
    description:
      kitExportMode === 'itemized'
        ? 'Custos Diretos — Equipamentos / Materiais (Detalhado)'
        : 'Custos Diretos — Kit / Equipamentos (Total Consolidado)',
    unit: '',
    qty: '',
    unitPrice: '',
    total: fmtNumBr(totals.kitTotal),
    kind: 'subsection',
  });

  if (kitExportMode === 'itemized' && sheet.kit.items.length > 0) {
    let detailedSum = 0;
    const isItemizedKit = sheet.kit.pricingMode === 'itemizado';
    sheet.kit.items.forEach((it, idx) => {
      const unitVal = isItemizedKit
        ? Math.max(0, Number(it.unitPriceBrl) || 0)
        : resolveItemReferenceUnitPrice(it);
      const qtyNum = Math.max(0, Number(it.quantity) || 0);
      const rowTot = Math.round(qtyNum * unitVal * 100) / 100;
      detailedSum = Math.round((detailedSum + rowTot) * 100) / 100;
      rows.push({
        item: `1.1.1.${idx + 1}`,
        description: it.description,
        unit: it.unit,
        qty: fmtNumBr(it.quantity),
        unitPrice: unitVal > 0 ? fmtNumBr(unitVal) : '-',
        total: rowTot > 0 ? fmtNumBr(rowTot) : '-',
        kind: 'line',
      });
    });

    const diff = Math.round((totals.kitTotal - detailedSum) * 100) / 100;
    if (Math.abs(diff) >= 0.01) {
      rows.push({
        item: `1.1.1.${sheet.kit.items.length + 1}`,
        description:
          diff < 0
            ? 'Desconto / Ajuste comercial do fornecedor'
            : 'Frete / Ajuste complementar do kit',
        unit: 'vb',
        qty: '1,00',
        unitPrice: fmtNumBr(diff),
        total: fmtNumBr(diff),
        kind: 'line',
      });
    }
  } else {
    // Opção 1A (padrão): linha consolidada com valor total + subitens descritivos
    rows.push({
      item: '1.1.1.1',
      description:
        sheet.kit.description.trim() ||
        `Equipamentos / Kit (${sheet.kit.supplier || 'Fornecedor'})`,
      unit: 'un',
      qty: '1,00',
      unitPrice: fmtNumBr(totals.kitTotal),
      total: fmtNumBr(totals.kitTotal),
      kind: 'line',
    });

    sheet.kit.items.forEach((it, idx) => {
      rows.push({
        item: `1.1.1.${idx + 2}`,
        description: it.description,
        unit: it.unit,
        qty: fmtNumBr(it.quantity),
        unitPrice: '-',
        total: '-',
        kind: 'line',
      });
    });
  }

  rows.push({
    item: '1.1.2',
    description: 'Insumos CA/CC e Infraestrutura',
    unit: '',
    qty: '',
    unitPrice: '',
    total: fmtNumBr(totals.insumosTotal),
    kind: 'subsection',
  });

  sheet.insumos.forEach((it, idx) => {
    rows.push({
      item: `1.1.2.${idx + 1}`,
      description: it.description,
      unit: it.unit,
      qty: fmtNumBr(it.quantity),
      unitPrice: fmtNumBr(it.unitPriceBrl),
      total: fmtNumBr(lineTotal(it)),
      kind: 'line',
    });
  });

  // 1.3 Mão de obra
  rows.push({
    item: '1.3',
    description: 'Mão de Obra',
    unit: 'vb',
    qty: '1,00',
    unitPrice: fmtNumBr(totals.laborSubtotal),
    total: fmtNumBr(totals.laborSubtotal),
    kind: 'section',
  });

  rows.push({
    item: '1.3.1',
    description: 'Custos Diretos',
    unit: '',
    qty: '',
    unitPrice: '',
    total: fmtNumBr(totals.laborDirect),
    kind: 'subsection',
  });

  sheet.labor.direct.forEach((it, idx) => {
    rows.push({
      item: `1.3.1.${idx + 1}`,
      description: it.description,
      unit: it.unit,
      qty: fmtNumBr(it.quantity),
      unitPrice: fmtNumBr(it.unitPriceBrl),
      total: fmtNumBr(lineTotal(it)),
      kind: 'line',
    });
  });

  rows.push({
    item: '1.3.2',
    description: 'Custos Indiretos (Rateios)',
    unit: '',
    qty: '',
    unitPrice: '',
    total: fmtNumBr(totals.laborIndirect),
    kind: 'subsection',
  });

  sheet.labor.indirect.forEach((it, idx) => {
    rows.push({
      item: `1.3.2.${idx + 1}`,
      description: it.description,
      unit: it.unit,
      qty: fmtNumBr(it.quantity),
      unitPrice: fmtNumBr(it.unitPriceBrl),
      total: fmtNumBr(lineTotal(it)),
      kind: 'line',
    });
  });

  // Fechamento
  const saleLabel =
    sheet.financial.regime === 'mo_only'
      ? 'Preço de venda mão de obra'
      : sheet.financial.regime === 'insumos_mo'
        ? 'Preço de venda insumos + mão de obra'
        : 'Preço de venda global (turnkey)';

  rows.push(
    {
      item: '',
      description: 'Material Faturamento Direto',
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.materialDirect),
      kind: 'closing',
    },
    {
      item: '',
      description: 'Subtotal Mão de Obra',
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.laborSubtotal),
      kind: 'closing',
    },
    {
      item: '',
      description: `Contingência técnica (${fmtNumBr(sheet.financial.contingencyPct, 2)}%)`,
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.contingency),
      kind: 'closing',
    },
    {
      item: '',
      description: `Impostos (${fmtNumBr(sheet.financial.taxPct, 2)}%)`,
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.taxBrl),
      kind: 'closing',
    },
    {
      item: '',
      description: `BDI (${fmtNumBr(sheet.financial.bdiPct, 2)}%)`,
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.bdiBrl),
      kind: 'closing',
    },
    {
      item: '',
      description: saleLabel,
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.salePrice),
      kind: 'closing',
    },
    {
      item: '',
      description: 'TOTAL MATERIAL E MÃO DE OBRA',
      unit: '',
      qty: '',
      unitPrice: '',
      total: fmtNumBr(totals.grandTotal),
      kind: 'grand',
    }
  );

  if (kwp > 0) {
    rows.push({
      item: '',
      description: `Valor por kWp (${fmtNumBr(kwp, 2)} kWp)`,
      unit: 'R$/kWp',
      qty: fmtNumBr(kwp, 2),
      unitPrice: '',
      total: fmtNumBr(totals.perKwp),
      kind: 'closing',
    });
  }

  return rows;
}

export function exportCostSheetCsv(
  sheet: ProposalCostSheet,
  totals: CostSheetTotals,
  meta: CostExportMeta
): string {
  const rows = buildExportRows(sheet, totals, meta);
  const lines = [
    ['ITEM', 'DESCRIÇÃO', 'UNIDADE', 'QTD', 'VL UNITÁRIO', 'VL TOTAL'].map(csvCell).join(';'),
    ...rows.map((r) =>
      [r.item, r.description, r.unit, r.qty, r.unitPrice, r.total].map(csvCell).join(';')
    ),
  ];

  const bom = '\uFEFF';
  const blob = new Blob([bom + lines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const fileName = `Memoria-Custos-${sanitizeName(meta.proposalNumber)}.csv`;
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = fileName;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
  return fileName;
}

export function exportCostSheetPdf(
  sheet: ProposalCostSheet,
  totals: CostSheetTotals,
  meta: CostExportMeta
): string {
  const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  const pageW = 210;
  const marginX = 12;
  const contentW = pageW - marginX * 2;
  const maxY = 282;
  const colW = [16, 90, 15, 17, 24, 24]; // sum = 186

  const kwp = kwpFromSheet(sheet);
  const rows = buildExportRows(sheet, totals, meta);
  const dateDisplay = meta.dateIso ? formatIsoDateBr(meta.dateIso) : new Date().toLocaleDateString('pt-BR');

  const drawHeader = () => {
    doc.setFillColor(5, 28, 61);
    doc.rect(marginX, 12, contentW, 18, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(10.5);
    doc.setTextColor(255, 255, 255);
    doc.text(
      'MONTAGEM ELETROMECÂNICA — MEMÓRIA DE CÁLCULO INTERNA (CONFIDENCIAL)',
      marginX + 3,
      19.5
    );
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.8);
    doc.setTextColor(190, 210, 235);
    const subtitle = [
      `Proposta: ${meta.proposalNumber || '—'}`,
      `Cliente: ${meta.clientName || '—'}`,
      kwp > 0 ? `Potência: ${fmtNumBr(kwp, 2)} kWp` : '',
      `Data: ${dateDisplay}`,
    ]
      .filter(Boolean)
      .join('  •  ');
    doc.text(subtitle, marginX + 3, 26);

    doc.setFillColor(10, 42, 94);
    doc.rect(marginX, 32, contentW, 6.8, 'F');
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(7.2);
    doc.setTextColor(255, 255, 255);
    let cx = marginX;
    doc.text('ITEM', cx + 1.5, 36.4);
    cx += colW[0];
    doc.text('DESCRIÇÃO', cx + 1.5, 36.4);
    cx += colW[1];
    doc.text('UN', cx + colW[2] / 2, 36.4, { align: 'center' });
    cx += colW[2];
    doc.text('QTD', cx + colW[3] - 1.5, 36.4, { align: 'right' });
    cx += colW[3];
    doc.text('VL UNIT.', cx + colW[4] - 1.5, 36.4, { align: 'right' });
    cx += colW[4];
    doc.text('VL TOTAL', cx + colW[5] - 1.5, 36.4, { align: 'right' });
  };

  drawHeader();
  let y = 38.8;

  for (const r of rows) {
    const isBold = r.kind !== 'line';
    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(r.kind === 'grand' ? 8.0 : 7.4);
    const descLines = doc.splitTextToSize(r.description, colW[1] - 3.5);
    const rowH = Math.max(6.2, descLines.length * 3.6 + 2.4);

    if (y + rowH > maxY) {
      doc.addPage();
      drawHeader();
      y = 38.8;
    }

    if (r.kind === 'section') {
      doc.setFillColor(220, 238, 224);
      doc.setDrawColor(180, 200, 185);
    } else if (r.kind === 'subsection') {
      doc.setFillColor(241, 245, 249);
      doc.setDrawColor(214, 222, 232);
    } else if (r.kind === 'grand') {
      doc.setFillColor(5, 28, 61);
      doc.setDrawColor(5, 28, 61);
    } else if (r.kind === 'closing') {
      doc.setFillColor(248, 250, 252);
      doc.setDrawColor(214, 222, 232);
    } else {
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(226, 232, 240);
    }

    doc.setLineWidth(0.2);
    doc.rect(marginX, y, contentW, rowH, 'FD');

    doc.setFont('helvetica', isBold ? 'bold' : 'normal');
    doc.setFontSize(r.kind === 'grand' ? 8.0 : 7.4);
    if (r.kind === 'grand') {
      doc.setTextColor(255, 255, 255);
    } else if (r.kind === 'section' || r.kind === 'subsection') {
      doc.setTextColor(5, 28, 61);
    } else {
      doc.setTextColor(31, 41, 55);
    }

    let cx = marginX;
    doc.text(r.item, cx + 1.5, y + 4.1);
    cx += colW[0];
    doc.text(descLines, cx + 1.5, y + 4.1);
    cx += colW[1];
    doc.text(r.unit, cx + colW[2] / 2, y + 4.1, { align: 'center' });
    cx += colW[2];
    doc.text(r.qty, cx + colW[3] - 1.5, y + 4.1, { align: 'right' });
    cx += colW[3];
    doc.text(fmtPdfBrl(r.unitPrice), cx + colW[4] - 1.5, y + 4.1, { align: 'right' });
    cx += colW[4];
    doc.text(fmtPdfBrl(r.total), cx + colW[5] - 1.5, y + 4.1, { align: 'right' });

    y += rowH;
  }

  // Rodapé de uso interno
  y += 6;
  if (y > maxY) {
    doc.addPage();
    y = 20;
  }
  doc.setFont('helvetica', 'italic');
  doc.setFontSize(7.2);
  doc.setTextColor(100, 116, 139);
  doc.text(
    `Documento de uso interno (${meta.brandName || 'Walco'}) — Não enviar ao cliente final. Total geral: ${formatCurrencyBrl(totals.grandTotal)}.`,
    marginX,
    y
  );

  const fileName = `Memoria-Custos-${sanitizeName(meta.proposalNumber)}.pdf`;
  doc.save(fileName);
  return fileName;
}
