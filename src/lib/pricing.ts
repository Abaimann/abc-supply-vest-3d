export type VestMenuId = '1_warna' | '2_warna';
export type PaymentSchemeId = 'dp50' | 'lunas';

export interface VestMenuOption {
  id: VestMenuId;
  label: string;
  shortLabel: string;
  desc: string;
}

export interface VestColorOption {
  id: string;
  name: string;
  hex: string;
}

export type VestSize =
  | 'S'
  | 'M'
  | 'L'
  | 'XL'
  | 'XXL'
  | 'XXXL'
  | '4XL'
  | '5XL'
  | '6XL'
  | '7XL';

export interface OrderMemberInput {
  id?: string;
  nama: string;
  jabatan: string;
  ukuran: VestSize;
}

export interface PricingConfig {
  price1Warna: number;
  price2Warna: number;
  jumboStepFee: number;
  dpPercent: number;
}

export interface JumboBreakdownItem {
  size: VestSize;
  tier: number;
  count: number;
  feePerPcs: number;
  subtotal: number;
}

export interface OrderPricingResult {
  totalPcs: number;
  unitPrice: number;
  baseSubtotal: number;
  jumboBreakdown: JumboBreakdownItem[];
  totalJumboPcs: number;
  jumboSubtotal: number;
  grandTotal: number;
  payableBase: number;
  uniqueCode: number;
  payableWithUniqueCode: number;
  remainingBalance: number;
  dpPercentApplied: number;
  jumboSummaryText: string;
}

export const VEST_MENUS: VestMenuOption[] = [
  {
    id: '1_warna',
    label: 'Bundle Lanyard & Vest 1 Warna',
    shortLabel: '1 Warna',
    desc: 'Vest Ripstop 1 warna pilihan + furing jaring + bordir + Lanyard & ID Card.',
  },
  {
    id: '2_warna',
    label: 'Bundle Lanyard & Vest 2 Warna',
    shortLabel: '2 Warna',
    desc: 'Vest Ripstop kombinasi 2 warna (Utama + Kombinasi) + bordir + Lanyard & ID Card.',
  },
];

export const VEST_COLORS: VestColorOption[] = [
  { id: 'khaki', name: 'Khaki', hex: '#A69374' },
  { id: 'navy-blue', name: 'Navy Blue', hex: '#16243D' },
  { id: 'mahogany', name: 'Mahogany', hex: '#4A231E' },
  { id: 'merah-cabe', name: 'Merah Cabe', hex: '#B81D24' },
  { id: 'maroon', name: 'Maroon', hex: '#68091A' },
  { id: 'hijau-army', name: 'Hijau Army', hex: '#263523' },
  { id: 'abu-tua', name: 'Abu Tua', hex: '#3E4249' },
  { id: 'biru-benhur', name: 'Biru Benhur', hex: '#1B439B' },
];

export const VEST_SIZES: VestSize[] = [
  'S',
  'M',
  'L',
  'XL',
  'XXL',
  'XXXL',
  '4XL',
  '5XL',
  '6XL',
  '7XL',
];

export const DEFAULT_PRICING_CONFIG: PricingConfig = {
  price1Warna: 110000,
  price2Warna: 127500,
  jumboStepFee: 7000,
  dpPercent: 50,
};

const JUMBO_TIERS: Record<VestSize, number> = {
  S: 0,
  M: 0,
  L: 0,
  XL: 0,
  XXL: 0,
  XXXL: 1,
  '4XL': 2,
  '5XL': 3,
  '6XL': 4,
  '7XL': 5,
};

export function isValidVestSize(value: string): value is VestSize {
  return VEST_SIZES.includes(value as VestSize);
}

export function getJumboTier(size: VestSize): number {
  return JUMBO_TIERS[size] ?? 0;
}

export function getJumboFee(size: VestSize, jumboStepFee = DEFAULT_PRICING_CONFIG.jumboStepFee): number {
  return getJumboTier(size) * jumboStepFee;
}

export function getMenuLabel(menuId: VestMenuId): string {
  return VEST_MENUS.find((m) => m.id === menuId)?.label ?? VEST_MENUS[0].label;
}

export function formatIDR(amount: number): string {
  const safe = Math.round(Number.isFinite(amount) ? amount : 0);
  return `Rp ${safe.toLocaleString('id-ID')}`;
}

export function calculateOrderPricing({
  menuId,
  members,
  paymentScheme,
  pricingConfig = DEFAULT_PRICING_CONFIG,
  uniqueCode = 0,
}: {
  menuId: VestMenuId;
  members: Array<{ ukuran: VestSize }>;
  paymentScheme: PaymentSchemeId;
  pricingConfig?: PricingConfig;
  uniqueCode?: number;
}): OrderPricingResult {
  const cfg = pricingConfig;
  const totalPcs = members.length;
  const unitPrice = menuId === '2_warna' ? cfg.price2Warna : cfg.price1Warna;
  const baseSubtotal = totalPcs * unitPrice;

  const jumboCountMap = new Map<VestSize, number>();
  for (const m of members) {
    const tier = getJumboTier(m.ukuran);
    if (tier > 0) {
      jumboCountMap.set(m.ukuran, (jumboCountMap.get(m.ukuran) ?? 0) + 1);
    }
  }

  const jumboBreakdown: JumboBreakdownItem[] = [];
  for (const size of VEST_SIZES) {
    const count = jumboCountMap.get(size) ?? 0;
    if (count > 0) {
      const tier = getJumboTier(size);
      const feePerPcs = tier * cfg.jumboStepFee;
      jumboBreakdown.push({
        size,
        tier,
        count,
        feePerPcs,
        subtotal: count * feePerPcs,
      });
    }
  }

  const totalJumboPcs = jumboBreakdown.reduce((sum, item) => sum + item.count, 0);
  const jumboSubtotal = jumboBreakdown.reduce((sum, item) => sum + item.subtotal, 0);
  const grandTotal = baseSubtotal + jumboSubtotal;

  const dpPercentApplied = paymentScheme === 'dp50' ? Math.max(1, Math.min(99, cfg.dpPercent || 50)) : 100;
  const payableBase =
    paymentScheme === 'dp50'
      ? Math.round((grandTotal * dpPercentApplied) / 100)
      : grandTotal;

  const safeUniqueCode = totalPcs > 0 ? Math.max(0, Math.round(uniqueCode)) : 0;
  const payableWithUniqueCode = payableBase + safeUniqueCode;
  const remainingBalance = paymentScheme === 'dp50' ? Math.max(0, grandTotal - payableBase) : 0;

  const jumboSummaryText =
    jumboBreakdown.length === 0
      ? 'Tidak ada ukuran jumbo (S-XXL)'
      : jumboBreakdown
          .map((item) => `${item.count}x ${item.size} (+${formatIDR(item.subtotal)})`)
          .join(', ');

  return {
    totalPcs,
    unitPrice,
    baseSubtotal,
    jumboBreakdown,
    totalJumboPcs,
    jumboSubtotal,
    grandTotal,
    payableBase,
    uniqueCode: safeUniqueCode,
    payableWithUniqueCode,
    remainingBalance,
    dpPercentApplied,
    jumboSummaryText,
  };
}

export function buildSizeBreakdown(members: Array<{ ukuran: VestSize }>): {
  items: Array<{ size: VestSize; count: number }>;
  summaryText: string;
} {
  const counts = new Map<VestSize, number>();
  for (const m of members) {
    counts.set(m.ukuran, (counts.get(m.ukuran) ?? 0) + 1);
  }
  const items: Array<{ size: VestSize; count: number }> = [];
  for (const size of VEST_SIZES) {
    const count = counts.get(size) ?? 0;
    if (count > 0) items.push({ size, count });
  }
  const summaryText =
    items.length === 0
      ? '-'
      : items.map((item) => `${item.size}: ${item.count}`).join(', ');
  return { items, summaryText };
}

export function normalizeIndoPhone(raw: string): string {
  const digits = String(raw || '').replace(/[^\d]/g, '');
  if (!digits) return '';
  if (digits.startsWith('62')) return digits;
  if (digits.startsWith('0')) return `62${digits.slice(1)}`;
  if (digits.startsWith('8')) return `62${digits}`;
  return digits;
}

export function isValidIndoPhone(raw: string): boolean {
  const normalized = normalizeIndoPhone(raw);
  return /^628\d{7,12}$/.test(normalized);
}

export function isValidEmail(raw: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(raw || '').trim());
}

export function generateUniqueCode(): number {
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const arr = new Uint16Array(1);
    globalThis.crypto.getRandomValues(arr);
    return 101 + (arr[0] % 899);
  }
  return 101 + Math.floor(Math.random() * 899);
}

export function generateInvoiceNumber(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Jakarta',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const y = parts.find((p) => p.type === 'year')?.value ?? '2026';
  const m = parts.find((p) => p.type === 'month')?.value ?? '01';
  const d = parts.find((p) => p.type === 'day')?.value ?? '01';

  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  if (typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.getRandomValues === 'function') {
    const bytes = new Uint8Array(4);
    globalThis.crypto.getRandomValues(bytes);
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[bytes[i] % chars.length];
    }
  } else {
    for (let i = 0; i < 4; i += 1) {
      suffix += chars[Math.floor(Math.random() * chars.length)];
    }
  }

  return `ABC-${y}${m}${d}-${suffix}`;
}

export function formatJakartaDateTime(now: Date = new Date()): string {
  return (
    new Intl.DateTimeFormat('id-ID', {
      timeZone: 'Asia/Jakarta',
      dateStyle: 'long',
      timeStyle: 'short',
    }).format(now) + ' WIB'
  );
}

export function sanitizeFolderName(name: string): string {
  return (
    String(name || 'Pesanan')
      .replace(/[\\/:*?"<>|]+/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, 80) || 'Pesanan'
  );
}

export function extractFileExt(fileName: string, fallback = 'bin'): string {
  const base = String(fileName || '').split(/[/\\]/).pop() || '';
  const idx = base.lastIndexOf('.');
  if (idx <= 0 || idx === base.length - 1) return fallback;
  const ext = base.slice(idx + 1).toLowerCase().replace(/[^a-z0-9]/g, '');
  return ext || fallback;
}

export function buildWhatsAppUrl(adminWaRaw: string, message: string): string {
  const digits = normalizeIndoPhone(adminWaRaw);
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}
