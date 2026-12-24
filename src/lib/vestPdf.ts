import { PDFDocument, PDFFont, PDFPage, StandardFonts, rgb } from 'pdf-lib';
import { buildSizeBreakdown, VestSize } from './pricing';

export interface VestPdfMember {
  nama: string;
  jabatan: string;
  ukuran: VestSize;
}

export interface VestMembersPdfInput {
  invoiceNo: string;
  groupName: string;
  menuLabel: string;
  colorDisplay: string;
  members: VestPdfMember[];
}

const PAGE_W = 595.28; // A4 Portrait width (pt)
const PAGE_H = 841.89; // A4 Portrait height (pt)
const MARGIN_X = 50;
const MARGIN_TOP = 50;
const MARGIN_BOTTOM = 56;
const CONTENT_W = PAGE_W - MARGIN_X * 2; // 495.28 pt

const MAROON = rgb(0.545, 0, 0); // #8B0000
const WHITE = rgb(1, 1, 1);
const BLACK = rgb(0, 0, 0);
const DARK_GRAY = rgb(0.24, 0.24, 0.24);
const CREAM = rgb(1, 0.96, 0.85);
const BORDER_W = 0.85;

const COLUMNS: Array<{ label: string; width: number }> = [
  { label: 'NO', width: 40 },
  { label: 'NAMA', width: 190 },
  { label: 'DIVISI / JABATAN', width: 165.28 },
  { label: 'SIZE CHART', width: 100 },
];

/**
 * Sanitizes text for pdf-lib StandardFonts (WinAnsiEncoding) so unsupported
 * Unicode glyphs never throw during PDF generation.
 */
function sanitizeWinAnsi(raw: string): string {
  return String(raw ?? '')
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u2018\u2019\u201A\u2032]/g, "'")
    .replace(/[\u201C\u201D\u201E\u2033]/g, '"')
    .replace(/[\u2013\u2014\u2212]/g, '-')
    .replace(/\u2026/g, '...')
    .replace(/[^\x20-\x7E\xA0-\xFF]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function fitFontSize(
  font: PDFFont,
  text: string,
  maxWidth: number,
  startSize: number,
  minSize: number
): number {
  let size = startSize;
  while (size > minSize && font.widthOfTextAtSize(text, size) > maxWidth) {
    size -= 0.5;
  }
  return size;
}

function drawCenteredCell(
  page: PDFPage,
  {
    x,
    yTop,
    width,
    height,
    text,
    font,
    fontSize,
    minFontSize = 8,
    fillColor,
    textColor,
  }: {
    x: number;
    yTop: number;
    width: number;
    height: number;
    text: string;
    font: PDFFont;
    fontSize: number;
    minFontSize?: number;
    fillColor: ReturnType<typeof rgb>;
    textColor: ReturnType<typeof rgb>;
  }
) {
  const y = yTop - height;
  page.drawRectangle({
    x,
    y,
    width,
    height,
    color: fillColor,
    borderColor: BLACK,
    borderWidth: BORDER_W,
  });

  const safeText = sanitizeWinAnsi(text);
  if (!safeText) return;

  const actualSize = fitFontSize(font, safeText, width - 10, fontSize, minFontSize);
  const textWidth = font.widthOfTextAtSize(safeText, actualSize);
  const textX = x + (width - textWidth) / 2;
  // Optical vertical centering for TimesRoman glyphs
  const textY = y + (height - actualSize * 0.7) / 2;

  page.drawText(safeText, {
    x: textX,
    y: textY,
    size: actualSize,
    font,
    color: textColor,
  });
}

function drawCenteredLine(
  page: PDFPage,
  {
    y,
    text,
    font,
    size,
    minSize = 8,
    color,
  }: {
    y: number;
    text: string;
    font: PDFFont;
    size: number;
    minSize?: number;
    color: ReturnType<typeof rgb>;
  }
) {
  const safeText = sanitizeWinAnsi(text);
  if (!safeText) return;
  const actualSize = fitFontSize(font, safeText, CONTENT_W, size, minSize);
  const textW = font.widthOfTextAtSize(safeText, actualSize);
  page.drawText(safeText, {
    x: MARGIN_X + (CONTENT_W - textW) / 2,
    y,
    size: actualSize,
    font,
    color,
  });
}

function drawMemberHeaderRow(page: PDFPage, yTop: number, fontBold: PDFFont): number {
  const headerH = 26;
  let cursorX = MARGIN_X;
  for (const col of COLUMNS) {
    drawCenteredCell(page, {
      x: cursorX,
      yTop,
      width: col.width,
      height: headerH,
      text: col.label,
      font: fontBold,
      fontSize: 10.5,
      minFontSize: 8.5,
      fillColor: MAROON,
      textColor: WHITE,
    });
    cursorX += col.width;
  }
  return yTop - headerH;
}

export async function buildVestMembersPdf({
  invoiceNo,
  groupName,
  menuLabel,
  colorDisplay,
  members,
}: VestMembersPdfInput): Promise<Uint8Array> {
  const pdfDoc = await PDFDocument.create();
  const fontRegular = await pdfDoc.embedFont(StandardFonts.TimesRoman);
  const fontBold = await pdfDoc.embedFont(StandardFonts.TimesRomanBold);

  let page = pdfDoc.addPage([PAGE_W, PAGE_H]);
  let cursorY = PAGE_H - MARGIN_TOP;

  // Order title & subtitle (Page 1)
  drawCenteredLine(page, {
    y: cursorY - 12,
    text: 'DAFTAR ANGGOTA PRODUKSI VEST',
    font: fontBold,
    size: 14,
    minSize: 11,
    color: MAROON,
  });
  cursorY -= 28;

  drawCenteredLine(page, {
    y: cursorY - 8,
    text: `${groupName || '-'}  |  Invoice: ${invoiceNo}`,
    font: fontRegular,
    size: 10,
    minSize: 8,
    color: DARK_GRAY,
  });
  cursorY -= 16;

  drawCenteredLine(page, {
    y: cursorY - 8,
    text: `${menuLabel}  |  Warna: ${colorDisplay || '-'}`,
    font: fontRegular,
    size: 10,
    minSize: 8,
    color: DARK_GRAY,
  });
  cursorY -= 26;

  // Main Member Table header + rows
  cursorY = drawMemberHeaderRow(page, cursorY, fontBold);

  const rowH = 22;
  for (let i = 0; i < members.length; i += 1) {
    if (cursorY - rowH < MARGIN_BOTTOM) {
      page = pdfDoc.addPage([PAGE_W, PAGE_H]);
      cursorY = PAGE_H - MARGIN_TOP;
      cursorY = drawMemberHeaderRow(page, cursorY, fontBold);
    }

    const m = members[i];
    const rowValues = [String(i + 1), m.nama, m.jabatan, m.ukuran];
    let cursorX = MARGIN_X;

    for (let c = 0; c < COLUMNS.length; c += 1) {
      drawCenteredCell(page, {
        x: cursorX,
        yTop: cursorY,
        width: COLUMNS[c].width,
        height: rowH,
        text: rowValues[c],
        font: c === 3 ? fontBold : fontRegular,
        fontSize: 10.5,
        minFontSize: 8,
        fillColor: WHITE,
        textColor: BLACK,
      });
      cursorX += COLUMNS[c].width;
    }
    cursorY -= rowH;
  }

  // Bottom Summary Table: Total Anggota & Jumlah per Ukuran
  cursorY -= 26;
  if (cursorY < 130) {
    page = pdfDoc.addPage([PAGE_W, PAGE_H]);
    cursorY = PAGE_H - MARGIN_TOP;
  }

  const labelText = 'REKAP TOTAL ANGGOTA & JUMLAH PER UKURAN';
  page.drawText(labelText, {
    x: MARGIN_X,
    y: cursorY - 10,
    size: 10.5,
    font: fontBold,
    color: MAROON,
  });
  cursorY -= 20;

  const { items: sizeItems } = buildSizeBreakdown(members);
  const totalColW = 110;
  const sizesAreaW = CONTENT_W - totalColW; // 385.28 pt
  const summaryCols: Array<{ label: string; value: string; width: number; isTotal?: boolean }> =
    sizeItems.length > 0
      ? sizeItems.map((it) => ({
          label: it.size,
          value: String(it.count),
          width: sizesAreaW / sizeItems.length,
        }))
      : [{ label: 'UKURAN', value: '-', width: sizesAreaW }];

  summaryCols.push({
    label: 'TOTAL ANGGOTA',
    value: `${members.length} pcs`,
    width: totalColW,
    isTotal: true,
  });

  const sumHeaderH = 24;
  const sumValH = 26;

  let sx = MARGIN_X;
  for (const col of summaryCols) {
    drawCenteredCell(page, {
      x: sx,
      yTop: cursorY,
      width: col.width,
      height: sumHeaderH,
      text: col.label,
      font: fontBold,
      fontSize: col.isTotal ? 9.5 : 10,
      minFontSize: 7.5,
      fillColor: MAROON,
      textColor: WHITE,
    });
    sx += col.width;
  }
  cursorY -= sumHeaderH;

  sx = MARGIN_X;
  for (const col of summaryCols) {
    drawCenteredCell(page, {
      x: sx,
      yTop: cursorY,
      width: col.width,
      height: sumValH,
      text: col.value,
      font: fontBold,
      fontSize: 11,
      minFontSize: 8.5,
      fillColor: col.isTotal ? CREAM : WHITE,
      textColor: col.isTotal ? MAROON : BLACK,
    });
    sx += col.width;
  }

  return pdfDoc.save();
}
