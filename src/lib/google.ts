import {
  DEFAULT_PRICING_CONFIG,
  PricingConfig,
  formatIDR,
  getJumboFee,
  VestSize,
} from './pricing';

const TOKEN_ENDPOINT = 'https://oauth2.googleapis.com/token';
const SHEETS_BASE = 'https://sheets.googleapis.com/v4/spreadsheets';
const DRIVE_FILES_BASE = 'https://www.googleapis.com/drive/v3/files';
const DRIVE_UPLOAD_BASE = 'https://www.googleapis.com/upload/drive/v3/files';

export const ORDERS_TAB_NAME = 'Orders';
export const DASHBOARD_TAB_NAME = 'Dashboard';
export const PRICING_TAB_NAME = 'Pengaturan Harga';

export function toSheetHyperlink(
  url: string | null | undefined,
  label: string,
  separator: ',' | ';' = ';'
): string {
  const cleanUrl = String(url ?? '').trim();
  if (!/^https?:\/\//i.test(cleanUrl)) return '-';
  const escapedUrl = cleanUrl.replace(/"/g, '""');
  const escapedLabel = String(label || 'Buka Link').replace(/"/g, '""');
  return `=HYPERLINK("${escapedUrl}"${separator}"${escapedLabel}")`;
}

function rgb(hex: string): { red: number; green: number; blue: number } {
  const clean = hex.replace('#', '');
  return {
    red: Number((parseInt(clean.slice(0, 2), 16) / 255).toFixed(4)),
    green: Number((parseInt(clean.slice(2, 4), 16) / 255).toFixed(4)),
    blue: Number((parseInt(clean.slice(4, 6), 16) / 255).toFixed(4)),
  };
}

function solidBorder(hex: string, style: 'SOLID' | 'SOLID_MEDIUM' = 'SOLID') {
  return {
    style,
    color: rgb(hex),
  };
}

const ORDERS_COLUMN_WIDTHS = [
  145, // A: Timestamp
  155, // B: No. Invoice
  215, // C: Email Address
  175, // D: Nama Lengkap Pemesan
  145, // E: Nomor WhatsApp
  235, // F: Nama Kelompok
  215, // G: Menu Vest
  215, // H: Pilihan Warna Vest
  85,  // I: Total Pcs
  200, // J: Rincian Jumbo
  122, // K: Mockup Vest
  132, // L: Nama, Jabatan, Ukuran (PDF)
  122, // M: Design Depan
  128, // N: Design Belakang
  126, // O: Design Lanyard
  128, // P: Design ID Card
  118, // Q: Folder Vest
  128, // R: Folder Lanyard
  138, // S: Total Harga
  155, // T: Nominal Bayar (+Kode Unik)
  138, // U: Sisa Tagihan
  120, // V: Status Vest
  126, // W: Status Lanyard
  172, // X: Keterangan Bayar
  230, // Y: Catatan Admin
];

export const ORDERS_HEADERS = [
  'Timestamp',
  'No. Invoice',
  'Email Address',
  'Nama Lengkap Pemesan',
  'Nomor WhatsApp',
  'Nama Kelompok',
  'Menu Vest',
  'Pilihan Warna Vest',
  'Total Pcs',
  'Rincian Jumbo',
  'Mockup Vest',
  'Nama, Jabatan, Ukuran (PDF)',
  'Design Depan',
  'Design Belakang',
  'Design Lanyard',
  'Design ID Card',
  'Folder Vest',
  'Folder Lanyard',
  'Total Harga',
  'Nominal Bayar (+Kode Unik)',
  'Sisa Tagihan',
  'Status Vest',
  'Status Lanyard',
  'Keterangan Bayar',
  'Catatan Admin',
];

const DEFAULT_PRICING_ROWS = [
  ['Parameter', 'Nilai (Rp / %)', 'Keterangan'],
  ['bundle_1_warna', DEFAULT_PRICING_CONFIG.price1Warna, 'Harga Bundle Lanyard & Vest 1 Warna per pcs'],
  ['bundle_2_warna', DEFAULT_PRICING_CONFIG.price2Warna, 'Harga Bundle Lanyard & Vest 2 Warna per pcs'],
  ['jumbo_step_fee', DEFAULT_PRICING_CONFIG.jumboStepFee, 'Kenaikan harga per tingkat ukuran mulai XXXL (+7rb, 4XL +14rb, dst.)'],
  ['dp_percent', DEFAULT_PRICING_CONFIG.dpPercent, 'Persentase DP (default 50%)'],
];

export function isGoogleOAuthConfigured(): boolean {
  return Boolean(
    process.env.GOOGLE_OAUTH_CLIENT_ID?.trim() &&
      process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim() &&
      process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim()
  );
}

export async function getGoogleAccessToken(): Promise<string> {
  const clientId = process.env.GOOGLE_OAUTH_CLIENT_ID?.trim();
  const clientSecret = process.env.GOOGLE_OAUTH_CLIENT_SECRET?.trim();
  const refreshToken = process.env.GOOGLE_OAUTH_REFRESH_TOKEN?.trim();

  if (!clientId || !clientSecret || !refreshToken) {
    throw new Error('Google OAuth 2.0 belum dikonfigurasi.');
  }

  const body = new URLSearchParams({
    client_id: clientId,
    client_secret: clientSecret,
    refresh_token: refreshToken,
    grant_type: 'refresh_token',
  });

  const res = await fetch(TOKEN_ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: body.toString(),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal refresh token Google OAuth (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { access_token?: string };
  if (!data.access_token) {
    throw new Error('Response Google OAuth tidak mengandung access_token.');
  }
  return data.access_token;
}

function parseNumericCell(raw: unknown, fallback: number): number {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) return raw;
  const cleaned = String(raw ?? '')
    .replace(/[^\d]/g, '')
    .trim();
  if (!cleaned) return fallback;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}

export async function applyMasterSheetsStyling(
  accessToken: string,
  spreadsheetId: string
): Promise<void> {
  const fetchMeta = async () => {
    const res = await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=properties(timeZone),sheets(properties(sheetId,title,index,gridProperties),conditionalFormats,bandedRanges)`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    );
    if (!res.ok) {
      const errText = await res.text();
      throw new Error(`Gagal membaca metadata Google Sheets (${res.status}): ${errText}`);
    }
    return (await res.json()) as {
      properties?: { timeZone?: string };
      sheets?: Array<{
        properties?: {
          sheetId?: number;
          title?: string;
          index?: number;
          gridProperties?: {
            rowCount?: number;
            columnCount?: number;
            frozenRowCount?: number;
            frozenColumnCount?: number;
            hideGridlines?: boolean;
          };
        };
        conditionalFormats?: unknown[];
        bandedRanges?: Array<{ bandedRangeId: number }>;
      }>;
    };
  };

  let meta = await fetchMeta();
  const sheets = meta.sheets ?? [];
  const findTab = (title: string) => sheets.find((s) => s.properties?.title === title);

  let ordersTab = findTab(ORDERS_TAB_NAME);
  let dashboardTab = findTab(DASHBOARD_TAB_NAME);
  let pricingTab = findTab(PRICING_TAB_NAME);
  const defaultSheet1 = findTab('Sheet1');

  const structuralRequests: Array<Record<string, unknown>> = [];

  if (!ordersTab) {
    structuralRequests.push({
      addSheet: {
        properties: {
          title: ORDERS_TAB_NAME,
          gridProperties: { rowCount: 1000, columnCount: ORDERS_HEADERS.length },
        },
      },
    });
  }
  if (!pricingTab) {
    structuralRequests.push({
      addSheet: {
        properties: {
          title: PRICING_TAB_NAME,
          gridProperties: { rowCount: 50, columnCount: 3 },
        },
      },
    });
  }
  if (!dashboardTab) {
    if (defaultSheet1?.properties?.sheetId !== undefined) {
      // Only reuse Sheet1 if it is empty
      const checkS1 = await fetch(
        `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent("'Sheet1'!A1:Z10")}`,
        {
          headers: { Authorization: `Bearer ${accessToken}` },
          cache: 'no-store',
        }
      );
      const s1Data = checkS1.ok
        ? ((await checkS1.json()) as { values?: unknown[][] })
        : { values: [] };
      if (!s1Data.values || s1Data.values.length === 0) {
        structuralRequests.push({
          updateSheetProperties: {
            properties: {
              sheetId: defaultSheet1.properties.sheetId,
              title: DASHBOARD_TAB_NAME,
            },
            fields: 'title',
          },
        });
      } else {
        structuralRequests.push({
          addSheet: {
            properties: {
              title: DASHBOARD_TAB_NAME,
              gridProperties: { rowCount: 40, columnCount: 8, hideGridlines: true },
            },
          },
        });
      }
    } else {
      structuralRequests.push({
        addSheet: {
          properties: {
            title: DASHBOARD_TAB_NAME,
            gridProperties: { rowCount: 40, columnCount: 8, hideGridlines: true },
          },
        },
      });
    }
  }

  if (structuralRequests.length > 0) {
    const structRes = await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: structuralRequests }),
        cache: 'no-store',
      }
    );
    if (!structRes.ok) {
      const errText = await structRes.text();
      throw new Error(`Gagal menyiapkan tab Master Google Sheets (${structRes.status}): ${errText}`);
    }
    meta = await fetchMeta();
  }

  ordersTab = (meta.sheets ?? []).find((s) => s.properties?.title === ORDERS_TAB_NAME);
  dashboardTab = (meta.sheets ?? []).find((s) => s.properties?.title === DASHBOARD_TAB_NAME);
  pricingTab = (meta.sheets ?? []).find((s) => s.properties?.title === PRICING_TAB_NAME);

  const ordersId = ordersTab?.properties?.sheetId;
  const dashId = dashboardTab?.properties?.sheetId;
  const pricingId = pricingTab?.properties?.sheetId;
  if (typeof ordersId !== 'number' || typeof dashId !== 'number' || typeof pricingId !== 'number') {
    throw new Error('Gagal mendapatkan sheetId tab Master Google Sheets.');
  }

  // Ensure Orders header row (A1:Y1) matches 25-column schema
  await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A1:Y1`)}?valueInputOption=RAW`,
    {
      method: 'PUT',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [ORDERS_HEADERS] }),
      cache: 'no-store',
    }
  );

  // Ensure Pengaturan Harga seed rows exist
  const priceCheckRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${PRICING_TAB_NAME}'!A1:C5`)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );
  const priceCheck = priceCheckRes.ok
    ? ((await priceCheckRes.json()) as { values?: string[][] })
    : { values: [] };
  if (!priceCheck.values || priceCheck.values.length < 2) {
    await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${PRICING_TAB_NAME}'!A1:C5`)}?valueInputOption=RAW`,
      {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ values: DEFAULT_PRICING_ROWS }),
        cache: 'no-store',
      }
    );
  }

  const maxRow = Math.max(ordersTab?.properties?.gridProperties?.rowCount ?? 1000, 1000);
  const maxCol = ORDERS_HEADERS.length;
  const styleRowEnd = Math.min(maxRow, 200);

  const requests: Array<Record<string, unknown>> = [
    // Spreadsheet timezone -> Asia/Jakarta
    {
      updateSpreadsheetProperties: {
        properties: { timeZone: 'Asia/Jakarta' },
        fields: 'timeZone',
      },
    },
    // Tab ordering, colors, frozen panes, gridlines
    {
      updateSheetProperties: {
        properties: {
          sheetId: ordersId,
          index: 0,
          tabColor: rgb('#7A0C18'),
          gridProperties: {
            columnCount: maxCol,
            frozenRowCount: 1,
            frozenColumnCount: 2,
          },
        },
        fields:
          'index,tabColor,gridProperties.columnCount,gridProperties.frozenRowCount,gridProperties.frozenColumnCount',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId: dashId,
          index: 1,
          tabColor: rgb('#F0C441'),
          gridProperties: {
            hideGridlines: true,
            rowCount: Math.max(dashboardTab?.properties?.gridProperties?.rowCount ?? 40, 40),
            columnCount: Math.max(dashboardTab?.properties?.gridProperties?.columnCount ?? 8, 8),
          },
        },
        fields:
          'index,tabColor,gridProperties.hideGridlines,gridProperties.rowCount,gridProperties.columnCount',
      },
    },
    {
      updateSheetProperties: {
        properties: {
          sheetId: pricingId,
          index: 2,
          tabColor: rgb('#1E293B'),
          gridProperties: {
            frozenRowCount: 1,
            columnCount: Math.max(pricingTab?.properties?.gridProperties?.columnCount ?? 6, 3),
          },
        },
        fields: 'index,tabColor,gridProperties.frozenRowCount,gridProperties.columnCount',
      },
    },
    // Basic filter across Orders A1:Z{maxRow}
    {
      setBasicFilter: {
        filter: {
          range: {
            sheetId: ordersId,
            startRowIndex: 0,
            endRowIndex: maxRow,
            startColumnIndex: 0,
            endColumnIndex: ORDERS_HEADERS.length,
          },
        },
      },
    },
  ];

  // Clear old conditional formats on Orders (descending index)
  const oldCondCount = ordersTab?.conditionalFormats?.length ?? 0;
  for (let i = oldCondCount - 1; i >= 0; i -= 1) {
    requests.push({
      deleteConditionalFormatRule: {
        sheetId: ordersId,
        index: i,
      },
    });
  }

  // Clear old banded ranges on Orders
  for (const br of ordersTab?.bandedRanges ?? []) {
    requests.push({
      deleteBanding: { bandedRangeId: br.bandedRangeId },
    });
  }

  // Alternating banding on Orders data rows A2:Z{maxRow}
  requests.push({
    addBanding: {
      bandedRange: {
        range: {
          sheetId: ordersId,
          startRowIndex: 1,
          endRowIndex: maxRow,
          startColumnIndex: 0,
          endColumnIndex: ORDERS_HEADERS.length,
        },
        rowProperties: {
          firstBandColor: rgb('#FFFFFF'),
          secondBandColor: rgb('#FAF8F4'),
        },
      },
    },
  });

  // Orders column pixel widths
  ORDERS_COLUMN_WIDTHS.forEach((pixelSize, colIdx) => {
    requests.push({
      updateDimensionProperties: {
        range: {
          sheetId: ordersId,
          dimension: 'COLUMNS',
          startIndex: colIdx,
          endIndex: colIdx + 1,
        },
        properties: { pixelSize },
        fields: 'pixelSize',
      },
    });
  });

  // Orders row heights (Row 1 = 46px, Rows 2..200 = 38px)
  requests.push(
    {
      updateDimensionProperties: {
        range: { sheetId: ordersId, dimension: 'ROWS', startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 46 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: ordersId, dimension: 'ROWS', startIndex: 1, endIndex: styleRowEnd },
        properties: { pixelSize: 38 },
        fields: 'pixelSize',
      },
    }
  );

  // Orders Header semantic group styles
  const headerGroups = [
    { start: 0, end: 6, bg: '#151417', fg: '#FFFFFF' },   // A:F Pemesan & Kelompok
    { start: 6, end: 10, bg: '#7A0C18', fg: '#FFFFFF' },  // G:J Produk & Jumbo
    { start: 10, end: 18, bg: '#1E293B', fg: '#FFFFFF' }, // K:R File Desain & Drive
    { start: 18, end: 21, bg: '#14532D', fg: '#FFFFFF' }, // S:U Keuangan
    { start: 21, end: 25, bg: '#5C0B15', fg: '#F0C441' }, // V:Y Status & Catatan
  ];
  for (const grp of headerGroups) {
    requests.push({
      repeatCell: {
        range: {
          sheetId: ordersId,
          startRowIndex: 0,
          endRowIndex: 1,
          startColumnIndex: grp.start,
          endColumnIndex: grp.end,
        },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb(grp.bg),
            textFormat: {
              fontFamily: 'Roboto',
              fontSize: 10,
              bold: true,
              foregroundColor: rgb(grp.fg),
            },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            wrapStrategy: 'WRAP',
            padding: { top: 4, bottom: 4, left: 6, right: 6 },
            borders: {
              bottom: solidBorder('#F0C441', 'SOLID_MEDIUM'),
              right: solidBorder('#2D2A32', 'SOLID'),
            },
          },
        },
        fields:
          'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy,padding,borders)',
      },
    });
  }

  // Base format for Orders data rows A2:Z{maxRow}
  requests.push({
    repeatCell: {
      range: {
        sheetId: ordersId,
        startRowIndex: 1,
        endRowIndex: maxRow,
        startColumnIndex: 0,
        endColumnIndex: ORDERS_HEADERS.length,
      },
      cell: {
        userEnteredFormat: {
          textFormat: {
            fontFamily: 'Roboto',
            fontSize: 10,
            foregroundColor: rgb('#1F2937'),
          },
          verticalAlignment: 'MIDDLE',
          padding: { top: 3, bottom: 3, left: 6, right: 6 },
        },
      },
      fields: 'userEnteredFormat(textFormat,verticalAlignment,padding)',
    },
  });

  // Subtle hairline borders across Orders A2:Z200
  requests.push({
    updateBorders: {
      range: {
        sheetId: ordersId,
        startRowIndex: 1,
        endRowIndex: styleRowEnd,
        startColumnIndex: 0,
        endColumnIndex: ORDERS_HEADERS.length,
      },
      top: solidBorder('#E5E0D8'),
      bottom: solidBorder('#E5E0D8'),
      left: solidBorder('#E5E0D8'),
      right: solidBorder('#E5E0D8'),
      innerHorizontal: solidBorder('#E5E0D8'),
      innerVertical: solidBorder('#EAE6DF'),
    },
  });

  const colStyle = (
    startCol: number,
    endCol: number,
    format: Record<string, unknown>,
    fields: string
  ) => ({
    repeatCell: {
      range: {
        sheetId: ordersId,
        startRowIndex: 1,
        endRowIndex: maxRow,
        startColumnIndex: startCol,
        endColumnIndex: endCol,
      },
      cell: { userEnteredFormat: format },
      fields,
    },
  });

  requests.push(
    // A: Timestamp
    colStyle(
      0,
      1,
      {
        horizontalAlignment: 'CENTER',
        wrapStrategy: 'CLIP',
        numberFormat: { type: 'DATE_TIME', pattern: 'dd/mm/yyyy hh:mm' },
        textFormat: { fontFamily: 'Roboto', fontSize: 9, foregroundColor: rgb('#4B5563') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,numberFormat,textFormat)'
    ),
    // B: No. Invoice
    colStyle(
      1,
      2,
      {
        horizontalAlignment: 'CENTER',
        wrapStrategy: 'CLIP',
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#7A0C18') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // C: Email Address
    colStyle(
      2,
      3,
      {
        horizontalAlignment: 'LEFT',
        wrapStrategy: 'CLIP',
        textFormat: { fontFamily: 'Roboto', fontSize: 9, foregroundColor: rgb('#374151') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // D: Nama Lengkap Pemesan
    colStyle(
      3,
      4,
      {
        horizontalAlignment: 'LEFT',
        wrapStrategy: 'CLIP',
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#111827') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // E: Nomor WhatsApp
    colStyle(
      4,
      5,
      {
        horizontalAlignment: 'CENTER',
        wrapStrategy: 'CLIP',
        numberFormat: { type: 'TEXT' },
        textFormat: { fontFamily: 'Roboto', fontSize: 10, foregroundColor: rgb('#111827') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,numberFormat,textFormat)'
    ),
    // F: Nama Kelompok
    colStyle(
      5,
      6,
      {
        horizontalAlignment: 'LEFT',
        wrapStrategy: 'WRAP',
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#111827') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // G:H Menu Vest & Pilihan Warna Vest
    colStyle(
      6,
      8,
      {
        horizontalAlignment: 'LEFT',
        wrapStrategy: 'WRAP',
        textFormat: { fontFamily: 'Roboto', fontSize: 9, foregroundColor: rgb('#1F2937') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // I: Total Pcs
    colStyle(
      8,
      9,
      {
        horizontalAlignment: 'CENTER',
        numberFormat: { type: 'NUMBER', pattern: '#,##0' },
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#111827') },
      },
      'userEnteredFormat(horizontalAlignment,numberFormat,textFormat)'
    ),
    // J: Rincian Jumbo
    colStyle(
      9,
      10,
      {
        horizontalAlignment: 'LEFT',
        wrapStrategy: 'WRAP',
        textFormat: { fontFamily: 'Roboto', fontSize: 9, foregroundColor: rgb('#374151') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // K:R File Desain & Drive links
    colStyle(
      10,
      18,
      {
        horizontalAlignment: 'CENTER',
        wrapStrategy: 'CLIP',
        textFormat: { fontFamily: 'Roboto', fontSize: 9, bold: true, foregroundColor: rgb('#1D4ED8') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // S: Total Harga
    colStyle(
      18,
      19,
      {
        horizontalAlignment: 'RIGHT',
        numberFormat: { type: 'CURRENCY', pattern: '"Rp "#,##0' },
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#111827') },
      },
      'userEnteredFormat(horizontalAlignment,numberFormat,textFormat)'
    ),
    // T: Nominal Bayar (+Kode Unik)
    colStyle(
      19,
      20,
      {
        horizontalAlignment: 'RIGHT',
        numberFormat: { type: 'CURRENCY', pattern: '"Rp "#,##0' },
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#1E3A8A') },
      },
      'userEnteredFormat(horizontalAlignment,numberFormat,textFormat)'
    ),
    // U: Sisa Tagihan
    colStyle(
      20,
      21,
      {
        horizontalAlignment: 'RIGHT',
        numberFormat: { type: 'CURRENCY', pattern: '"Rp "#,##0' },
        textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#111827') },
      },
      'userEnteredFormat(horizontalAlignment,numberFormat,textFormat)'
    ),
    // V:X Status columns
    colStyle(
      21,
      24,
      {
        horizontalAlignment: 'CENTER',
        wrapStrategy: 'CLIP',
        textFormat: { fontFamily: 'Roboto', fontSize: 9, bold: true },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    ),
    // Y: Catatan Admin
    colStyle(
      24,
      25,
      {
        horizontalAlignment: 'LEFT',
        wrapStrategy: 'WRAP',
        textFormat: { fontFamily: 'Roboto', fontSize: 9, italic: true, foregroundColor: rgb('#4B5563') },
      },
      'userEnteredFormat(horizontalAlignment,wrapStrategy,textFormat)'
    )
  );

  // Dropdown validations on Orders V:W & X
  requests.push(
    {
      setDataValidation: {
        range: {
          sheetId: ordersId,
          startRowIndex: 1,
          endRowIndex: maxRow,
          startColumnIndex: 21,
          endColumnIndex: 23,
        },
        rule: {
          condition: {
            type: 'ONE_OF_LIST',
            values: [
              { userEnteredValue: 'WAITING' },
              { userEnteredValue: 'PROSES' },
              { userEnteredValue: 'CLEAR' },
            ],
          },
          showCustomUi: true,
          strict: false,
        },
      },
    },
    {
      setDataValidation: {
        range: {
          sheetId: ordersId,
          startRowIndex: 1,
          endRowIndex: maxRow,
          startColumnIndex: 23,
          endColumnIndex: 24,
        },
        rule: {
          condition: {
            type: 'ONE_OF_LIST',
            values: [
              { userEnteredValue: 'BELUM BAYAR (DP)' },
              { userEnteredValue: 'DP' },
              { userEnteredValue: 'BELUM BAYAR (LUNAS)' },
              { userEnteredValue: 'LUNAS' },
            ],
          },
          showCustomUi: true,
          strict: false,
        },
      },
    }
  );

  // Conditional formats on V2:X{maxRow} and U2:U{maxRow}
  const statusRange = {
    sheetId: ordersId,
    startRowIndex: 1,
    endRowIndex: maxRow,
    startColumnIndex: 21,
    endColumnIndex: 24,
  };
  const sisaRange = {
    sheetId: ordersId,
    startRowIndex: 1,
    endRowIndex: maxRow,
    startColumnIndex: 20,
    endColumnIndex: 21,
  };
  const addTextRule = (
    type: 'TEXT_EQ' | 'TEXT_CONTAINS',
    value: string,
    bgHex: string,
    fgHex: string,
    index: number
  ) => ({
    addConditionalFormatRule: {
      index,
      rule: {
        ranges: [statusRange],
        booleanRule: {
          condition: { type, values: [{ userEnteredValue: value }] },
          format: {
            backgroundColor: rgb(bgHex),
            textFormat: { foregroundColor: rgb(fgHex), bold: true },
          },
        },
      },
    },
  });

  requests.push(
    addTextRule('TEXT_EQ', 'CLEAR', '#D1FAE5', '#065F46', 0),
    addTextRule('TEXT_EQ', 'LUNAS', '#D1FAE5', '#065F46', 1),
    addTextRule('TEXT_EQ', 'PROSES', '#DBEAFE', '#1E40AF', 2),
    addTextRule('TEXT_EQ', 'DP', '#DBEAFE', '#1E40AF', 3),
    addTextRule('TEXT_EQ', 'WAITING', '#FEF3C7', '#92400E', 4),
    addTextRule('TEXT_CONTAINS', 'BELUM BAYAR', '#FEE2E2', '#991B1B', 5),
    {
      addConditionalFormatRule: {
        index: 6,
        rule: {
          ranges: [sisaRange],
          booleanRule: {
            condition: { type: 'NUMBER_GREATER', values: [{ userEnteredValue: '0' }] },
            format: {
              textFormat: { foregroundColor: rgb('#991B1B'), bold: true },
            },
          },
        },
      },
    },
    {
      addConditionalFormatRule: {
        index: 7,
        rule: {
          ranges: [sisaRange],
          booleanRule: {
            condition: { type: 'CUSTOM_FORMULA', values: [{ userEnteredValue: '=AND($B2<>"";$U2=0)' }] },
            format: {
              textFormat: { foregroundColor: rgb('#065F46'), bold: true },
            },
          },
        },
      },
    }
  );

  // ==================== DASHBOARD TAB ====================
  const dashColWidths = [30, 210, 210, 210, 210, 140];
  dashColWidths.forEach((pixelSize, colIdx) => {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId: dashId, dimension: 'COLUMNS', startIndex: colIdx, endIndex: colIdx + 1 },
        properties: { pixelSize },
        fields: 'pixelSize',
      },
    });
  });

  const dashRowHeights = [
    { start: 0, end: 1, px: 18 },
    { start: 1, end: 3, px: 28 },
    { start: 3, end: 4, px: 16 },
    { start: 4, end: 5, px: 30 },
    { start: 5, end: 6, px: 48 },
    { start: 6, end: 8, px: 16 },
    { start: 8, end: 9, px: 36 },
    { start: 9, end: 13, px: 34 },
  ];
  for (const rh of dashRowHeights) {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId: dashId, dimension: 'ROWS', startIndex: rh.start, endIndex: rh.end },
        properties: { pixelSize: rh.px },
        fields: 'pixelSize',
      },
    });
  }

  // Idempotent unmerge + merge for banner B2:F3 and KPI card 4 (E5:F5, E6:F6)
  requests.push(
    {
      unmergeCells: {
        range: { sheetId: dashId, startRowIndex: 1, endRowIndex: 7, startColumnIndex: 1, endColumnIndex: 6 },
      },
    },
    {
      mergeCells: {
        range: { sheetId: dashId, startRowIndex: 1, endRowIndex: 3, startColumnIndex: 1, endColumnIndex: 6 },
        mergeType: 'MERGE_ALL',
      },
    },
    {
      mergeCells: {
        range: { sheetId: dashId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 4, endColumnIndex: 6 },
        mergeType: 'MERGE_ALL',
      },
    },
    {
      mergeCells: {
        range: { sheetId: dashId, startRowIndex: 5, endRowIndex: 6, startColumnIndex: 4, endColumnIndex: 6 },
        mergeType: 'MERGE_ALL',
      },
    }
  );

  // Dashboard cells helper
  const textCell = (
    value: string,
    fmt: Record<string, unknown>
  ) => ({
    userEnteredValue: { stringValue: value },
    userEnteredFormat: fmt,
  });
  const formulaCell = (
    formula: string,
    fmt: Record<string, unknown>
  ) => ({
    userEnteredValue: { formulaValue: formula },
    userEnteredFormat: fmt,
  });

  const kpiLabelFmt = (bgHex: string) => ({
    backgroundColor: rgb(bgHex),
    textFormat: { fontFamily: 'Roboto', fontSize: 9, bold: true, foregroundColor: rgb('#F0C441') },
    horizontalAlignment: 'CENTER',
    verticalAlignment: 'MIDDLE',
    borders: {
      top: solidBorder('#E5E0D8'),
      left: solidBorder('#E5E0D8'),
      right: solidBorder('#E5E0D8'),
      bottom: solidBorder('#F0C441', 'SOLID_MEDIUM'),
    },
  });
  const kpiValFmt = (pattern: string, fgHex: string) => ({
    backgroundColor: rgb('#FAF8F4'),
    numberFormat: { type: pattern.includes('Rp') ? 'CURRENCY' : 'NUMBER', pattern },
    textFormat: { fontFamily: 'Roboto', fontSize: 16, bold: true, foregroundColor: rgb(fgHex) },
    horizontalAlignment: 'CENTER',
    verticalAlignment: 'MIDDLE',
    borders: {
      top: solidBorder('#E5E0D8'),
      left: solidBorder('#E5E0D8'),
      right: solidBorder('#E5E0D8'),
      bottom: solidBorder('#D6CFC2', 'SOLID_MEDIUM'),
    },
  });
  const tblHdrFmt = (bgHex: string, align: 'LEFT' | 'CENTER' = 'CENTER') => ({
    backgroundColor: rgb(bgHex),
    textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#FFFFFF') },
    horizontalAlignment: align,
    verticalAlignment: 'MIDDLE',
    padding: { left: 10, right: 10 },
    borders: {
      top: solidBorder(bgHex),
      bottom: solidBorder('#F0C441', 'SOLID_MEDIUM'),
      left: solidBorder('#E5E0D8'),
      right: solidBorder('#E5E0D8'),
    },
  });
  const badgeLabelFmt = (bgHex: string, fgHex: string) => ({
    backgroundColor: rgb(bgHex),
    textFormat: { fontFamily: 'Roboto', fontSize: 9, bold: true, foregroundColor: rgb(fgHex) },
    horizontalAlignment: 'LEFT',
    verticalAlignment: 'MIDDLE',
    padding: { left: 12, right: 10 },
    borders: {
      top: solidBorder('#E5E0D8'),
      bottom: solidBorder('#E5E0D8'),
      left: solidBorder('#E5E0D8'),
      right: solidBorder('#E5E0D8'),
    },
  });
  const countValFmt = (bgHex = '#FFFFFF') => ({
    backgroundColor: rgb(bgHex),
    numberFormat: { type: 'NUMBER', pattern: '#,##0' },
    textFormat: { fontFamily: 'Roboto', fontSize: 11, bold: true, foregroundColor: rgb('#111827') },
    horizontalAlignment: 'CENTER',
    verticalAlignment: 'MIDDLE',
    borders: {
      top: solidBorder('#E5E0D8'),
      bottom: solidBorder('#E5E0D8'),
      left: solidBorder('#E5E0D8'),
      right: solidBorder('#E5E0D8'),
    },
  });

  // Banner B2:F3
  requests.push({
    updateCells: {
      range: { sheetId: dashId, startRowIndex: 1, endRowIndex: 3, startColumnIndex: 1, endColumnIndex: 6 },
      rows: [
        {
          values: [
            textCell('ABC SUPPLY — DASHBOARD MASTER ORDER', {
              backgroundColor: rgb('#151417'),
              textFormat: { fontFamily: 'Roboto', fontSize: 15, bold: true, foregroundColor: rgb('#F0C441') },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              borders: {
                top: solidBorder('#7A0C18', 'SOLID_MEDIUM'),
                bottom: solidBorder('#F0C441', 'SOLID_MEDIUM'),
                left: solidBorder('#151417'),
                right: solidBorder('#151417'),
              },
            }),
          ],
        },
      ],
      fields: 'userEnteredValue,userEnteredFormat',
    },
  });

  // KPI cards B5:F6
  requests.push({
    updateCells: {
      range: { sheetId: dashId, startRowIndex: 4, endRowIndex: 6, startColumnIndex: 1, endColumnIndex: 6 },
      rows: [
        {
          values: [
            textCell('TOTAL KELOMPOK', kpiLabelFmt('#151417')),
            textCell('TOTAL VEST (PCS)', kpiLabelFmt('#7A0C18')),
            textCell('TOTAL OMZET', kpiLabelFmt('#14532D')),
            textCell('SISA TAGIHAN', kpiLabelFmt('#5C0B15')),
            textCell('', kpiLabelFmt('#5C0B15')),
          ],
        },
        {
          values: [
            formulaCell('=COUNTA(Orders!B2:B)', kpiValFmt('#,##0', '#151417')),
            formulaCell('=SUM(Orders!I2:I)', kpiValFmt('#,##0', '#7A0C18')),
            formulaCell('=SUM(Orders!S2:S)', kpiValFmt('"Rp "#,##0', '#14532D')),
            formulaCell('=SUM(Orders!U2:U)', kpiValFmt('"Rp "#,##0', '#991B1B')),
            textCell('', kpiValFmt('"Rp "#,##0', '#991B1B')),
          ],
        },
      ],
      fields: 'userEnteredValue,userEnteredFormat',
    },
  });

  // Breakdown tables B9:F13 (Row index 8..12)
  requests.push({
    updateCells: {
      range: { sheetId: dashId, startRowIndex: 8, endRowIndex: 13, startColumnIndex: 1, endColumnIndex: 6 },
      rows: [
        {
          values: [
            textCell('STATUS PEMBAYARAN', tblHdrFmt('#7A0C18', 'LEFT')),
            textCell('JUMLAH', tblHdrFmt('#7A0C18', 'CENTER')),
            textCell('STATUS PRODUKSI', tblHdrFmt('#1E293B', 'LEFT')),
            textCell('VEST', tblHdrFmt('#1E293B', 'CENTER')),
            textCell('LANYARD', tblHdrFmt('#1E293B', 'CENTER')),
          ],
        },
        {
          values: [
            textCell('LUNAS', badgeLabelFmt('#D1FAE5', '#065F46')),
            formulaCell('=COUNTIF(Orders!X2:X;"LUNAS")', countValFmt('#FFFFFF')),
            textCell('WAITING', badgeLabelFmt('#FEF3C7', '#92400E')),
            formulaCell('=COUNTIF(Orders!V2:V;"WAITING")', countValFmt('#FFFFFF')),
            formulaCell('=COUNTIF(Orders!W2:W;"WAITING")', countValFmt('#FFFFFF')),
          ],
        },
        {
          values: [
            textCell('DP', badgeLabelFmt('#DBEAFE', '#1E40AF')),
            formulaCell('=COUNTIF(Orders!X2:X;"DP")', countValFmt('#FAF8F4')),
            textCell('PROSES', badgeLabelFmt('#DBEAFE', '#1E40AF')),
            formulaCell('=COUNTIF(Orders!V2:V;"PROSES")', countValFmt('#FAF8F4')),
            formulaCell('=COUNTIF(Orders!W2:W;"PROSES")', countValFmt('#FAF8F4')),
          ],
        },
        {
          values: [
            textCell('BELUM BAYAR (DP)', badgeLabelFmt('#FEE2E2', '#991B1B')),
            formulaCell('=COUNTIF(Orders!X2:X;"BELUM BAYAR (DP)")', countValFmt('#FFFFFF')),
            textCell('CLEAR', badgeLabelFmt('#D1FAE5', '#065F46')),
            formulaCell('=COUNTIF(Orders!V2:V;"CLEAR")', countValFmt('#FFFFFF')),
            formulaCell('=COUNTIF(Orders!W2:W;"CLEAR")', countValFmt('#FFFFFF')),
          ],
        },
        {
          values: [
            textCell('BELUM BAYAR (LUNAS)', badgeLabelFmt('#FEE2E2', '#991B1B')),
            formulaCell('=COUNTIF(Orders!X2:X;"BELUM BAYAR (LUNAS)")', countValFmt('#FAF8F4')),
            textCell('TOTAL ORDER', {
              backgroundColor: rgb('#151417'),
              textFormat: { fontFamily: 'Roboto', fontSize: 9, bold: true, foregroundColor: rgb('#F0C441') },
              horizontalAlignment: 'LEFT',
              verticalAlignment: 'MIDDLE',
              padding: { left: 12, right: 10 },
              borders: { top: solidBorder('#F0C441'), bottom: solidBorder('#151417'), left: solidBorder('#151417'), right: solidBorder('#151417') },
            }),
            formulaCell('=SUM(E10:E12)', {
              backgroundColor: rgb('#151417'),
              numberFormat: { type: 'NUMBER', pattern: '#,##0' },
              textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#FFFFFF') },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              borders: { top: solidBorder('#F0C441'), bottom: solidBorder('#151417'), left: solidBorder('#2D2A32'), right: solidBorder('#2D2A32') },
            }),
            formulaCell('=SUM(F10:F12)', {
              backgroundColor: rgb('#151417'),
              numberFormat: { type: 'NUMBER', pattern: '#,##0' },
              textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#FFFFFF') },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              borders: { top: solidBorder('#F0C441'), bottom: solidBorder('#151417'), left: solidBorder('#2D2A32'), right: solidBorder('#151417') },
            }),
          ],
        },
      ],
      fields: 'userEnteredValue,userEnteredFormat',
    },
  });

  // ==================== PENGATURAN HARGA TAB ====================
  const priceColWidths = [195, 165, 460];
  priceColWidths.forEach((pixelSize, colIdx) => {
    requests.push({
      updateDimensionProperties: {
        range: { sheetId: pricingId, dimension: 'COLUMNS', startIndex: colIdx, endIndex: colIdx + 1 },
        properties: { pixelSize },
        fields: 'pixelSize',
      },
    });
  });
  requests.push(
    {
      updateDimensionProperties: {
        range: { sheetId: pricingId, dimension: 'ROWS', startIndex: 0, endIndex: 1 },
        properties: { pixelSize: 40 },
        fields: 'pixelSize',
      },
    },
    {
      updateDimensionProperties: {
        range: { sheetId: pricingId, dimension: 'ROWS', startIndex: 1, endIndex: 5 },
        properties: { pixelSize: 34 },
        fields: 'pixelSize',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 0, endRowIndex: 1, startColumnIndex: 0, endColumnIndex: 3 },
        cell: {
          userEnteredFormat: {
            backgroundColor: rgb('#7A0C18'),
            textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#FFFFFF') },
            horizontalAlignment: 'CENTER',
            verticalAlignment: 'MIDDLE',
            borders: { bottom: solidBorder('#F0C441', 'SOLID_MEDIUM') },
          },
        },
        fields: 'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,borders)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 1, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 3 },
        cell: {
          userEnteredFormat: {
            textFormat: { fontFamily: 'Roboto', fontSize: 10, foregroundColor: rgb('#1F2937') },
            verticalAlignment: 'MIDDLE',
            padding: { left: 8, right: 8 },
          },
        },
        fields: 'userEnteredFormat(textFormat,verticalAlignment,padding)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 1, endRowIndex: 2, startColumnIndex: 0, endColumnIndex: 3 },
        cell: { userEnteredFormat: { backgroundColor: rgb('#FFFFFF') } },
        fields: 'userEnteredFormat.backgroundColor',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 2, endRowIndex: 3, startColumnIndex: 0, endColumnIndex: 3 },
        cell: { userEnteredFormat: { backgroundColor: rgb('#FAF8F4') } },
        fields: 'userEnteredFormat.backgroundColor',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 3, endRowIndex: 4, startColumnIndex: 0, endColumnIndex: 3 },
        cell: { userEnteredFormat: { backgroundColor: rgb('#FFFFFF') } },
        fields: 'userEnteredFormat.backgroundColor',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 3 },
        cell: { userEnteredFormat: { backgroundColor: rgb('#FAF8F4') } },
        fields: 'userEnteredFormat.backgroundColor',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 1, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 1 },
        cell: {
          userEnteredFormat: {
            textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#7A0C18') },
          },
        },
        fields: 'userEnteredFormat.textFormat',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 1, endRowIndex: 4, startColumnIndex: 1, endColumnIndex: 2 },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'RIGHT',
            numberFormat: { type: 'CURRENCY', pattern: '"Rp "#,##0' },
            textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#14532D') },
          },
        },
        fields: 'userEnteredFormat(horizontalAlignment,numberFormat,textFormat)',
      },
    },
    {
      repeatCell: {
        range: { sheetId: pricingId, startRowIndex: 4, endRowIndex: 5, startColumnIndex: 1, endColumnIndex: 2 },
        cell: {
          userEnteredFormat: {
            horizontalAlignment: 'RIGHT',
            numberFormat: { type: 'NUMBER', pattern: '0' },
            textFormat: { fontFamily: 'Roboto', fontSize: 10, bold: true, foregroundColor: rgb('#1E3A8A') },
          },
        },
        fields: 'userEnteredFormat(horizontalAlignment,numberFormat,textFormat)',
      },
    },
    {
      updateBorders: {
        range: { sheetId: pricingId, startRowIndex: 1, endRowIndex: 5, startColumnIndex: 0, endColumnIndex: 3 },
        top: solidBorder('#E5E0D8'),
        bottom: solidBorder('#E5E0D8'),
        left: solidBorder('#E5E0D8'),
        right: solidBorder('#E5E0D8'),
        innerHorizontal: solidBorder('#E5E0D8'),
        innerVertical: solidBorder('#E5E0D8'),
      },
    },
    {
      unmergeCells: {
        range: { sheetId: pricingId, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 0, endColumnIndex: 3 },
      },
    },
    {
      mergeCells: {
        range: { sheetId: pricingId, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 0, endColumnIndex: 3 },
        mergeType: 'MERGE_ALL',
      },
    },
    {
      updateCells: {
        range: { sheetId: pricingId, startRowIndex: 6, endRowIndex: 7, startColumnIndex: 0, endColumnIndex: 3 },
        rows: [
          {
            values: [
              textCell('Catatan: Ubah angka di kolom B untuk memperbarui tarif otomatis di halaman /pembayaran.', {
                backgroundColor: rgb('#FAF8F4'),
                textFormat: { fontFamily: 'Roboto', fontSize: 9, italic: true, foregroundColor: rgb('#4B5563') },
                horizontalAlignment: 'LEFT',
                verticalAlignment: 'MIDDLE',
                padding: { left: 10, right: 10, top: 6, bottom: 6 },
                borders: {
                  left: solidBorder('#7A0C18', 'SOLID_MEDIUM'),
                  top: solidBorder('#E5E0D8'),
                  bottom: solidBorder('#E5E0D8'),
                  right: solidBorder('#E5E0D8'),
                },
              }),
            ],
          },
        ],
        fields: 'userEnteredValue,userEnteredFormat',
      },
    }
  );

  const fmtRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ requests }),
      cache: 'no-store',
    }
  );
  if (!fmtRes.ok) {
    const errText = await fmtRes.text();
    throw new Error(`Gagal menerapkan styling Google Sheets (${fmtRes.status}): ${errText}`);
  }
}

export async function ensureMasterSheets(accessToken: string): Promise<void> {
  const spreadsheetId = process.env.SPREADSHEET_ID?.trim();
  if (!spreadsheetId) {
    throw new Error('SPREADSHEET_ID belum diatur.');
  }

  const [metaRes, ordersCheckRes] = await Promise.all([
    fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(sheetId,title,gridProperties),conditionalFormats,bandedRanges)`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    ),
    fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A1:Z1`)}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    ),
  ]);

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Gagal membaca metadata Google Sheets (${metaRes.status}): ${errText}`);
  }

  const meta = (await metaRes.json()) as {
    sheets?: Array<{
      properties?: {
        title?: string;
        gridProperties?: {
          columnCount?: number;
          frozenRowCount?: number;
          frozenColumnCount?: number;
        };
      };
      conditionalFormats?: unknown[];
      bandedRanges?: unknown[];
    }>;
  };

  const ordersInfo = (meta.sheets ?? []).find((s) => s.properties?.title === ORDERS_TAB_NAME);
  const hasDashboard = (meta.sheets ?? []).some((s) => s.properties?.title === DASHBOARD_TAB_NAME);
  const hasPricing = (meta.sheets ?? []).some((s) => s.properties?.title === PRICING_TAB_NAME);

  const ordersCheck = ordersCheckRes.ok
    ? ((await ordersCheckRes.json()) as { values?: string[][] })
    : { values: [] };
  const currentHeader = ordersCheck.values?.[0] ?? [];
  const headerMatches =
    currentHeader.length === ORDERS_HEADERS.length &&
    ORDERS_HEADERS.every((h, idx) => String(currentHeader[idx] ?? '').trim() === h);

  const needsStyling =
    !ordersInfo ||
    !hasDashboard ||
    !hasPricing ||
    !headerMatches ||
    (ordersInfo.properties?.gridProperties?.columnCount ?? 0) !== ORDERS_HEADERS.length ||
    (ordersInfo.properties?.gridProperties?.frozenRowCount ?? 0) < 1 ||
    (ordersInfo.properties?.gridProperties?.frozenColumnCount ?? 0) < 2 ||
    (ordersInfo.conditionalFormats?.length ?? 0) < 6 ||
    (ordersInfo.bandedRanges?.length ?? 0) === 0;

  if (needsStyling) {
    await applyMasterSheetsStyling(accessToken, spreadsheetId);
  }
}

export async function fetchPricingFromSheets(): Promise<{
  config: PricingConfig;
  source: 'sheets' | 'fallback';
  warning?: string;
}> {
  if (!isGoogleOAuthConfigured() || !process.env.SPREADSHEET_ID?.trim()) {
    return {
      config: DEFAULT_PRICING_CONFIG,
      source: 'fallback',
      warning: 'Menggunakan tarif default (Google OAuth belum diisi di .env).',
    };
  }

  try {
    const accessToken = await getGoogleAccessToken();
    await ensureMasterSheets(accessToken);

    const spreadsheetId = process.env.SPREADSHEET_ID.trim();
    const res = await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${PRICING_TAB_NAME}'!A2:B20`)}`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    );

    if (!res.ok) {
      throw new Error(`Sheets read HTTP ${res.status}`);
    }

    const data = (await res.json()) as { values?: string[][] };
    const rows = data.values ?? [];
    const kv = new Map<string, string>();
    for (const row of rows) {
      const key = String(row[0] ?? '').trim().toLowerCase();
      if (key) kv.set(key, String(row[1] ?? ''));
    }

    const config: PricingConfig = {
      price1Warna: parseNumericCell(kv.get('bundle_1_warna'), DEFAULT_PRICING_CONFIG.price1Warna),
      price2Warna: parseNumericCell(kv.get('bundle_2_warna'), DEFAULT_PRICING_CONFIG.price2Warna),
      jumboStepFee: parseNumericCell(kv.get('jumbo_step_fee'), DEFAULT_PRICING_CONFIG.jumboStepFee),
      dpPercent: Math.max(
        1,
        Math.min(99, parseNumericCell(kv.get('dp_percent'), DEFAULT_PRICING_CONFIG.dpPercent))
      ),
    };

    return { config, source: 'sheets' };
  } catch (err) {
    console.error('Gagal mengambil tarif dari Google Sheets:', err);
    return {
      config: DEFAULT_PRICING_CONFIG,
      source: 'fallback',
      warning: err instanceof Error ? err.message : 'Gagal membaca Google Sheets.',
    };
  }
}

export async function appendOrderRowToSheets(rowValues: Array<string | number>): Promise<void> {
  const accessToken = await getGoogleAccessToken();
  await ensureMasterSheets(accessToken);
  const spreadsheetId = process.env.SPREADSHEET_ID?.trim();
  if (!spreadsheetId) throw new Error('SPREADSHEET_ID belum diatur.');

  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A:Y`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ values: [rowValues] }),
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal menambahkan baris pesanan ke Google Sheets (${res.status}): ${errText}`);
  }
}

export interface OrderInvoiceRecord {
  rowNumber: number;
  timestamp: string;
  invoiceNo: string;
  customerEmail: string;
  customerName: string;
  customerWa: string;
  groupName: string;
  menuLabel: string;
  colorDisplay: string;
  totalPcs: number;
  sizeSummary: string;
  jumboSummary: string;
  grandTotal: number;
  payableWithUniqueCode: number;
  remainingBalance: number;
  paymentStatus: string;
}

function parseSheetNumber(raw: unknown): number {
  if (typeof raw === 'number' && Number.isFinite(raw)) return Math.round(raw);
  const cleaned = String(raw ?? '').replace(/[^\d-]/g, '').trim();
  if (!cleaned) return 0;
  const parsed = Number.parseInt(cleaned, 10);
  return Number.isFinite(parsed) ? parsed : 0;
}

function formatSheetTimestamp(raw: unknown): string {
  if (typeof raw === 'number' && Number.isFinite(raw) && raw > 30000 && raw < 100000) {
    // Google Sheets serial dates represent spreadsheet-local time relative to 1899-12-30
    const d = new Date(Math.round((raw - 25569) * 86400 * 1000));
    const pad = (n: number) => String(n).padStart(2, '0');
    return `${pad(d.getUTCDate())}/${pad(d.getUTCMonth() + 1)}/${d.getUTCFullYear()} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`;
  }
  return String(raw ?? '').trim();
}

export async function fetchOrdersFromSheets(): Promise<OrderInvoiceRecord[]> {
  const accessToken = await getGoogleAccessToken();
  await ensureMasterSheets(accessToken);
  const spreadsheetId = process.env.SPREADSHEET_ID?.trim();
  if (!spreadsheetId) throw new Error('SPREADSHEET_ID belum diatur.');

  const res = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A2:Y1000`)}?valueRenderOption=UNFORMATTED_VALUE`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal membaca daftar pesanan dari Google Sheets (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { values?: Array<Array<string | number>> };
  const rows = data.values ?? [];

  const records: OrderInvoiceRecord[] = [];
  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    if (!row || row.length === 0) continue;
    const timestamp = formatSheetTimestamp(row[0]);
    const invoiceNo = String(row[1] ?? '').trim();
    if (!timestamp && !invoiceNo) continue;

    const isV2 = String(row[2] ?? '').includes('@');
    if (isV2) {
      records.push({
        rowNumber: i + 2,
        timestamp,
        invoiceNo,
        customerEmail: String(row[2] ?? '').trim(),
        customerName: String(row[3] ?? '').trim(),
        customerWa: String(row[4] ?? '').trim(),
        groupName: String(row[5] ?? '').trim(),
        menuLabel: String(row[6] ?? '').trim(),
        colorDisplay: String(row[7] ?? '').trim(),
        totalPcs: parseSheetNumber(row[8]),
        sizeSummary: '-',
        jumboSummary: String(row[9] ?? '').trim(),
        grandTotal: parseSheetNumber(row[18]),
        payableWithUniqueCode: parseSheetNumber(row[19]),
        remainingBalance: parseSheetNumber(row[20]),
        paymentStatus: String(row[23] ?? '').trim(),
      });
    } else {
      // Legacy 17-column schema fallback (keeps initial test row readable)
      records.push({
        rowNumber: i + 2,
        timestamp,
        invoiceNo,
        customerName: String(row[2] ?? '').trim(),
        customerWa: String(row[3] ?? '').trim(),
        customerEmail: String(row[4] ?? '').trim(),
        groupName: String(row[5] ?? '').trim(),
        menuLabel: String(row[6] ?? '').trim(),
        colorDisplay: String(row[7] ?? '').trim(),
        totalPcs: parseSheetNumber(row[8]),
        sizeSummary: '-',
        jumboSummary: String(row[9] ?? '').trim(),
        grandTotal: parseSheetNumber(row[10]),
        payableWithUniqueCode: parseSheetNumber(row[12]),
        remainingBalance: parseSheetNumber(row[13]),
        paymentStatus: String(row[11] ?? '').trim(),
      });
    }
  }

  return records.reverse();
}

export async function deleteOrderRowFromSheets({
  rowNumber,
  invoiceNo,
}: {
  rowNumber: number;
  invoiceNo?: string;
}): Promise<{ deletedRowNumber: number; invoiceNo: string }> {
  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    throw new Error('Nomor baris pesanan tidak valid.');
  }

  const accessToken = await getGoogleAccessToken();
  const spreadsheetId = process.env.SPREADSHEET_ID?.trim();
  if (!spreadsheetId) throw new Error('SPREADSHEET_ID belum diatur.');

  await ensureMasterSheets(accessToken);

  const [metaRes, idsRes] = await Promise.all([
    fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(sheetId,title))`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    ),
    fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A2:B1000`)}?valueRenderOption=UNFORMATTED_VALUE`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
        cache: 'no-store',
      }
    ),
  ]);

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Gagal membaca metadata Google Sheets (${metaRes.status}): ${errText}`);
  }
  if (!idsRes.ok) {
    const errText = await idsRes.text();
    throw new Error(`Gagal membaca daftar pesanan Google Sheets (${idsRes.status}): ${errText}`);
  }

  const meta = (await metaRes.json()) as {
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };
  const ordersSheetId = meta.sheets?.find(
    (s) => s.properties?.title === ORDERS_TAB_NAME
  )?.properties?.sheetId;
  if (typeof ordersSheetId !== 'number') {
    throw new Error(`Tab "${ORDERS_TAB_NAME}" tidak ditemukan di Google Sheets.`);
  }

  const idsData = (await idsRes.json()) as { values?: Array<Array<string | number>> };
  const rows = idsData.values ?? [];
  const cleanInvoice = String(invoiceNo ?? '').trim();

  let targetRowNumber = -1;
  let matchedInvoiceNo = '';

  const hintedIdx = rowNumber - 2;
  if (hintedIdx >= 0 && hintedIdx < rows.length && rows[hintedIdx]) {
    const hintedInv = String(rows[hintedIdx][1] ?? '').trim();
    if (!cleanInvoice || hintedInv === cleanInvoice) {
      targetRowNumber = rowNumber;
      matchedInvoiceNo = hintedInv;
    }
  }

  if (targetRowNumber === -1 && cleanInvoice) {
    for (let i = 0; i < rows.length; i += 1) {
      const rowInv = String(rows[i]?.[1] ?? '').trim();
      if (rowInv === cleanInvoice) {
        targetRowNumber = i + 2;
        matchedInvoiceNo = rowInv;
        break;
      }
    }
  }

  if (targetRowNumber < 2) {
    throw new Error('ORDER_NOT_FOUND: Pesanan tidak ditemukan atau sudah dihapus.');
  }

  const delRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${accessToken}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        requests: [
          {
            deleteDimension: {
              range: {
                sheetId: ordersSheetId,
                dimension: 'ROWS',
                startIndex: targetRowNumber - 1,
                endIndex: targetRowNumber,
              },
            },
          },
        ],
      }),
      cache: 'no-store',
    }
  );

  if (!delRes.ok) {
    const errText = await delRes.text();
    throw new Error(`Gagal menghapus baris pesanan dari Google Sheets (${delRes.status}): ${errText}`);
  }

  return { deletedRowNumber: targetRowNumber, invoiceNo: matchedInvoiceNo };
}

export async function createDriveFolder(
  accessToken: string,
  name: string,
  parentId: string
): Promise<{ id: string; url: string }> {
  const res = await fetch(`${DRIVE_FILES_BASE}?fields=id,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      name,
      mimeType: 'application/vnd.google-apps.folder',
      parents: [parentId],
    }),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal membuat folder Google Drive "${name}" (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; webViewLink?: string };
  return {
    id: data.id,
    url: data.webViewLink || `https://drive.google.com/drive/folders/${data.id}`,
  };
}

export async function uploadSmallTextFile(
  accessToken: string,
  {
    name,
    parentId,
    mimeType,
    content,
  }: {
    name: string;
    parentId: string;
    mimeType: string;
    content: string;
  }
): Promise<{ id: string; url: string }> {
  const boundary = `abc-supply-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const metadata = JSON.stringify({
    name,
    parents: [parentId],
    mimeType,
  });

  const body =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${metadata}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: ${mimeType}; charset=UTF-8\r\n\r\n` +
    `${content}\r\n` +
    `--${boundary}--`;

  const res = await fetch(`${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengunggah ringkasan "${name}" (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; webViewLink?: string };
  return {
    id: data.id,
    url: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

export async function uploadBinaryFile(
  accessToken: string,
  {
    name,
    parentId,
    mimeType,
    buffer,
  }: {
    name: string;
    parentId: string;
    mimeType: string;
    buffer: Uint8Array | Buffer;
  }
): Promise<{ id: string; url: string }> {
  const boundary = `abc-supply-bin-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  const metadata = JSON.stringify({
    name,
    parents: [parentId],
    mimeType,
  });

  const prefix = Buffer.from(
    `--${boundary}\r\n` +
      `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
      `${metadata}\r\n` +
      `--${boundary}\r\n` +
      `Content-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const fileBytes = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
  const suffix = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const body = Buffer.concat([prefix, fileBytes, suffix]);

  const res = await fetch(`${DRIVE_UPLOAD_BASE}?uploadType=multipart&fields=id,webViewLink`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${accessToken}`,
      'Content-Type': `multipart/related; boundary=${boundary}`,
    },
    body,
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal mengunggah file biner "${name}" (${res.status}): ${errText}`);
  }

  const data = (await res.json()) as { id: string; webViewLink?: string };
  return {
    id: data.id,
    url: data.webViewLink || `https://drive.google.com/file/d/${data.id}/view`,
  };
}

/**
 * Initiates a Google Drive Resumable Upload session forwarding the browser's Origin header
 * so the browser can PUT large files directly to Google Drive without hitting Vercel's 4.5 MB limit.
 */
export async function initiateResumableUpload(
  accessToken: string,
  {
    name,
    parentId,
    mimeType,
    size,
    origin,
  }: {
    name: string;
    parentId: string;
    mimeType: string;
    size: number;
    origin?: string;
  }
): Promise<string> {
  const headers: Record<string, string> = {
    Authorization: `Bearer ${accessToken}`,
    'Content-Type': 'application/json; charset=UTF-8',
    'X-Upload-Content-Type': mimeType || 'application/octet-stream',
  };
  if (Number.isFinite(size) && size > 0) {
    headers['X-Upload-Content-Length'] = String(Math.round(size));
  }
  if (origin) {
    headers.Origin = origin;
  }

  const res = await fetch(`${DRIVE_UPLOAD_BASE}?uploadType=resumable`, {
    method: 'POST',
    headers,
    body: JSON.stringify({
      name,
      parents: [parentId],
    }),
    cache: 'no-store',
  });

  if (!res.ok) {
    const errText = await res.text();
    throw new Error(`Gagal membuat sesi Resumable Upload "${name}" (${res.status}): ${errText}`);
  }

  const uploadUrl = res.headers.get('location') || res.headers.get('Location');
  if (!uploadUrl) {
    throw new Error(`Google Drive tidak mengembalikan Location URL untuk "${name}".`);
  }
  return uploadUrl;
}

function csvEscape(val: unknown): string {
  const str = String(val ?? '');
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildVestProductionCsv({
  invoiceNo,
  groupName,
  menuLabel,
  colorPrimary,
  colorSecondary,
  members,
  jumboStepFee,
}: {
  invoiceNo: string;
  groupName: string;
  menuLabel: string;
  colorPrimary: string;
  colorSecondary?: string;
  members: Array<{ nama: string; jabatan: string; ukuran: VestSize }>;
  jumboStepFee: number;
}): string {
  const header = [
    'No',
    'Nama Lengkap',
    'Jabatan',
    'Ukuran',
    'Tambahan Jumbo',
    'Menu Vest',
    'Warna Utama',
    'Warna Kombinasi',
    'Nama Kelompok',
    'No. Invoice',
  ];

  const rows = members.map((m, idx) => {
    const extraFee = getJumboFee(m.ukuran, jumboStepFee);
    return [
      idx + 1,
      m.nama,
      m.jabatan,
      m.ukuran,
      extraFee > 0 ? formatIDR(extraFee) : 'Rp 0',
      menuLabel,
      colorPrimary,
      colorSecondary || '-',
      groupName,
      invoiceNo,
    ];
  });

  // Include UTF-8 BOM so Microsoft Excel / Google Sheets render cleanly
  return (
    '\uFEFF' +
    [header, ...rows].map((r) => r.map(csvEscape).join(',')).join('\r\n')
  );
}

export function buildLanyardSummaryText({
  invoiceNo,
  groupName,
  totalPcs,
  customerName,
  customerWa,
  createdAtLabel,
}: {
  invoiceNo: string;
  groupName: string;
  totalPcs: number;
  customerName: string;
  customerWa: string;
  createdAtLabel: string;
}): string {
  return [
    '=== RINGKASAN PRODUKSI LANYARD & ID CARD ===',
    `No. Invoice   : ${invoiceNo}`,
    `Nama Kelompok : ${groupName}`,
    `Total Cetak   : ${totalPcs} pcs`,
    `Nama Pemesan  : ${customerName}`,
    `No. WhatsApp  : ${customerWa}`,
    `Tanggal Order : ${createdAtLabel}`,
    '============================================',
  ].join('\r\n');
}
