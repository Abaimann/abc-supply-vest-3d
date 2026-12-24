'use client';

import { useState } from 'react';
import Link from 'next/link';
import {
  Check,
  CheckCircle2,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  Mail,
  MessageCircle,
  RotateCcw,
  Sheet,
  AlertCircle,
} from 'lucide-react';
import { formatIDR, OrderPricingResult, PaymentSchemeId } from '@/lib/pricing';

export interface InvoiceData {
  invoiceNo: string;
  createdAtLabel: string;
  status: string;
  customerName: string;
  customerWa: string;
  customerEmail: string;
  groupName: string;
  menuLabel: string;
  colorDisplay: string;
  paymentScheme: PaymentSchemeId;
  schemeLabel: string;
  pricing: OrderPricingResult;
  pricingSource: 'sheets' | 'fallback';
  dynamicQris: string;
  qrisDataUrl: string;
  merchantName: string;
  merchantCity: string;
  whatsappUrl: string;
  integrations: {
    driveUploaded: boolean;
    vestFolderUrl: string | null;
    lanyardFolderUrl: string | null;
    sheetsSaved: boolean;
    sheetsWarning?: string;
    emailSent: boolean;
    emailWarning?: string;
  };
}

interface InvoiceSuccessViewProps {
  invoice: InvoiceData;
  onNewOrder: () => void;
}

export default function InvoiceSuccessView({
  invoice,
  onNewOrder,
}: InvoiceSuccessViewProps) {
  const [copiedInv, setCopiedInv] = useState(false);
  const [copiedAmount, setCopiedAmount] = useState(false);

  const copyText = async (text: string, type: 'inv' | 'amount') => {
    try {
      await navigator.clipboard.writeText(text);
      if (type === 'inv') {
        setCopiedInv(true);
        setTimeout(() => setCopiedInv(false), 1800);
      } else {
        setCopiedAmount(true);
        setTimeout(() => setCopiedAmount(false), 1800);
      }
    } catch {
      // Ignore clipboard failure
    }
  };

  const handleDownloadQris = () => {
    const a = document.createElement('a');
    a.href = invoice.qrisDataUrl;
    a.download = `QRIS-${invoice.invoiceNo}.png`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
  };

  const formattedTotal = formatIDR(invoice.pricing.payableWithUniqueCode);
  const uniquePrefix = formattedTotal.slice(0, -3);
  const uniqueSuffix = formattedTotal.slice(-3);

  return (
    <div className="mx-auto max-w-xl space-y-5 px-4 pb-16 pt-6">
      {/* Success Header Banner */}
      <section className="rounded-2xl border border-emerald-200 bg-white p-5 shadow-sm">
        <div className="flex items-start gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-emerald-100 text-emerald-700">
            <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <span className="inline-block rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-800">
              {invoice.status}
            </span>
            <h1 className="mt-1.5 font-rebel text-xl font-extrabold uppercase leading-tight tracking-tight text-brand-obsidian sm:text-2xl">
              Pesanan Berhasil Dibuat
            </h1>
            <p className="mt-1 text-sm text-brand-muted">
              Selesaikan pembayaran menggunakan QRIS Dinamis di bawah ini, lalu kirim bukti ke WhatsApp Admin.
            </p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-brand-line bg-brand-paper px-3.5 py-2.5">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
              Nomor Invoice
            </p>
            <p className="font-mono text-base font-bold text-brand-obsidian">
              {invoice.invoiceNo}
            </p>
          </div>
          <button
            type="button"
            onClick={() => copyText(invoice.invoiceNo, 'inv')}
            className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-brand-line bg-white px-3 text-xs font-semibold text-brand-obsidian transition hover:bg-neutral-50 active:scale-95"
          >
            {copiedInv ? (
              <>
                <Check className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                Tersalin
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                Salin
              </>
            )}
          </button>
        </div>
      </section>

      {/* Dynamic QRIS Card */}
      <section className="overflow-hidden rounded-2xl border border-brand-line bg-brand-obsidian text-white shadow-md">
        <div className="p-5 text-center sm:p-6">
          <p className="text-xs font-semibold uppercase tracking-widest text-neutral-300">
            Nominal Yang Harus Dibayar ({invoice.schemeLabel})
          </p>
          <div className="mt-1.5 flex items-center justify-center gap-2">
            <p className="font-rebel text-3xl font-extrabold tabular-nums text-white sm:text-4xl">
              <span>{uniquePrefix}</span>
              <span className="rounded bg-brand-gold px-1.5 py-0.5 text-brand-obsidian">
                {uniqueSuffix}
              </span>
            </p>
            <button
              type="button"
              onClick={() => copyText(String(invoice.pricing.payableWithUniqueCode), 'amount')}
              aria-label="Salin nominal pembayaran"
              className="flex h-9 w-9 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white transition hover:bg-white/20 active:scale-95"
            >
              {copiedAmount ? (
                <Check className="h-4 w-4 text-emerald-300" aria-hidden="true" />
              ) : (
                <Copy className="h-4 w-4" aria-hidden="true" />
              )}
            </button>
          </div>
          <p className="mt-1.5 text-xs text-neutral-300">
            Termasuk kode unik <strong>+{formatIDR(invoice.pricing.uniqueCode)}</strong> — mohon bayar tepat sesuai nominal.
          </p>

          <div className="mx-auto mt-5 w-full max-w-[300px] rounded-2xl bg-white p-3.5 shadow-inner">
            <img
              src={invoice.qrisDataUrl}
              alt={`QRIS Dinamis ${invoice.invoiceNo}`}
              className="mx-auto aspect-square w-full rounded-lg"
            />
            <div className="mt-2.5 border-t border-neutral-200 pt-2 text-center text-brand-obsidian">
              <p className="text-xs font-bold leading-snug">{invoice.merchantName}</p>
              <p className="text-[11px] text-neutral-500">
                {invoice.merchantCity} · QRIS Dinamis Otomatis
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={handleDownloadQris}
            className="mt-4 inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl bg-brand-gold px-5 font-rebel text-sm font-extrabold uppercase tracking-wide text-brand-obsidian transition hover:bg-brand-goldDark active:scale-[0.99]"
          >
            <Download className="h-5 w-5" aria-hidden="true" />
            Download QRIS
          </button>
        </div>
      </section>

      {/* Big WhatsApp Confirmation Button */}
      <a
        href={invoice.whatsappUrl}
        target="_blank"
        rel="noopener noreferrer"
        className="flex min-h-[56px] w-full items-center justify-center gap-2.5 rounded-2xl bg-emerald-600 px-5 py-3.5 text-center font-rebel text-sm font-extrabold uppercase tracking-wide text-white shadow-sm transition hover:bg-emerald-700 active:scale-[0.99] sm:text-base"
      >
        <MessageCircle className="h-5 w-5 shrink-0" aria-hidden="true" />
        <span>Kirim Bukti Pembayaran ke WhatsApp Admin</span>
      </a>

      {/* Order Summary Breakdown */}
      <section className="rounded-2xl border border-brand-line bg-white p-5 shadow-sm">
        <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian sm:text-lg">
          Ringkasan Pesanan
        </h2>
        <dl className="mt-3 space-y-2.5 text-sm">
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">Nama Kelompok</dt>
            <dd className="text-right font-semibold text-brand-obsidian">{invoice.groupName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">Pemesan</dt>
            <dd className="text-right font-medium text-brand-obsidian">{invoice.customerName}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">WhatsApp</dt>
            <dd className="text-right font-medium text-brand-obsidian">{invoice.customerWa}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">Email Invoice</dt>
            <dd className="break-all text-right font-medium text-brand-obsidian">
              {invoice.customerEmail}
            </dd>
          </div>
          <div className="flex justify-between gap-4 border-t border-brand-line pt-2.5">
            <dt className="text-brand-muted">Menu Vest</dt>
            <dd className="text-right font-semibold text-brand-obsidian">{invoice.menuLabel}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">Warna Vest</dt>
            <dd className="text-right font-medium text-brand-obsidian">{invoice.colorDisplay}</dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">Jumlah Pesanan</dt>
            <dd className="text-right font-semibold tabular-nums text-brand-obsidian">
              {invoice.pricing.totalPcs} pcs
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">
              Subtotal Paket ({invoice.pricing.totalPcs} × {formatIDR(invoice.pricing.unitPrice)})
            </dt>
            <dd className="text-right tabular-nums text-brand-obsidian">
              {formatIDR(invoice.pricing.baseSubtotal)}
            </dd>
          </div>
          {invoice.pricing.jumboBreakdown.map((item) => (
            <div key={item.size} className="flex justify-between gap-4">
              <dt className="text-brand-muted">
                Tambahan {item.size} ({item.count} × {formatIDR(item.feePerPcs)})
              </dt>
              <dd className="text-right tabular-nums text-brand-obsidian">
                {formatIDR(item.subtotal)}
              </dd>
            </div>
          ))}
          <div className="flex justify-between gap-4 border-t border-dashed border-brand-line pt-2.5">
            <dt className="font-bold text-brand-obsidian">Total Harga Pesanan</dt>
            <dd className="text-right font-bold tabular-nums text-brand-obsidian">
              {formatIDR(invoice.pricing.grandTotal)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="text-brand-muted">Kode Unik Mutasi</dt>
            <dd className="text-right tabular-nums text-brand-obsidian">
              +{formatIDR(invoice.pricing.uniqueCode)}
            </dd>
          </div>
          <div className="flex justify-between gap-4">
            <dt className="font-semibold text-brand-obsidian">
              Dibayar Sekarang ({invoice.schemeLabel})
            </dt>
            <dd className="text-right font-bold tabular-nums text-emerald-700">
              {formatIDR(invoice.pricing.payableWithUniqueCode)}
            </dd>
          </div>
          {invoice.pricing.remainingBalance > 0 && (
            <div className="flex justify-between gap-4 rounded-xl bg-amber-50 px-3 py-2.5">
              <dt className="font-semibold text-amber-900">Sisa Pelunasan</dt>
              <dd className="text-right font-bold tabular-nums text-amber-900">
                {formatIDR(invoice.pricing.remainingBalance)}
              </dd>
            </div>
          )}
        </dl>
      </section>

      {/* Integration Status Panel */}
      <section className="rounded-2xl border border-brand-line bg-white p-5 shadow-sm">
        <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian">
          Status Otomasi Sistem
        </h2>
        <div className="mt-3 space-y-2.5 text-sm">
          {/* Email Status */}
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3 ${
              invoice.integrations.emailSent
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <Mail className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {invoice.integrations.emailSent
                  ? 'Invoice Gmail terkirim otomatis'
                  : 'Invoice Gmail menunggu konfigurasi SMTP'}
              </p>
              {invoice.integrations.emailWarning && (
                <p className="mt-0.5 text-xs opacity-90">{invoice.integrations.emailWarning}</p>
              )}
            </div>
          </div>

          {/* Google Sheets Status */}
          <div
            className={`flex items-start gap-2.5 rounded-xl border p-3 ${
              invoice.integrations.sheetsSaved
                ? 'border-emerald-200 bg-emerald-50 text-emerald-900'
                : 'border-amber-200 bg-amber-50 text-amber-900'
            }`}
          >
            <Sheet className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
            <div className="min-w-0 flex-1">
              <p className="font-semibold">
                {invoice.integrations.sheetsSaved
                  ? 'Tercatat di Master Google Sheets'
                  : 'Rekap Google Sheets belum aktif'}
              </p>
              {invoice.integrations.sheetsWarning && (
                <p className="mt-0.5 text-xs opacity-90">{invoice.integrations.sheetsWarning}</p>
              )}
            </div>
          </div>

          {/* Google Drive Folder Links */}
          {invoice.integrations.driveUploaded ? (
            <div className="grid gap-2 sm:grid-cols-2">
              {invoice.integrations.vestFolderUrl && (
                <a
                  href={invoice.integrations.vestFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-brand-line bg-brand-paper px-3.5 py-2.5 text-sm font-semibold text-brand-obsidian transition hover:border-brand-obsidian"
                >
                  <span className="inline-flex items-center gap-2">
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    Folder Vendor Vest
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-brand-muted" aria-hidden="true" />
                </a>
              )}
              {invoice.integrations.lanyardFolderUrl && (
                <a
                  href={invoice.integrations.lanyardFolderUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center justify-between rounded-xl border border-brand-line bg-brand-paper px-3.5 py-2.5 text-sm font-semibold text-brand-obsidian transition hover:border-brand-obsidian"
                >
                  <span className="inline-flex items-center gap-2">
                    <FolderOpen className="h-4 w-4" aria-hidden="true" />
                    Folder Lanyard
                  </span>
                  <ExternalLink className="h-3.5 w-3.5 text-brand-muted" aria-hidden="true" />
                </a>
              )}
            </div>
          ) : (
            <div className="flex items-start gap-2.5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-amber-900">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
              <p className="text-xs leading-relaxed">
                Upload file ke Google Drive memerlukan <strong>Google OAuth 2.0 Refresh Token</strong> (panduan lengkap tersedia di <code className="rounded bg-amber-100 px-1">SETUP_GOOGLE.md</code>).
              </p>
            </div>
          )}
        </div>
      </section>

      {/* Secondary Actions */}
      <div className="flex flex-col gap-2.5 sm:flex-row">
        <button
          type="button"
          onClick={onNewOrder}
          className="inline-flex min-h-[48px] flex-1 items-center justify-center gap-2 rounded-xl border border-brand-line bg-white px-4 text-sm font-semibold text-brand-obsidian transition hover:bg-neutral-50 active:scale-[0.99]"
        >
          <RotateCcw className="h-4 w-4" aria-hidden="true" />
          Buat Pesanan Baru
        </button>
        <Link
          href="/"
          className="inline-flex min-h-[48px] flex-1 items-center justify-center rounded-xl bg-brand-obsidian px-4 text-sm font-semibold text-white transition hover:bg-neutral-800 active:scale-[0.99]"
        >
          Kembali ke Menu
        </Link>
      </div>
    </div>
  );
}
