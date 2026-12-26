'use client';

import type { OrderInvoiceRecord } from '@/lib/google';
import { formatIDR, PricingConfig } from '@/lib/pricing';

export type InvoiceStatus = 'DP' | 'LUNAS';
export type PaymentStage = 1 | 2;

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

export default function InvoicePrintPreview({
  order,
  pricing,
  status,
  paymentStage,
}: {
  order: OrderInvoiceRecord;
  pricing: PricingConfig;
  status: InvoiceStatus;
  paymentStage: PaymentStage;
}) {
  const is2Warna = /2\s*warna/i.test(order.menuLabel);
  const unitPrice = is2Warna ? pricing.price2Warna : pricing.price1Warna;
  const baseSubtotal = order.totalPcs * unitPrice;
  const jumboSubtotal = Math.max(0, order.grandTotal - baseSubtotal);
  const dpBase = Math.round(order.grandTotal * (pricing.dpPercent / 100));
  const pelunasanBase = Math.max(0, order.grandTotal - dpBase);
  const jumboQty = parseJumboQty(order.jumboSummary);

  const hasJumbo =
    jumboSubtotal > 0 ||
    (order.jumboSummary &&
      order.jumboSummary !== '-' &&
      !/tidak ada/i.test(order.jumboSummary));

  const printDate = getTodayJakarta();

  const stageLabel =
    status === 'DP'
      ? `Pembayaran ke-${paymentStage} (DP ${pricing.dpPercent}%)`
      : paymentStage === 2
        ? 'Pembayaran ke-2 (Pelunasan)'
        : 'Pembayaran ke-1 (Lunas 100%)';

  const stamp =
    status === 'DP'
      ? {
          main: 'DP DITERIMA',
          sub: `PEMBAYARAN KE-${paymentStage}`,
          border: 'border-blue-700',
          text: 'text-blue-800',
          bg: 'bg-blue-50/90',
        }
      : {
          main: 'LUNAS',
          sub: `PEMBAYARAN KE-${paymentStage}`,
          border: 'border-emerald-700',
          text: 'text-emerald-800',
          bg: 'bg-emerald-50/90',
        };

  return (
    <article
      className="invoice-print-sheet mx-auto flex w-full max-w-[210mm] flex-col overflow-hidden rounded-lg border border-black/15 bg-white font-edgy text-[#151417] shadow-2xl sm:min-h-[297mm]"
      aria-label={`Invoice ${order.invoiceNo} - ${status}`}
    >
      {/* Top Deep Maroon Accent Strip */}
      <div className="h-2.5 w-full bg-[#7a0c18]" />

      {/* Dark Obsidian Symmetrical Header */}
      <header className="border-b-[3px] border-[#f0c441] bg-[#151417] px-7 py-6 text-white sm:px-10 sm:py-7 print:px-10 print:py-7">
        <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:items-center print:grid-cols-2 print:items-center">
          <div className="min-w-0">
            <p className="font-brand text-2xl leading-none tracking-[0.14em] text-[#f0c441]">
              ABC SUPPLY
            </p>
            <p className="mt-2 whitespace-nowrap text-[9.5px] font-semibold uppercase tracking-[0.15em] text-neutral-300 sm:text-[10px] print:text-[10px]">
              Custom Apparel · Vest · Lanyard · ID Card
            </p>
            <div className="mt-3 space-y-0.5 text-[11px] leading-relaxed text-neutral-400">
              <p>Cirebon, Jawa Barat · Indonesia</p>
              <p>WA: +62 819-5836-9057 · abcsupply777@gmail.com</p>
            </div>
          </div>

          <div className="flex min-w-0 flex-col items-start sm:items-end print:items-end">
            <h1 className="whitespace-nowrap font-rebel text-xl font-extrabold leading-none tracking-tight text-white sm:text-2xl print:text-2xl">
              INVOICE PEMBAYARAN
            </h1>
            <span
              className={`mt-2 inline-block whitespace-nowrap rounded px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                status === 'LUNAS'
                  ? 'bg-emerald-500/20 text-emerald-300'
                  : 'bg-blue-500/20 text-blue-300'
              }`}
            >
              {status} · {stageLabel}
            </span>
            <div className="mt-3 inline-flex flex-col gap-0.5 rounded border border-[#f0c441]/45 bg-white/5 px-3.5 py-1.5 sm:items-end print:items-end">
              <span className="text-[9px] font-semibold uppercase tracking-[0.18em] text-neutral-400">
                Nomor Invoice
              </span>
              <span className="font-mono text-sm font-bold tracking-wider text-[#f0c441]">
                {order.invoiceNo || '-'}
              </span>
            </div>
          </div>
        </div>
      </header>

      {/* Body */}
      <div className="flex flex-1 flex-col px-7 py-5 sm:px-10 sm:py-6 print:px-10 print:py-6">
        {/* Mirror-Matched Client & Transaction Cards */}
        <section className="grid grid-cols-1 gap-5 sm:grid-cols-2 sm:items-stretch print:grid-cols-2 print:items-stretch">
          <div className="flex flex-col justify-between rounded-lg border border-[#e2ddd3] bg-[#faf8f4] p-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a0c18]">
                Ditagihkan Kepada
              </p>
              <p className="mt-1.5 font-rebel text-[15px] font-bold leading-snug text-[#151417]">
                {order.groupName || '-'}
              </p>
            </div>
            <dl className="mt-3 space-y-1.5 border-t border-[#e6e1d7] pt-3 text-xs text-[#3b3732]">
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-[#726b61]">Pemesan</dt>
                <dd className="text-right font-semibold text-[#151417]">
                  {order.customerName || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-[#726b61]">WhatsApp</dt>
                <dd className="text-right font-medium tabular-nums">
                  {order.customerWa || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-[#726b61]">Email</dt>
                <dd className="break-all text-right font-medium">
                  {order.customerEmail || '-'}
                </dd>
              </div>
            </dl>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-[#e2ddd3] bg-[#faf8f4] p-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a0c18]">
                Rincian Transaksi
              </p>
              <p className="mt-1.5 font-rebel text-[15px] font-bold leading-snug text-[#151417]">
                Pembayaran ke-{paymentStage} ({status})
              </p>
            </div>
            <dl className="mt-3 space-y-1.5 border-t border-[#e6e1d7] pt-3 text-xs text-[#3b3732]">
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-[#726b61]">Tanggal Order</dt>
                <dd className="text-right font-semibold text-[#151417]">
                  {order.timestamp || '-'}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-[#726b61]">Tanggal Cetak</dt>
                <dd className="text-right font-semibold text-[#151417]">
                  {printDate}
                </dd>
              </div>
              <div className="flex justify-between gap-3">
                <dt className="shrink-0 text-[#726b61]">Metode</dt>
                <dd className="text-right font-semibold text-[#151417]">
                  QRIS Dinamis
                </dd>
              </div>
            </dl>
          </div>
        </section>

        {/* Responsive Itemized Section: Stacked Cards on Mobile, Symmetrical Table on Desktop/Print */}
        <section className="mt-6 overflow-hidden rounded-lg border border-[#151417]">
          {/* Mobile Stacked Card Layout */}
          <div className="block sm:hidden print:hidden">
            <div className="bg-[#151417] px-4 py-2.5 text-[10px] font-bold uppercase tracking-[0.14em] text-[#f0c441]">
              Rincian Item Pesanan
            </div>
            <div className="bg-white p-4">
              <p className="font-rebel text-sm font-bold leading-snug text-[#151417]">
                {order.menuLabel || 'Bundle Lanyard & Vest'}
              </p>
              <p className="mt-1 text-xs leading-relaxed text-[#5c554c]">
                Warna Vest:{' '}
                <strong className="text-[#151417]">
                  {order.colorDisplay || '-'}
                </strong>
              </p>
              <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#ece7de] pt-2.5 text-[11px]">
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#726b61]">
                    Qty
                  </p>
                  <p className="mt-0.5 font-semibold tabular-nums text-[#151417]">
                    {order.totalPcs} pcs
                  </p>
                </div>
                <div>
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#726b61]">
                    Harga Satuan
                  </p>
                  <p className="mt-0.5 whitespace-nowrap tabular-nums text-[#151417]">
                    {formatIDR(unitPrice)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[10px] font-semibold uppercase tracking-wider text-[#726b61]">
                    Subtotal
                  </p>
                  <p className="mt-0.5 whitespace-nowrap font-bold tabular-nums text-[#151417]">
                    {formatIDR(baseSubtotal > 0 ? baseSubtotal : order.grandTotal)}
                  </p>
                </div>
              </div>
            </div>

            {hasJumbo && (
              <div className="border-t border-[#e2ddd3] bg-[#faf8f4] p-4">
                <p className="text-xs font-bold leading-snug text-[#151417]">
                  Tambahan Ukuran Jumbo (XXXL+)
                </p>
                <p className="mt-1 text-xs leading-relaxed text-[#5c554c]">
                  {order.jumboSummary}
                </p>
                <div className="mt-3 grid grid-cols-3 gap-2 border-t border-[#e6e1d7] pt-2.5 text-[11px]">
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#726b61]">
                      Qty
                    </p>
                    <p className="mt-0.5 font-semibold tabular-nums text-[#3b3732]">
                      {jumboQty > 0 ? `${jumboQty} pcs` : '—'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#726b61]">
                      Tarif
                    </p>
                    <p className="mt-0.5 text-[#5c554c]">Sesuai tingkat</p>
                  </div>
                  <div className="text-right">
                    <p className="text-[10px] font-semibold uppercase tracking-wider text-[#726b61]">
                      Subtotal
                    </p>
                    <p className="mt-0.5 whitespace-nowrap font-bold tabular-nums text-[#151417]">
                      {formatIDR(jumboSubtotal)}
                    </p>
                  </div>
                </div>
              </div>
            )}
          </div>

          {/* Desktop & Print Fixed-Column Table */}
          <div className="hidden sm:block print:block">
            <table className="w-full table-fixed border-collapse text-left text-xs">
              <thead>
                <tr className="bg-[#151417] text-[10px] font-bold uppercase tracking-[0.14em] text-[#f0c441]">
                  <th className="w-[48%] px-4 py-3">Deskripsi Item</th>
                  <th className="w-[14%] px-3 py-3 text-center">Qty</th>
                  <th className="w-[19%] px-3 py-3 text-right">Harga Satuan</th>
                  <th className="w-[19%] px-4 py-3 text-right">Subtotal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#e2ddd3] text-[#151417]">
                <tr>
                  <td className="px-4 py-3.5 align-top">
                    <p className="font-rebel text-sm font-bold text-[#151417]">
                      {order.menuLabel || 'Bundle Lanyard & Vest'}
                    </p>
                    <p className="mt-1 text-[11px] text-[#5c554c]">
                      Warna Vest:{' '}
                      <strong className="text-[#151417]">
                        {order.colorDisplay || '-'}
                      </strong>
                    </p>
                  </td>
                  <td className="px-3 py-3.5 text-center align-top font-semibold tabular-nums">
                    {order.totalPcs} pcs
                  </td>
                  <td className="px-3 py-3.5 text-right align-top tabular-nums">
                    {formatIDR(unitPrice)}
                  </td>
                  <td className="px-4 py-3.5 text-right align-top font-bold tabular-nums">
                    {formatIDR(baseSubtotal > 0 ? baseSubtotal : order.grandTotal)}
                  </td>
                </tr>

                {hasJumbo && (
                  <tr className="bg-[#faf8f4]">
                    <td className="px-4 py-3 align-top">
                      <p className="font-semibold text-[#151417]">
                        Tambahan Ukuran Jumbo (XXXL+)
                      </p>
                      <p className="mt-0.5 text-[11px] text-[#5c554c]">
                        {order.jumboSummary}
                      </p>
                    </td>
                    <td className="px-3 py-3 text-center align-top font-semibold tabular-nums text-[#3b3732]">
                      {jumboQty > 0 ? `${jumboQty} pcs` : '—'}
                    </td>
                    <td className="px-3 py-3 text-right align-top text-[#5c554c]">
                      Sesuai tingkat
                    </td>
                    <td className="px-4 py-3 text-right align-top font-bold tabular-nums">
                      {formatIDR(jumboSubtotal)}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </section>

        {/* Symmetrical 50/50 Stamp & Financial Summary */}
        <section className="mt-6 grid grid-cols-1 gap-5 sm:grid-cols-2 sm:items-stretch print:grid-cols-2 print:items-stretch">
          <div className="flex flex-col justify-between gap-4 rounded-lg border border-[#e2ddd3] bg-[#faf8f4] p-4">
            <div className="flex flex-1 items-center justify-center py-2">
              <div
                className={`-rotate-2 inline-flex flex-col items-center rounded-md border-[3px] border-double px-6 py-2.5 ${stamp.border} ${stamp.bg}`}
              >
                <span
                  className={`font-rebel text-xl font-extrabold tracking-[0.14em] ${stamp.text}`}
                >
                  {stamp.main}
                </span>
                <span
                  className={`mt-0.5 text-[9px] font-bold tracking-[0.2em] ${stamp.text}`}
                >
                  {stamp.sub}
                </span>
              </div>
            </div>

            <div className="border-t border-[#e2ddd3] pt-3 text-[11px] leading-relaxed text-[#4b463f]">
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a0c18]">
                Catatan
              </p>
              <p className="mt-1">
                {status === 'DP'
                  ? `Uang muka (DP ${pricing.dpPercent}%) telah diterima. Sisa pelunasan sebesar ${formatIDR(pelunasanBase)} dibayarkan saat produksi selesai / sebelum pengiriman.`
                  : 'Seluruh tagihan pesanan telah dibayar lunas. Terima kasih atas kepercayaannya kepada ABC Supply.'}
              </p>
            </div>
          </div>

          <div className="flex flex-col justify-between rounded-lg border border-[#e2ddd3] bg-[#faf8f4] p-4">
            <div>
              <p className="text-[10px] font-bold uppercase tracking-[0.18em] text-[#7a0c18]">
                Ringkasan Pembayaran
              </p>
              <dl className="mt-2.5 space-y-2 text-xs">
                <div className="flex justify-between gap-4">
                  <dt className="text-[#5c554c]">Total Tagihan Pesanan</dt>
                  <dd className="shrink-0 whitespace-nowrap font-bold tabular-nums text-[#151417]">
                    {formatIDR(order.grandTotal)}
                  </dd>
                </div>

                {status === 'DP' && (
                  <div className="flex justify-between gap-4 border-t border-dashed border-[#c9c0b2] pt-2.5 text-sm">
                    <dt className="font-bold text-blue-800">
                      Pembayaran ke-{paymentStage} (DP {pricing.dpPercent}%)
                    </dt>
                    <dd className="shrink-0 whitespace-nowrap font-extrabold tabular-nums text-blue-800">
                      {formatIDR(dpBase)}
                    </dd>
                  </div>
                )}

                {status === 'LUNAS' && paymentStage === 2 && (
                  <>
                    <div className="flex justify-between gap-4 border-t border-dashed border-[#c9c0b2] pt-2">
                      <dt className="text-[#5c554c]">
                        Pembayaran ke-1 (DP {pricing.dpPercent}%)
                      </dt>
                      <dd className="shrink-0 whitespace-nowrap font-semibold tabular-nums text-[#151417]">
                        {formatIDR(dpBase)}
                      </dd>
                    </div>
                    <div className="flex justify-between gap-4 text-sm">
                      <dt className="font-bold text-emerald-800">
                        Pembayaran ke-2 (Pelunasan)
                      </dt>
                      <dd className="shrink-0 whitespace-nowrap font-extrabold tabular-nums text-emerald-800">
                        {formatIDR(pelunasanBase)}
                      </dd>
                    </div>
                  </>
                )}

                {status === 'LUNAS' && paymentStage === 1 && (
                  <div className="flex justify-between gap-4 border-t border-dashed border-[#c9c0b2] pt-2.5 text-sm">
                    <dt className="font-bold text-emerald-800">
                      Pembayaran ke-1 (Lunas 100%)
                    </dt>
                    <dd className="shrink-0 whitespace-nowrap font-extrabold tabular-nums text-emerald-800">
                      {formatIDR(order.grandTotal)}
                    </dd>
                  </div>
                )}
              </dl>
            </div>

            {status === 'DP' ? (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-md bg-[#151417] px-3.5 py-2.5 text-white">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#f0c441]">
                  Sisa Pelunasan
                </span>
                <span className="font-rebel text-base font-extrabold tabular-nums text-white">
                  {formatIDR(pelunasanBase)}
                </span>
              </div>
            ) : (
              <div className="mt-4 flex items-center justify-between gap-3 rounded-md bg-emerald-900 px-3.5 py-2.5 text-white">
                <span className="text-[11px] font-bold uppercase tracking-wider text-[#f0c441]">
                  Sisa Tagihan
                </span>
                <span className="font-rebel text-base font-extrabold tabular-nums text-white">
                  Rp 0 — LUNAS
                </span>
              </div>
            )}
          </div>
        </section>

        {/* Symmetrical Signature Footer */}
        <footer className="mt-auto pt-6">
          <div className="grid grid-cols-1 gap-6 border-t border-[#e2ddd3] pt-5 sm:grid-cols-2 sm:items-end print:grid-cols-2 print:items-end">
            <div className="text-[10.5px] leading-relaxed text-[#6b645a]">
              <p className="font-bold uppercase tracking-[0.16em] text-[#151417]">
                Dokumen Resmi ABC Supply
              </p>
              <p className="mt-1.5">
                Invoice ini diterbitkan resmi sebagai bukti pencatatan
                pembayaran. Untuk konfirmasi produksi &amp; pengiriman, hubungi
                WhatsApp <strong className="whitespace-nowrap text-[#151417]">+62 819-5836-9057</strong>{' '}
                atau email <strong className="whitespace-nowrap text-[#151417]">abcsupply777@gmail.com</strong>.
              </p>
            </div>

            <div className="flex flex-col items-center sm:items-end print:items-end">
              <div className="w-56 text-center">
                <p className="text-[11px] text-[#5c554c]">
                  Cirebon, {printDate}
                </p>
                <p className="mt-0.5 text-[11px] font-semibold text-[#151417]">
                  Hormat Kami,
                </p>
                <div className="mx-auto mt-1 flex h-16 w-48 items-center justify-center">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src="/brand/ttd-abc-supply.png"
                    alt="Tanda tangan resmi ABC Supply"
                    loading="eager"
                    decoding="sync"
                    className="max-h-16 w-auto max-w-[180px] select-none object-contain"
                  />
                </div>
                <div className="mx-auto -mt-1 w-48 border-b border-[#151417]" />
                <p className="mt-1.5 font-rebel text-sm font-bold text-[#151417]">
                  Admin ABC Supply
                </p>
                <p className="text-[10px] font-semibold uppercase tracking-[0.18em] text-[#7a0c18]">
                  ABC Supply Official
                </p>
              </div>
            </div>
          </div>
        </footer>
      </div>

      {/* Bottom Obsidian + Gold Bar */}
      <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 border-t-2 border-[#f0c441] bg-[#151417] px-7 py-2.5 text-[10px] text-neutral-400 sm:flex-nowrap sm:px-10 print:flex-nowrap print:px-10">
        <span className="shrink-0 whitespace-nowrap font-brand tracking-[0.14em] text-[#f0c441]">
          ABC SUPPLY
        </span>
        <span className="text-right">
          Invoice #{order.invoiceNo || '-'} · {stageLabel}
        </span>
      </div>
    </article>
  );
}
