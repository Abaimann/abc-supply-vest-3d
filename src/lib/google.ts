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
export const PRICING_TAB_NAME = 'Pengaturan Harga';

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
  'Rekap Ukuran',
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

export async function ensureMasterSheets(accessToken: string): Promise<void> {
  const spreadsheetId = process.env.SPREADSHEET_ID?.trim();
  if (!spreadsheetId) {
    throw new Error('SPREADSHEET_ID belum diatur.');
  }

  const metaRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets(properties(sheetId,title,gridProperties),conditionalFormats)`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );

  if (!metaRes.ok) {
    const errText = await metaRes.text();
    throw new Error(`Gagal membaca metadata Google Sheets (${metaRes.status}): ${errText}`);
  }

  const meta = (await metaRes.json()) as {
    sheets?: Array<{
      properties?: {
        sheetId?: number;
        title?: string;
        gridProperties?: { rowCount?: number; columnCount?: number; frozenRowCount?: number };
      };
      conditionalFormats?: unknown[];
    }>;
  };

  const sheetMap = new Map<
    string,
    {
      sheetId: number;
      rowCount: number;
      columnCount: number;
      frozenRowCount: number;
      conditionalFormatsCount: number;
    }
  >();
  for (const s of meta.sheets ?? []) {
    const title = s.properties?.title;
    const sheetId = s.properties?.sheetId;
    if (!title || typeof sheetId !== 'number') continue;
    sheetMap.set(title, {
      sheetId,
      rowCount: s.properties?.gridProperties?.rowCount ?? 1000,
      columnCount: s.properties?.gridProperties?.columnCount ?? 26,
      frozenRowCount: s.properties?.gridProperties?.frozenRowCount ?? 0,
      conditionalFormatsCount: Array.isArray(s.conditionalFormats)
        ? s.conditionalFormats.length
        : 0,
    });
  }

  const createRequests: Array<Record<string, unknown>> = [];
  if (!sheetMap.has(ORDERS_TAB_NAME)) {
    createRequests.push({
      addSheet: {
        properties: {
          title: ORDERS_TAB_NAME,
          gridProperties: { rowCount: 1000, columnCount: ORDERS_HEADERS.length },
        },
      },
    });
  }
  if (!sheetMap.has(PRICING_TAB_NAME)) {
    createRequests.push({
      addSheet: {
        properties: { title: PRICING_TAB_NAME },
      },
    });
  }

  if (createRequests.length > 0) {
    const batchRes = await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: createRequests }),
        cache: 'no-store',
      }
    );

    if (!batchRes.ok) {
      const errText = await batchRes.text();
      throw new Error(`Gagal membuat tab Master Google Sheets (${batchRes.status}): ${errText}`);
    }

    const createdData = (await batchRes.json()) as {
      replies?: Array<{
        addSheet?: {
          properties?: {
            sheetId?: number;
            title?: string;
            gridProperties?: { rowCount?: number; columnCount?: number; frozenRowCount?: number };
          };
        };
      }>;
    };
    for (const reply of createdData.replies ?? []) {
      const props = reply.addSheet?.properties;
      if (props?.title && typeof props.sheetId === 'number') {
        sheetMap.set(props.title, {
          sheetId: props.sheetId,
          rowCount: props.gridProperties?.rowCount ?? 1000,
          columnCount: props.gridProperties?.columnCount ?? ORDERS_HEADERS.length,
          frozenRowCount: props.gridProperties?.frozenRowCount ?? 0,
          conditionalFormatsCount: 0,
        });
      }
    }
  }

  // Ensure Orders header row (A1:Z1) matches the 26-column production schema
  const ordersCheckRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A1:Z1`)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );
  const ordersCheck = ordersCheckRes.ok
    ? ((await ordersCheckRes.json()) as { values?: string[][] })
    : { values: [] };

  const currentHeader = ordersCheck.values?.[0] ?? [];
  const headerMatches =
    currentHeader.length === ORDERS_HEADERS.length &&
    ORDERS_HEADERS.every((h, idx) => String(currentHeader[idx] ?? '').trim() === h);

  const ordersInfo = sheetMap.get(ORDERS_TAB_NAME);
  if (ordersInfo && ordersInfo.columnCount < ORDERS_HEADERS.length) {
    await fetch(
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
              updateSheetProperties: {
                properties: {
                  sheetId: ordersInfo.sheetId,
                  gridProperties: { columnCount: ORDERS_HEADERS.length },
                },
                fields: 'gridProperties.columnCount',
              },
            },
          ],
        }),
        cache: 'no-store',
      }
    );
    ordersInfo.columnCount = ORDERS_HEADERS.length;
  }

  if (!headerMatches) {
    await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A1:Z1`)}?valueInputOption=RAW`,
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
  }

  // Apply frozen header, maroon header style, Rupiah format, dropdowns, and color rules on Orders
  if (ordersInfo && (!headerMatches || ordersInfo.conditionalFormatsCount === 0 || ordersInfo.frozenRowCount < 1)) {
    const sid = ordersInfo.sheetId;
    const maxRow = Math.max(ordersInfo.rowCount, 1000);
    const formatRequests: Array<Record<string, unknown>> = [
      // Freeze header row
      {
        updateSheetProperties: {
          properties: {
            sheetId: sid,
            gridProperties: { frozenRowCount: 1 },
          },
          fields: 'gridProperties.frozenRowCount',
        },
      },
      // Style header row A1:Z1 (deep maroon fill, bold white centered text, wrap)
      {
        repeatCell: {
          range: {
            sheetId: sid,
            startRowIndex: 0,
            endRowIndex: 1,
            startColumnIndex: 0,
            endColumnIndex: ORDERS_HEADERS.length,
          },
          cell: {
            userEnteredFormat: {
              backgroundColor: { red: 0.478, green: 0.047, blue: 0.094 },
              textFormat: {
                foregroundColor: { red: 1, green: 1, blue: 1 },
                bold: true,
              },
              horizontalAlignment: 'CENTER',
              verticalAlignment: 'MIDDLE',
              wrapStrategy: 'WRAP',
            },
          },
          fields:
            'userEnteredFormat(backgroundColor,textFormat,horizontalAlignment,verticalAlignment,wrapStrategy)',
        },
      },
      // Format currency columns T2:V (Total Harga, Nominal Bayar, Sisa Tagihan)
      {
        repeatCell: {
          range: {
            sheetId: sid,
            startRowIndex: 1,
            endRowIndex: maxRow,
            startColumnIndex: 19,
            endColumnIndex: 22,
          },
          cell: {
            userEnteredFormat: {
              numberFormat: {
                type: 'CURRENCY',
                pattern: '"Rp "#,##0',
              },
            },
          },
          fields: 'userEnteredFormat.numberFormat',
        },
      },
      // Dropdown Status Vest & Status Lanyard (W2:X)
      {
        setDataValidation: {
          range: {
            sheetId: sid,
            startRowIndex: 1,
            endRowIndex: maxRow,
            startColumnIndex: 22,
            endColumnIndex: 24,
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
      // Dropdown Keterangan Bayar (Y2:Y)
      {
        setDataValidation: {
          range: {
            sheetId: sid,
            startRowIndex: 1,
            endRowIndex: maxRow,
            startColumnIndex: 24,
            endColumnIndex: 25,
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
      },
    ];

    if (ordersInfo.conditionalFormatsCount === 0) {
      const statusRange = {
        sheetId: sid,
        startRowIndex: 1,
        endRowIndex: maxRow,
        startColumnIndex: 22,
        endColumnIndex: 25,
      };
      const addRule = (
        type: 'TEXT_EQ' | 'TEXT_CONTAINS',
        value: string,
        bg: { red: number; green: number; blue: number },
        fg: { red: number; green: number; blue: number },
        index: number
      ) => ({
        addConditionalFormatRule: {
          index,
          rule: {
            ranges: [statusRange],
            booleanRule: {
              condition: {
                type,
                values: [{ userEnteredValue: value }],
              },
              format: {
                backgroundColor: bg,
                textFormat: { foregroundColor: fg, bold: true },
              },
            },
          },
        },
      });

      const greenBg = { red: 0.718, green: 0.882, blue: 0.804 };
      const greenFg = { red: 0.059, green: 0.325, blue: 0.184 };
      const blueBg = { red: 0.812, green: 0.886, blue: 0.953 };
      const blueFg = { red: 0.067, green: 0.255, blue: 0.451 };
      const yellowBg = { red: 1, green: 0.949, blue: 0.8 };
      const yellowFg = { red: 0.498, green: 0.376, blue: 0 };
      const redBg = { red: 0.957, green: 0.8, blue: 0.8 };
      const redFg = { red: 0.561, green: 0.075, blue: 0.075 };

      formatRequests.push(
        addRule('TEXT_EQ', 'CLEAR', greenBg, greenFg, 0),
        addRule('TEXT_EQ', 'LUNAS', greenBg, greenFg, 1),
        addRule('TEXT_EQ', 'PROSES', blueBg, blueFg, 2),
        addRule('TEXT_EQ', 'DP', blueBg, blueFg, 3),
        addRule('TEXT_EQ', 'WAITING', yellowBg, yellowFg, 4),
        addRule('TEXT_CONTAINS', 'BELUM BAYAR', redBg, redFg, 5)
      );
    }

    const fmtRes = await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}:batchUpdate`,
      {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ requests: formatRequests }),
        cache: 'no-store',
      }
    );
    if (!fmtRes.ok) {
      const errText = await fmtRes.text();
      console.error(`Gagal menerapkan formatting Google Sheets (${fmtRes.status}):`, errText);
    }
  }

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
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A:Z`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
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
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A2:Z1000`)}?valueRenderOption=UNFORMATTED_VALUE`,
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
        sizeSummary: String(row[9] ?? '').trim(),
        jumboSummary: String(row[10] ?? '').trim(),
        grandTotal: parseSheetNumber(row[19]),
        payableWithUniqueCode: parseSheetNumber(row[20]),
        remainingBalance: parseSheetNumber(row[21]),
        paymentStatus: String(row[24] ?? '').trim(),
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
