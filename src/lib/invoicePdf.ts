import fs from 'node:fs';
import path from 'node:path';
import { PDFDocument, PDFFont, PDFPage, StandardFonts, degrees, rgb } from 'pdf-lib';
import type { OrderInvoiceRecord } from './google';
import { formatIDR, PricingConfig } from './pricing';

export type InvoicePdfStatus = 'DP' | 'LUNAS';
export type InvoicePdfStage = 1 | 2;

export interface BuildInvoicePdfInput {
  order: OrderInvoiceRecord;
  pricing: PricingConfig;
  status: InvoicePdfStatus;
  paymentStage: InvoicePdfStage;
}

const PAGE_W = 595.28; // A4 portrait width (pt)
const PAGE_H = 841.89; // A4 portrait height (pt)
const MARGIN_X = 42;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 511.28 pt
const COL_GAP = 16;
const HALF_W = (CONTENT_W - COL_GAP) / 2; // 247.64 pt

// Brand palette
const COL_OBSIDIAN = rgb(0.082, 0.078, 0.09); // #151417
const COL_MAROON = rgb(0.478, 0.047, 0.094); // #7A0C18
const COL_GOLD = rgb(0.941, 0.769, 0.255); // #F0C441
const COL_CREAM = rgb(0.98, 0.973, 0.957); // #FAF8F4
const COL_BORDER = rgb(0.886, 0.867, 0.827); // #E2DDD3
const COL_RULE = rgb(0.902, 0.882, 0.843); // #E6E1D7
const COL_TEXT = rgb(0.082, 0.078, 0.09); // #151417
const COL_MUTED = rgb(0.447, 0.42, 0.38); // #726B61
const COL_BODY = rgb(0.32, 0.3, 0.27); // #524C45
const COL_LIGHT_TEXT = rgb(0.82, 0.82, 0.82);
const COL_SUBTLE_TEXT = rgb(0.65, 0.65, 0.65);
const COL_WHITE = rgb(1, 1, 1);

const COL_BLUE = rgb(0.114, 0.306, 0.847); // #1D4ED8
const COL_BLUE_DARK = rgb(0.118, 0.251, 0.686); // #1E40AF
const COL_BLUE_BG = rgb(0.937, 0.965, 1); // #EFF6FF
const COL_BLUE_PILL = rgb(0.125, 0.22, 0.36);

const COL_GREEN = rgb(0.016, 0.471, 0.341); // #047857
const COL_GREEN_DARK = rgb(0.024, 0.306, 0.231); // #064E3B
const COL_GREEN_BG = rgb(0.925, 0.992, 0.961); // #ECFDF5
const COL_GREEN_PILL = rgb(0.086, 0.32, 0.24);
const COL_GREEN_PILL_TEXT = rgb(0.431, 0.906, 0.718); // #6EE7B7
const COL_BLUE_PILL_TEXT = rgb(0.576, 0.773, 0.992); // #93C5FD

function sanitizeWinAnsi(raw: string): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/\u2022/g, '-')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function parseJumboQty(jumboSummary: string): number {
  const clean = String(jumboSummary || '').trim();
  if (!clean || clean === '-' || /tidak ada/i.test(clean)) return 0;
  let total = 0;
  for (const m of clean.matchAll(/(\d+)\s*x\b/gi)) {
    total += Number(m[1]) || 0;
  }
  if (total > 0) return total;
  for (const m of clean.matchAll(/:\s*(\d+)/g)) {
    total += Number(m[1]) || 0;
  }
  return total;
}

function getTodayJakarta(): string {
  return new Intl.DateTimeFormat('id-ID', {
    timeZone: 'Asia/Jakarta',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  }).format(new Date());
}

function wrapLines(
  font: PDFFont,
  rawText: string,
  size: number,
  maxWidth: number
): string[] {
  const text = sanitizeWinAnsi(rawText);
  if (!text) return ['-'];

  const words = text.split(' ');
  const lines: string[] = [];
  let current = '';

  const breakLongWord = (word: string): string[] => {
    const parts: string[] = [];
    let chunk = '';
    for (const ch of word) {
      if (chunk && font.widthOfTextAtSize(chunk + ch, size) > maxWidth) {
        parts.push(chunk);
        chunk = ch;
      } else {
        chunk += ch;
      }
    }
    if (chunk) parts.push(chunk);
    return parts;
  };

  for (const word of words) {
    if (font.widthOfTextAtSize(word, size) > maxWidth) {
      if (current) {
        lines.push(current);
        current = '';
      }
      const chunks = breakLongWord(word);
      for (let i = 0; i < chunks.length - 1; i += 1) lines.push(chunks[i]);
      current = chunks[chunks.length - 1] ?? '';
      continue;
    }
    const candidate = current ? `${current} ${word}` : word;
    if (font.widthOfTextAtSize(candidate, size) <= maxWidth) {
      current = candidate;
    } else {
      if (current) lines.push(current);
      current = word;
    }
  }
  if (current) lines.push(current);
  return lines.length > 0 ? lines : ['-'];
}

function drawRightText(
  page: PDFPage,
  text: string,
  rightX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>
) {
  const safe = sanitizeWinAnsi(text);
  const w = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, { x: rightX - w, y, size, font, color });
}

function drawCenterText(
  page: PDFPage,
  text: string,
  centerX: number,
  y: number,
  font: PDFFont,
  size: number,
  color: ReturnType<typeof rgb>
) {
  const safe = sanitizeWinAnsi(text);
  const w = font.widthOfTextAtSize(safe, size);
  page.drawText(safe, { x: centerX - w / 2, y, size, font, color });
}

function drawTrackedText(
  page: PDFPage,
  text: string,
  x: number,
  y: number,
  font: PDFFont,
  size: number,
  tracking: number,
  color: ReturnType<typeof rgb>
) {
  const safe = sanitizeWinAnsi(text);
  let cursor = x;
  for (const ch of safe) {
    page.drawText(ch, { x: cursor, y, size, font, color });
    cursor += font.widthOfTextAtSize(ch, size) + tracking;
  }
}

export async function buildInvoicePdf({
  order,
  pricing,
  status,
  paymentStage,
}: BuildInvoicePdfInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.Helvetica);
  const fontBold = await pdfDoc.embedFont(StandardFonts.HelveticaBold);

  const page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  page.drawRectangle({ x: 0, y: 0, width: PAGE_W, height: PAGE_H, color: COL_WHITE });

  const is2Warna = /2\s*warna/i.test(order.menuLabel);
  const unitPrice = is2Warna ? pricing.price2Warna : pricing.price1Warna;
  const baseSubtotal = order.totalPcs * unitPrice;
  const jumboSubtotal = Math.max(0, order.grandTotal - baseSubtotal);
  const dpBase = Math.round(order.grandTotal * (pricing.dpPercent / 100));
  const pelunasanBase = Math.max(0, order.grandTotal - dpBase);
  const jumboQty = parseJumboQty(order.jumboSummary);
  const hasJumbo =
    jumboSubtotal > 0 ||
    (Boolean(order.jumboSummary) &&
      order.jumboSummary !== '-' &&
      !/tidak ada/i.test(order.jumboSummary));

  const printDate = getTodayJakarta();
  const stageLabel =
    status === 'DP'
      ? `Pembayaran ke-${paymentStage} (DP ${pricing.dpPercent}%)`
      : paymentStage === 2
        ? 'Pembayaran ke-2 (Pelunasan)'
        : 'Pembayaran ke-1 (Lunas 100%)';

  // ==================== 1. TOP MAROON STRIP ====================
  const stripH = 9;
  page.drawRectangle({
    x: 0,
    y: PAGE_H - stripH,
    width: PAGE_W,
    height: stripH,
    color: COL_MAROON,
  });

  // ==================== 2. OBSIDIAN HEADER ====================
  const headerH = 108;
  const headerBottomY = PAGE_H - stripH - headerH;
  page.drawRectangle({
    x: 0,
    y: headerBottomY,
    width: PAGE_W,
    height: headerH,
    color: COL_OBSIDIAN,
  });
  page.drawRectangle({
    x: 0,
    y: headerBottomY,
    width: PAGE_W,
    height: 3,
    color: COL_GOLD,
  });

  // Header Left: Brand & Contact
  drawTrackedText(
    page,
    'ABC SUPPLY',
    MARGIN_X,
    headerBottomY + 72,
    fontBold,
    18,
    2.2,
    COL_GOLD
  );
  drawTrackedText(
    page,
    'CUSTOM APPAREL \u00B7 VEST \u00B7 LANYARD \u00B7 ID CARD',
    MARGIN_X,
    headerBottomY + 55,
    fontBold,
    6.8,
    0.75,
    COL_LIGHT_TEXT
  );
  page.drawText('Cirebon, Jawa Barat \u00B7 Indonesia', {
    x: MARGIN_X,
    y: headerBottomY + 34,
    size: 8.5,
    font: fontRegular,
    color: COL_SUBTLE_TEXT,
  });
  page.drawText('WA: +62 819-5836-9057 \u00B7 abcsupply777@gmail.com', {
    x: MARGIN_X,
    y: headerBottomY + 21,
    size: 8.5,
    font: fontRegular,
    color: COL_SUBTLE_TEXT,
  });

  // Header Right: Invoice Title, Status Pill, Invoice Box
  const rightEdge = PAGE_W - MARGIN_X;
  drawRightText(
    page,
    'INVOICE PEMBAYARAN',
    rightEdge,
    headerBottomY + 73,
    fontBold,
    17,
    COL_WHITE
  );

  const pillText = sanitizeWinAnsi(`${status} \u00B7 ${stageLabel}`).toUpperCase();
  const pillFontSize = 6.8;
  const pillW = fontBold.widthOfTextAtSize(pillText, pillFontSize) + 14;
  const pillH = 14;
  const pillX = rightEdge - pillW;
  const pillY = headerBottomY + 52;
  page.drawRectangle({
    x: pillX,
    y: pillY,
    width: pillW,
    height: pillH,
    color: status === 'LUNAS' ? COL_GREEN_PILL : COL_BLUE_PILL,
  });
  page.drawText(pillText, {
    x: pillX + 7,
    y: pillY + 4.4,
    size: pillFontSize,
    font: fontBold,
    color: status === 'LUNAS' ? COL_GREEN_PILL_TEXT : COL_BLUE_PILL_TEXT,
  });

  const invValue = sanitizeWinAnsi(order.invoiceNo || '-');
  const invBoxW = Math.max(138, fontBold.widthOfTextAtSize(invValue, 10.5) + 22);
  const invBoxH = 29;
  const invBoxX = rightEdge - invBoxW;
  const invBoxY = headerBottomY + 15;
  page.drawRectangle({
    x: invBoxX,
    y: invBoxY,
    width: invBoxW,
    height: invBoxH,
    color: rgb(0.13, 0.125, 0.145),
    borderColor: rgb(0.55, 0.45, 0.18),
    borderWidth: 0.9,
  });
  drawRightText(
    page,
    'NOMOR INVOICE',
    rightEdge - 9,
    invBoxY + 19,
    fontBold,
    6,
    COL_SUBTLE_TEXT
  );
  drawRightText(
    page,
    invValue,
    rightEdge - 9,
    invBoxY + 6.5,
    fontBold,
    10.2,
    COL_GOLD
  );

  // ==================== 3. EQUAL-HEIGHT INFO CARDS ====================
  let cursorY = headerBottomY - 24;
  const infoPad = 13;
  const groupLines = wrapLines(fontBold, order.groupName || '-', 11, HALF_W - infoPad * 2).slice(0, 2);
  const emailVal = sanitizeWinAnsi(order.customerEmail || '-');
  const emailLines = wrapLines(fontRegular, emailVal, 8.2, HALF_W - infoPad * 2 - 54).slice(0, 2);
  const extraCardLines = Math.max(0, groupLines.length - 1) + Math.max(0, emailLines.length - 1);
  const infoCardH = 104 + extraCardLines * 11.5;

  const drawInfoCardFrame = (x: number) => {
    page.drawRectangle({
      x,
      y: cursorY - infoCardH,
      width: HALF_W,
      height: infoCardH,
      color: COL_CREAM,
      borderColor: COL_BORDER,
      borderWidth: 0.9,
    });
  };

  // Left Card: Ditagihkan Kepada
  const leftCardX = MARGIN_X;
  drawInfoCardFrame(leftCardX);
  drawTrackedText(page, 'DITAGIHKAN KEPADA', leftCardX + infoPad, cursorY - 18, fontBold, 6.8, 0.85, COL_MAROON);
  let ly = cursorY - 33;
  for (const line of groupLines) {
    page.drawText(line, { x: leftCardX + infoPad, y: ly, size: 10.6, font: fontBold, color: COL_TEXT });
    ly -= 13;
  }
  const leftDivY = cursorY - (34 + groupLines.length * 12.5);
  page.drawLine({
    start: { x: leftCardX + infoPad, y: leftDivY },
    end: { x: leftCardX + HALF_W - infoPad, y: leftDivY },
    thickness: 0.7,
    color: COL_RULE,
  });

  const leftRows: Array<[string, string[], boolean]> = [
    ['Pemesan', wrapLines(fontBold, order.customerName || '-', 8.2, HALF_W - infoPad * 2 - 54).slice(0, 1), true],
    ['WhatsApp', [sanitizeWinAnsi(order.customerWa || '-')], false],
    ['Email', emailLines, false],
  ];
  let rowY = leftDivY - 14;
  for (const [label, vals, isBold] of leftRows) {
    page.drawText(label, { x: leftCardX + infoPad, y: rowY, size: 8.2, font: fontRegular, color: COL_MUTED });
    vals.forEach((v, idx) => {
      drawRightText(
        page,
        v,
        leftCardX + HALF_W - infoPad,
        rowY - idx * 10.5,
        isBold ? fontBold : fontRegular,
        8.2,
        COL_TEXT
      );
    });
    rowY -= 14 + (vals.length - 1) * 10.5;
  }

  // Right Card: Rincian Transaksi
  const rightCardX = MARGIN_X + HALF_W + COL_GAP;
  drawInfoCardFrame(rightCardX);
  drawTrackedText(page, 'RINCIAN TRANSAKSI', rightCardX + infoPad, cursorY - 18, fontBold, 6.8, 0.85, COL_MAROON);
  page.drawText(sanitizeWinAnsi(`Pembayaran ke-${paymentStage} (${status})`), {
    x: rightCardX + infoPad,
    y: cursorY - 33,
    size: 10.6,
    font: fontBold,
    color: COL_TEXT,
  });
  const rightDivY = leftDivY;
  page.drawLine({
    start: { x: rightCardX + infoPad, y: rightDivY },
    end: { x: rightCardX + HALF_W - infoPad, y: rightDivY },
    thickness: 0.7,
    color: COL_RULE,
  });

  const rightRows: Array<[string, string]> = [
    ['Tanggal Order', sanitizeWinAnsi(order.timestamp || '-')],
    ['Tanggal Cetak', sanitizeWinAnsi(printDate)],
    ['Metode', 'QRIS Dinamis'],
  ];
  rowY = rightDivY - 14;
  for (const [label, val] of rightRows) {
    page.drawText(label, { x: rightCardX + infoPad, y: rowY, size: 8.2, font: fontRegular, color: COL_MUTED });
    const clippedVal = wrapLines(fontBold, val, 8.2, HALF_W - infoPad * 2 - 68)[0] || '-';
    drawRightText(page, clippedVal, rightCardX + HALF_W - infoPad, rowY, fontBold, 8.2, COL_TEXT);
    rowY -= 14;
  }

  cursorY -= infoCardH + 20;

  // ==================== 4. ITEMIZED TABLE ====================
  const tblColW = [
    CONTENT_W * 0.48,
    CONTENT_W * 0.14,
    CONTENT_W * 0.19,
    CONTENT_W * 0.19,
  ];
  const colStarts = [
    MARGIN_X,
    MARGIN_X + tblColW[0],
    MARGIN_X + tblColW[0] + tblColW[1],
    MARGIN_X + tblColW[0] + tblColW[1] + tblColW[2],
  ];

  const tblTopY = cursorY;
  const tblHeaderH = 26;

  // Header background
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - tblHeaderH,
    width: CONTENT_W,
    height: tblHeaderH,
    color: COL_OBSIDIAN,
  });
  drawTrackedText(page, 'DESKRIPSI ITEM', colStarts[0] + 12, cursorY - 16, fontBold, 7, 0.7, COL_GOLD);
  drawCenterText(page, 'QTY', colStarts[1] + tblColW[1] / 2, cursorY - 16, fontBold, 7, COL_GOLD);
  drawRightText(page, 'HARGA SATUAN', colStarts[2] + tblColW[2] - 10, cursorY - 16, fontBold, 7, COL_GOLD);
  drawRightText(page, 'SUBTOTAL', rightEdge - 12, cursorY - 16, fontBold, 7, COL_GOLD);
  cursorY -= tblHeaderH;

  // Row 1: Main bundle
  const descMaxW = tblColW[0] - 24;
  const menuLines = wrapLines(fontBold, order.menuLabel || 'Bundle Lanyard & Vest', 9.5, descMaxW);
  const colorLines = wrapLines(fontRegular, `Warna Vest: ${order.colorDisplay || '-'}`, 8.2, descMaxW);
  const row1H = Math.max(46, 20 + menuLines.length * 12 + colorLines.length * 10.5);

  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY - row1H,
    width: CONTENT_W,
    height: row1H,
    color: COL_WHITE,
  });
  let ty = cursorY - 16;
  for (const l of menuLines) {
    page.drawText(l, { x: colStarts[0] + 12, y: ty, size: 9.5, font: fontBold, color: COL_TEXT });
    ty -= 12;
  }
  ty -= 1;
  for (const l of colorLines) {
    page.drawText(l, { x: colStarts[0] + 12, y: ty, size: 8.2, font: fontRegular, color: COL_BODY });
    ty -= 10.5;
  }
  drawCenterText(page, `${order.totalPcs} pcs`, colStarts[1] + tblColW[1] / 2, cursorY - 18, fontBold, 8.8, COL_TEXT);
  drawRightText(page, formatIDR(unitPrice), colStarts[2] + tblColW[2] - 10, cursorY - 18, fontRegular, 8.8, COL_TEXT);
  drawRightText(
    page,
    formatIDR(baseSubtotal > 0 ? baseSubtotal : order.grandTotal),
    rightEdge - 12,
    cursorY - 18,
    fontBold,
    8.8,
    COL_TEXT
  );
  cursorY -= row1H;

  // Row 2: Optional Jumbo
  if (hasJumbo) {
    const jumboLines = wrapLines(fontRegular, order.jumboSummary, 8.2, descMaxW);
    const row2H = Math.max(42, 26 + jumboLines.length * 10.5);
    page.drawRectangle({
      x: MARGIN_X,
      y: cursorY - row2H,
      width: CONTENT_W,
      height: row2H,
      color: COL_CREAM,
    });
    page.drawLine({
      start: { x: MARGIN_X, y: cursorY },
      end: { x: rightEdge, y: cursorY },
      thickness: 0.7,
      color: COL_BORDER,
    });
    page.drawText('Tambahan Ukuran Jumbo (XXXL+)', {
      x: colStarts[0] + 12,
      y: cursorY - 15,
      size: 8.8,
      font: fontBold,
      color: COL_TEXT,
    });
    let jy = cursorY - 26;
    for (const l of jumboLines) {
      page.drawText(l, { x: colStarts[0] + 12, y: jy, size: 8.2, font: fontRegular, color: COL_BODY });
      jy -= 10.5;
    }
    drawCenterText(
      page,
      jumboQty > 0 ? `${jumboQty} pcs` : '-',
      colStarts[1] + tblColW[1] / 2,
      cursorY - 18,
      fontBold,
      8.6,
      COL_BODY
    );
    drawRightText(page, 'Sesuai tingkat', colStarts[2] + tblColW[2] - 10, cursorY - 18, fontRegular, 8.2, COL_MUTED);
    drawRightText(page, formatIDR(jumboSubtotal), rightEdge - 12, cursorY - 18, fontBold, 8.8, COL_TEXT);
    cursorY -= row2H;
  }

  // Outer obsidian border around full table
  page.drawRectangle({
    x: MARGIN_X,
    y: cursorY,
    width: CONTENT_W,
    height: tblTopY - cursorY,
    borderColor: COL_OBSIDIAN,
    borderWidth: 1,
  });

  cursorY -= 22;

  // ==================== 5. EQUAL-HEIGHT STAMP & SUMMARY CARDS ====================
  const noteText =
    status === 'DP'
      ? `Uang muka (DP ${pricing.dpPercent}%) telah diterima. Sisa pelunasan sebesar ${formatIDR(pelunasanBase)} dibayarkan saat produksi selesai / sebelum pengiriman.`
      : 'Seluruh tagihan pesanan telah dibayar lunas. Terima kasih atas kepercayaannya kepada ABC Supply.';
  const noteLines = wrapLines(fontRegular, noteText, 8.1, HALF_W - infoPad * 2);
  const summaryRowsHeight = status === 'LUNAS' && paymentStage === 2 ? 148 : 134;
  const pairCardH = Math.max(summaryRowsHeight, 94 + noteLines.length * 11);

  // Left Card: Stamp + Catatan
  page.drawRectangle({
    x: leftCardX,
    y: cursorY - pairCardH,
    width: HALF_W,
    height: pairCardH,
    color: COL_CREAM,
    borderColor: COL_BORDER,
    borderWidth: 0.9,
  });

  const noteAreaH = 28 + noteLines.length * 11.2;
  const noteDivY = cursorY - pairCardH + noteAreaH;

  // Centered Rubber Stamp in upper area
  const stampMain = status === 'DP' ? 'DP DITERIMA' : 'LUNAS';
  const stampSub = `PEMBAYARAN KE-${paymentStage}`;
  const stampColor = status === 'DP' ? COL_BLUE : COL_GREEN;
  const stampBg = status === 'DP' ? COL_BLUE_BG : COL_GREEN_BG;
  const stampW = status === 'DP' ? 144 : 122;
  const stampH = 44;
  const stampCenterX = leftCardX + HALF_W / 2;
  const stampCenterY = (cursorY + noteDivY) / 2;
  const stampAngle = degrees(0);

  page.drawRectangle({
    x: stampCenterX - stampW / 2,
    y: stampCenterY - stampH / 2,
    width: stampW,
    height: stampH,
    color: stampBg,
    borderColor: stampColor,
    borderWidth: 1.8,
    rotate: stampAngle,
  });
  page.drawRectangle({
    x: stampCenterX - (stampW - 6) / 2,
    y: stampCenterY - (stampH - 6) / 2,
    width: stampW - 6,
    height: stampH - 6,
    borderColor: stampColor,
    borderWidth: 0.7,
    rotate: stampAngle,
  });
  drawCenterText(page, stampMain, stampCenterX, stampCenterY + 3, fontBold, 12.5, stampColor);
  drawCenterText(page, stampSub, stampCenterX, stampCenterY - 11, fontBold, 6.4, stampColor);

  // Catatan divider & text
  page.drawLine({
    start: { x: leftCardX + infoPad, y: noteDivY },
    end: { x: leftCardX + HALF_W - infoPad, y: noteDivY },
    thickness: 0.7,
    color: COL_BORDER,
  });
  drawTrackedText(page, 'CATATAN', leftCardX + infoPad, noteDivY - 14, fontBold, 6.8, 0.85, COL_MAROON);
  let ny = noteDivY - 26;
  for (const nl of noteLines) {
    page.drawText(nl, { x: leftCardX + infoPad, y: ny, size: 8.1, font: fontRegular, color: COL_BODY });
    ny -= 11;
  }

  // Right Card: Ringkasan Pembayaran
  page.drawRectangle({
    x: rightCardX,
    y: cursorY - pairCardH,
    width: HALF_W,
    height: pairCardH,
    color: COL_CREAM,
    borderColor: COL_BORDER,
    borderWidth: 0.9,
  });
  drawTrackedText(
    page,
    'RINGKASAN PEMBAYARAN',
    rightCardX + infoPad,
    cursorY - 18,
    fontBold,
    6.8,
    0.85,
    COL_MAROON
  );

  let sy = cursorY - 37;
  page.drawText('Total Tagihan Pesanan', {
    x: rightCardX + infoPad,
    y: sy,
    size: 8.6,
    font: fontRegular,
    color: COL_BODY,
  });
  drawRightText(page, formatIDR(order.grandTotal), rightCardX + HALF_W - infoPad, sy, fontBold, 8.8, COL_TEXT);

  sy -= 12;
  page.drawLine({
    start: { x: rightCardX + infoPad, y: sy },
    end: { x: rightCardX + HALF_W - infoPad, y: sy },
    thickness: 0.7,
    color: COL_BORDER,
    dashArray: [3, 2],
  });

  if (status === 'DP') {
    sy -= 17;
    page.drawText(`Pembayaran ke-${paymentStage} (DP ${pricing.dpPercent}%)`, {
      x: rightCardX + infoPad,
      y: sy,
      size: 9.2,
      font: fontBold,
      color: COL_BLUE_DARK,
    });
    drawRightText(page, formatIDR(dpBase), rightCardX + HALF_W - infoPad, sy, fontBold, 9.4, COL_BLUE_DARK);
  } else if (paymentStage === 2) {
    sy -= 16;
    page.drawText(`Pembayaran ke-1 (DP ${pricing.dpPercent}%)`, {
      x: rightCardX + infoPad,
      y: sy,
      size: 8.4,
      font: fontRegular,
      color: COL_BODY,
    });
    drawRightText(page, formatIDR(dpBase), rightCardX + HALF_W - infoPad, sy, fontBold, 8.4, COL_TEXT);
    sy -= 16;
    page.drawText('Pembayaran ke-2 (Pelunasan)', {
      x: rightCardX + infoPad,
      y: sy,
      size: 9.1,
      font: fontBold,
      color: COL_GREEN,
    });
    drawRightText(page, formatIDR(pelunasanBase), rightCardX + HALF_W - infoPad, sy, fontBold, 9.3, COL_GREEN);
  } else {
    sy -= 17;
    page.drawText('Pembayaran ke-1 (Lunas 100%)', {
      x: rightCardX + infoPad,
      y: sy,
      size: 9.1,
      font: fontBold,
      color: COL_GREEN,
    });
    drawRightText(page, formatIDR(order.grandTotal), rightCardX + HALF_W - infoPad, sy, fontBold, 9.3, COL_GREEN);
  }

  // Final status bar anchored at bottom of right card
  const barH = 30;
  const barX = rightCardX + infoPad;
  const barW = HALF_W - infoPad * 2;
  const barY = cursorY - pairCardH + infoPad;
  page.drawRectangle({
    x: barX,
    y: barY,
    width: barW,
    height: barH,
    color: status === 'DP' ? COL_OBSIDIAN : COL_GREEN_DARK,
  });
  drawTrackedText(
    page,
    status === 'DP' ? 'SISA PELUNASAN' : 'SISA TAGIHAN',
    barX + 10,
    barY + 11.5,
    fontBold,
    7.2,
    0.7,
    COL_GOLD
  );
  drawRightText(
    page,
    status === 'DP' ? formatIDR(pelunasanBase) : 'Rp 0 - LUNAS',
    barX + barW - 10,
    barY + 10.5,
    fontBold,
    10.8,
    COL_WHITE
  );

  // ==================== 6. FOOTER & OFFICIAL SIGNATURE ====================
  const footerBarH = 26;
  const footerTopRuleY = footerBarH + 148;
  page.drawLine({
    start: { x: MARGIN_X, y: footerTopRuleY },
    end: { x: rightEdge, y: footerTopRuleY },
    thickness: 0.8,
    color: COL_BORDER,
  });

  // Left: Official document note
  drawTrackedText(
    page,
    'DOKUMEN RESMI ABC SUPPLY',
    MARGIN_X,
    footerBarH + 86,
    fontBold,
    7.2,
    0.85,
    COL_TEXT
  );
  const legalLines = wrapLines(
    fontRegular,
    'Invoice ini diterbitkan resmi sebagai bukti pencatatan pembayaran. Untuk konfirmasi produksi & pengiriman, hubungi WhatsApp +62 819-5836-9057 atau email abcsupply777@gmail.com.',
    7.8,
    HALF_W - 8
  );
  let legY = footerBarH + 72;
  for (const l of legalLines) {
    page.drawText(l, { x: MARGIN_X, y: legY, size: 7.8, font: fontRegular, color: COL_MUTED });
    legY -= 11;
  }

  // Right: Centered signature block flush with right edge
  const sigBlockW = 160;
  const sigCenterX = rightEdge - sigBlockW / 2;
  drawCenterText(page, `Cirebon, ${printDate}`, sigCenterX, footerBarH + 122, fontRegular, 8.2, COL_BODY);
  drawCenterText(page, 'Hormat Kami,', sigCenterX, footerBarH + 110, fontBold, 8.2, COL_TEXT);

  // Embed transparent official signature PNG (literal path segments for Vercel tracing)
  try {
    const sigPath = path.join(process.cwd(), 'public', 'brand', 'ttd-abc-supply.png');
    const sigBytes = fs.readFileSync(sigPath);
    const sigImage = await pdfDoc.embedPng(sigBytes);
    const dims = sigImage.scaleToFit(126, 48);
    page.drawImage(sigImage, {
      x: sigCenterX - dims.width / 2,
      y: footerBarH + 56,
      width: dims.width,
      height: dims.height,
    });
  } catch (err) {
    console.warn('Signature image unavailable for invoice PDF:', err);
  }

  // Signature line & printed name
  page.drawLine({
    start: { x: sigCenterX - 66, y: footerBarH + 57 },
    end: { x: sigCenterX + 66, y: footerBarH + 57 },
    thickness: 0.9,
    color: COL_OBSIDIAN,
  });
  drawCenterText(page, 'Admin ABC Supply', sigCenterX, footerBarH + 43, fontBold, 9.8, COL_TEXT);
  drawTrackedText(
    page,
    'ABC SUPPLY OFFICIAL',
    sigCenterX - fontBold.widthOfTextAtSize('ABC SUPPLY OFFICIAL', 6.4) / 2 - 6.8,
    footerBarH + 31,
    fontBold,
    6.4,
    0.75,
    COL_MAROON
  );

  // ==================== 7. BOTTOM OBSIDIAN + GOLD BAR ====================
  page.drawRectangle({
    x: 0,
    y: 0,
    width: PAGE_W,
    height: footerBarH,
    color: COL_OBSIDIAN,
  });
  page.drawRectangle({
    x: 0,
    y: footerBarH,
    width: PAGE_W,
    height: 2,
    color: COL_GOLD,
  });
  drawTrackedText(page, 'ABC SUPPLY', MARGIN_X, 9.5, fontBold, 7.5, 1.3, COL_GOLD);
  drawRightText(
    page,
    `Invoice #${order.invoiceNo || '-'} \u00B7 ${stageLabel}`,
    rightEdge,
    9.5,
    fontRegular,
    7.5,
    COL_SUBTLE_TEXT
  );

  return pdfDoc.save();
}
