'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  Loader2,
  MessageCircle,
  RefreshCw,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import type { OrderInvoiceRecord } from '@/lib/google';
import {
  buildWhatsAppUrl,
  DEFAULT_PRICING_CONFIG,
  formatIDR,
  normalizeIndoPhone,
  PricingConfig,
} from '@/lib/pricing';
import InvoicePrintPreview, {
  InvoiceStatus,
  PaymentStage,
} from './InvoicePrintPreview';

export default function CetakInvoiceClient() {
  const [orders, setOrders] = useState<OrderInvoiceRecord[]>([]);
  const [pricing, setPricing] = useState<PricingConfig>(DEFAULT_PRICING_CONFIG);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');

  const [selectedRow, setSelectedRow] = useState<number | null>(null);
  const [paymentStage, setPaymentStage] = useState<PaymentStage>(1);
  const [status, setStatus] = useState<InvoiceStatus>('DP');
  const [pendingDelete, setPendingDelete] = useState<OrderInvoiceRecord | null>(null);
  const [deleting, setDeleting] = useState(false);
  const [downloadingPdf, setDownloadingPdf] = useState(false);
  const [notice, setNotice] = useState('');

  const loadOrders = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/cetak-invoice', { cache: 'no-store' });
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Gagal memuat data pesanan.');
      const list = (Array.isArray(data.orders) ? data.orders : []) as OrderInvoiceRecord[];
      setOrders(list);
      if (data.pricing) setPricing(data.pricing as PricingConfig);
      if (list.length > 0) {
        setSelectedRow((prev) =>
          prev != null && list.some((o) => o.rowNumber === prev)
            ? prev
            : list[0].rowNumber
        );
      } else {
        setSelectedRow(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat pesanan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadOrders();
  }, [loadOrders]);

  const filteredOrders = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return orders;
    return orders.filter(
      (o) =>
        o.groupName.toLowerCase().includes(q) ||
        o.invoiceNo.toLowerCase().includes(q) ||
        o.customerName.toLowerCase().includes(q)
    );
  }, [orders, search]);

  const selectedOrder = useMemo(
    () => orders.find((o) => o.rowNumber === selectedRow) ?? null,
    [orders, selectedRow]
  );

  const handleStageSelect = (stage: PaymentStage) => {
    setPaymentStage(stage);
    setStatus(stage === 1 ? 'DP' : 'LUNAS');
  };

  const customerWaUrl = useMemo(() => {
    if (!selectedOrder) return null;
    const digits = normalizeIndoPhone(selectedOrder.customerWa);
    if (!digits || digits.length < 9) return null;

    const dpBase = Math.round(selectedOrder.grandTotal * (pricing.dpPercent / 100));
    const pelunasanBase = Math.max(0, selectedOrder.grandTotal - dpBase);
    const stageText =
      status === 'DP'
        ? `Pembayaran ke-${paymentStage} (DP ${pricing.dpPercent}%)`
        : paymentStage === 2
          ? 'Pembayaran ke-2 (Pelunasan / Lunas)'
          : 'Pembayaran ke-1 (Lunas 100%)';

    const lines = [
      `Halo Kak ${selectedOrder.customerName || 'Pemesan'},`,
      `Berikut kami kirimkan invoice resmi ABC Supply untuk pesanan kelompok *${selectedOrder.groupName || '-'}*:`,
      '',
      `No. Invoice : ${selectedOrder.invoiceNo || '-'}`,
      `Paket       : ${selectedOrder.menuLabel || '-'} (${selectedOrder.totalPcs} pcs)`,
      `Status      : ${status} - ${stageText}`,
      `Total Harga : ${formatIDR(selectedOrder.grandTotal)}`,
      status === 'DP'
        ? `DP Diterima : ${formatIDR(dpBase)}\nSisa Tagihan: ${formatIDR(pelunasanBase)}`
        : paymentStage === 2
          ? `DP ke-1     : ${formatIDR(dpBase)}\nPelunasan   : ${formatIDR(pelunasanBase)}\nSisa Tagihan: Rp 0 (LUNAS)`
          : `Dibayar     : ${formatIDR(selectedOrder.grandTotal)}\nSisa Tagihan: Rp 0 (LUNAS)`,
      '',
      'File PDF invoice kami lampirkan bersama pesan ini. Terima kasih!',
    ];
    return buildWhatsAppUrl(selectedOrder.customerWa, lines.join('\n'));
  }, [selectedOrder, pricing, status, paymentStage]);

  const handleDownloadPdf = async () => {
    if (!selectedOrder || downloadingPdf) return;
    setDownloadingPdf(true);
    setError('');
    try {
      const res = await fetch('/api/cetak-invoice/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order: selectedOrder,
          pricing,
          status,
          paymentStage,
        }),
      });
      if (!res.ok) {
        let errMsg = 'Gagal membuat file PDF invoice.';
        try {
          const data = (await res.json()) as { error?: string };
          if (data?.error) errMsg = data.error;
        } catch {
          // Ignore non-JSON errors
        }
        throw new Error(errMsg);
      }
      const blob = await res.blob();
      const safeInv =
        (selectedOrder.invoiceNo || 'INVOICE')
          .replace(/[^A-Za-z0-9._-]+/g, '-')
          .replace(/^-|-$/g, '') || 'INVOICE';
      const fallbackName = `Invoice-${safeInv}-${status}-ke${paymentStage}.pdf`;
      const disp = res.headers.get('content-disposition') || '';
      const match = disp.match(/filename="([^"]+)"/i);
      const filename = match?.[1] || fallbackName;

      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      setTimeout(() => URL.revokeObjectURL(url), 1000);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal mengunduh PDF invoice.');
    } finally {
      setDownloadingPdf(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!pendingDelete || deleting) return;
    setDeleting(true);
    setError('');
    setNotice('');
    try {
      const res = await fetch('/api/cetak-invoice', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          rowNumber: pendingDelete.rowNumber,
          invoiceNo: pendingDelete.invoiceNo,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        throw new Error(data?.error || 'Gagal menghapus kelompok dari Google Sheets.');
      }
      const deletedLabel =
        pendingDelete.groupName || pendingDelete.customerName || pendingDelete.invoiceNo;
      setNotice(
        `Kelompok "${deletedLabel}"${pendingDelete.invoiceNo ? ` (${pendingDelete.invoiceNo})` : ''} berhasil dihapus dari Google Sheets.`
      );
      setPendingDelete(null);
      await loadOrders();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus kelompok.');
    } finally {
      setDeleting(false);
    }
  };

  return (
    <div className="min-h-dvh bg-[#151418] font-edgy text-white print:min-h-0 print:bg-white">
      {/* Controls Wrapper (Hidden when printing) */}
      <div className="mx-auto max-w-[calc(210mm+2rem)] px-4 pb-6 pt-6 print:hidden">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
          <div>
            <p className="font-brand text-sm tracking-[0.14em] text-[#f0c441]">
              ABC SUPPLY
            </p>
            <h1 className="mt-1 font-rebel text-2xl font-bold text-white">
              Cetak Invoice Kelompok
            </h1>
          </div>
          <button
            type="button"
            onClick={() => void loadOrders()}
            disabled={loading}
            className="inline-flex min-h-[40px] items-center gap-2 rounded-lg border border-white/20 bg-white/5 px-3.5 text-xs font-semibold text-white transition hover:border-[#f0c441] hover:text-[#f0c441] disabled:opacity-50"
          >
            <RefreshCw
              className={`h-3.5 w-3.5 ${loading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>Muat Ulang</span>
          </button>
        </header>

        {/* Step 1: Select Group Button */}
        <section className="mt-5 rounded-xl border border-white/10 bg-[#1e1d23] p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="font-rebel text-sm font-bold uppercase tracking-wider text-neutral-200">
              1. Pilih Kelompok Yang Memesan ({filteredOrders.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search
                className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-neutral-500"
                aria-hidden="true"
              />
              <input
                type="text"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Cari kelompok / invoice..."
                className="min-h-[38px] w-full rounded-lg border border-white/15 bg-[#121116] pl-9 pr-3 text-xs text-white outline-none focus:border-[#f0c441]"
              />
            </div>
          </div>

          {error && (
            <div className="mt-3 flex items-start gap-2 rounded-lg border border-red-500/40 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <span>{error}</span>
            </div>
          )}

          {notice && (
            <div className="mt-3 flex items-center justify-between gap-2 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                <span>{notice}</span>
              </div>
              <button
                type="button"
                onClick={() => setNotice('')}
                aria-label="Tutup pemberitahuan"
                className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded text-emerald-300 transition hover:bg-emerald-500/20"
              >
                <X className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </div>
          )}

          {pendingDelete && (
            <div
              role="alertdialog"
              aria-label="Konfirmasi hapus kelompok"
              className="mt-3 flex flex-col gap-3 rounded-xl border border-red-500/45 bg-red-950/50 p-3.5 sm:flex-row sm:items-center sm:justify-between"
            >
              <p className="text-xs leading-relaxed text-red-100">
                Hapus kelompok{' '}
                <strong>
                  &ldquo;{pendingDelete.groupName || pendingDelete.customerName || 'Tanpa Nama Kelompok'}&rdquo;
                </strong>{' '}
                ({pendingDelete.invoiceNo || `baris #${pendingDelete.rowNumber}`})? Data
                ini akan dihapus permanen dari Google Sheets.
              </p>
              <div className="flex shrink-0 items-center gap-2">
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => setPendingDelete(null)}
                  className="inline-flex min-h-[36px] items-center justify-center rounded-lg border border-white/20 bg-white/5 px-3.5 text-xs font-semibold text-white transition hover:border-white/40 disabled:opacity-50"
                >
                  Batal
                </button>
                <button
                  type="button"
                  disabled={deleting}
                  onClick={() => void handleConfirmDelete()}
                  className="inline-flex min-h-[36px] items-center justify-center gap-1.5 rounded-lg bg-red-600 px-3.5 text-xs font-bold text-white transition hover:bg-red-500 disabled:opacity-60"
                >
                  {deleting ? (
                    <>
                      <Loader2 className="h-3.5 w-3.5 animate-spin" aria-hidden="true" />
                      <span>Menghapus...</span>
                    </>
                  ) : (
                    <>
                      <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Ya, Hapus</span>
                    </>
                  )}
                </button>
              </div>
            </div>
          )}

          {loading && orders.length === 0 ? (
            <div className="flex items-center justify-center py-8 text-sm text-neutral-400">
              <Loader2 className="mr-2 h-4 w-4 animate-spin text-[#f0c441]" aria-hidden="true" />
              Memuat daftar kelompok dari Google Sheets...
            </div>
          ) : filteredOrders.length === 0 ? (
            <p className="py-8 text-center text-sm text-neutral-400">
              Belum ada kelompok yang cocok.
            </p>
          ) : (
            <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
              {filteredOrders.map((order) => {
                const isSelected = order.rowNumber === selectedRow;
                return (
                  <div
                    key={`${order.rowNumber}-${order.invoiceNo}`}
                    className={`relative flex rounded-xl border-2 transition ${
                      isSelected
                        ? 'border-[#f0c441] bg-[#f0c441]/12 text-white shadow-sm'
                        : 'border-white/10 bg-[#121116] text-neutral-200 hover:border-white/30'
                    }`}
                  >
                    <button
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedRow(order.rowNumber)}
                      className="flex flex-1 flex-col items-start p-3.5 pr-11 text-left active:scale-[0.99]"
                    >
                      <span className="font-mono text-[11px] font-bold text-[#f0c441]">
                        {order.invoiceNo || '-'}
                      </span>
                      <span className="mt-1 line-clamp-2 font-rebel text-sm font-bold leading-snug text-white">
                        {order.groupName || order.customerName || 'Tanpa Nama Kelompok'}
                      </span>
                      <span className="mt-1.5 text-[11px] text-neutral-400">
                        {order.totalPcs} pcs · {formatIDR(order.grandTotal)}
                      </span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setError('');
                        setNotice('');
                        setPendingDelete(order);
                      }}
                      aria-label={`Hapus kelompok ${order.groupName || order.invoiceNo}`}
                      title="Hapus kelompok"
                      className="absolute right-2.5 top-2.5 inline-flex h-8 w-8 items-center justify-center rounded-lg border border-transparent text-neutral-400 transition hover:border-red-500/40 hover:bg-red-500/15 hover:text-red-300"
                    >
                      <Trash2 className="h-4 w-4" aria-hidden="true" />
                    </button>
                  </div>
                );
              })}
            </div>
          )}
        </section>

        {/* Step 2: Payment Stage, Status & Print Button */}
        {selectedOrder && (
          <section className="mt-4 flex flex-col gap-4 rounded-xl border border-white/10 bg-[#1e1d23] p-4 sm:flex-row sm:items-end sm:justify-between sm:p-5">
            <div className="grid flex-1 gap-4 sm:grid-cols-2">
              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-300">
                  Pembayaran ke-
                </p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pilih pembayaran ke berapa">
                  <button
                    type="button"
                    aria-pressed={paymentStage === 1}
                    onClick={() => handleStageSelect(1)}
                    className={`min-h-[42px] rounded-lg border-2 px-3 text-xs font-bold transition ${
                      paymentStage === 1
                        ? 'border-[#f0c441] bg-[#f0c441] text-[#151417]'
                        : 'border-white/15 bg-[#121116] text-neutral-200 hover:border-white/35'
                    }`}
                  >
                    1 (DP)
                  </button>
                  <button
                    type="button"
                    aria-pressed={paymentStage === 2}
                    onClick={() => handleStageSelect(2)}
                    className={`min-h-[42px] rounded-lg border-2 px-3 text-xs font-bold transition ${
                      paymentStage === 2
                        ? 'border-[#f0c441] bg-[#f0c441] text-[#151417]'
                        : 'border-white/15 bg-[#121116] text-neutral-200 hover:border-white/35'
                    }`}
                  >
                    2 (Lunas)
                  </button>
                </div>
              </div>

              <div>
                <p className="mb-2 text-xs font-bold uppercase tracking-wider text-neutral-300">
                  Status Invoice
                </p>
                <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pilih status invoice">
                  <button
                    type="button"
                    aria-pressed={status === 'DP'}
                    onClick={() => setStatus('DP')}
                    className={`min-h-[42px] rounded-lg border-2 px-3 text-xs font-bold transition ${
                      status === 'DP'
                        ? 'border-blue-400 bg-blue-500 text-white'
                        : 'border-white/15 bg-[#121116] text-neutral-200 hover:border-white/35'
                    }`}
                  >
                    DP
                  </button>
                  <button
                    type="button"
                    aria-pressed={status === 'LUNAS'}
                    onClick={() => setStatus('LUNAS')}
                    className={`min-h-[42px] rounded-lg border-2 px-3 text-xs font-bold transition ${
                      status === 'LUNAS'
                        ? 'border-emerald-400 bg-emerald-600 text-white'
                        : 'border-white/15 bg-[#121116] text-neutral-200 hover:border-white/35'
                    }`}
                  >
                    LUNAS
                  </button>
                </div>
              </div>
            </div>

            <div className="grid grid-cols-1 gap-2 sm:flex sm:shrink-0 sm:items-center">
              <button
                type="button"
                disabled={downloadingPdf}
                onClick={() => void handleDownloadPdf()}
                className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-[#f0c441] px-5 font-rebel text-sm font-extrabold uppercase tracking-wide text-[#151417] transition hover:bg-[#d9ae2e] active:scale-[0.98] disabled:opacity-60"
              >
                {downloadingPdf ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Membuat PDF...</span>
                  </>
                ) : (
                  <>
                    <Download className="h-4 w-4" aria-hidden="true" />
                    <span>Download PDF</span>
                  </>
                )}
              </button>

              {customerWaUrl ? (
                <a
                  href={customerWaUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 font-rebel text-sm font-extrabold uppercase tracking-wide text-white transition hover:bg-emerald-500 active:scale-[0.98]"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>WA Pemesan</span>
                </a>
              ) : (
                <button
                  type="button"
                  disabled
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-2 rounded-xl border border-white/15 bg-white/5 px-5 font-rebel text-xs font-bold uppercase tracking-wide text-neutral-400 opacity-60"
                >
                  <MessageCircle className="h-4 w-4" aria-hidden="true" />
                  <span>WA Tidak Valid</span>
                </button>
              )}
            </div>
          </section>
        )}
      </div>

      {/* Live A4 Printable Invoice Preview */}
      {selectedOrder && (
        <main className="mx-auto max-w-[calc(210mm+2rem)] px-4 pb-14 print:max-w-none print:p-0">
          <InvoicePrintPreview
            order={selectedOrder}
            pricing={pricing}
            status={status}
            paymentStage={paymentStage}
          />
        </main>
      )}
    </div>
  );
}
