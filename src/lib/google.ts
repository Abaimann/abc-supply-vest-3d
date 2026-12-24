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
  'Nama Pemesan',
  'WhatsApp',
  'Gmail',
  'Nama Kelompok',
  'Menu Vest',
  'Warna Vest',
  'Total Pcs',
  'Rincian Jumbo',
  'Total Harga',
  'Skema Pembayaran',
  'Nominal Bayar (+Kode Unik)',
  'Sisa Tagihan',
  'Status',
  'Link Folder Vest',
  'Link Folder Lanyard',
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
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}?fields=sheets.properties(sheetId,title)`,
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
    sheets?: Array<{ properties?: { sheetId?: number; title?: string } }>;
  };

  const existingTitles = new Set(
    (meta.sheets ?? [])
      .map((s) => s.properties?.title)
      .filter((t): t is string => Boolean(t))
  );

  const requests: Array<Record<string, unknown>> = [];
  if (!existingTitles.has(ORDERS_TAB_NAME)) {
    requests.push({
      addSheet: {
        properties: { title: ORDERS_TAB_NAME },
      },
    });
  }
  if (!existingTitles.has(PRICING_TAB_NAME)) {
    requests.push({
      addSheet: {
        properties: { title: PRICING_TAB_NAME },
      },
    });
  }

  if (requests.length > 0) {
    const batchRes = await fetch(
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

    if (!batchRes.ok) {
      const errText = await batchRes.text();
      throw new Error(`Gagal membuat tab Master Google Sheets (${batchRes.status}): ${errText}`);
    }
  }

  // Ensure Orders header row exists
  const ordersCheckRes = await fetch(
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A1:Q1`)}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
      cache: 'no-store',
    }
  );
  const ordersCheck = ordersCheckRes.ok
    ? ((await ordersCheckRes.json()) as { values?: string[][] })
    : { values: [] };

  if (!ordersCheck.values || ordersCheck.values.length === 0 || ordersCheck.values[0].length === 0) {
    await fetch(
      `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A1:Q1`)}?valueInputOption=RAW`,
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
    `${SHEETS_BASE}/${encodeURIComponent(spreadsheetId)}/values/${encodeURIComponent(`'${ORDERS_TAB_NAME}'!A:Q`)}:append?valueInputOption=USER_ENTERED&insertDataOption=INSERT_ROWS`,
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
