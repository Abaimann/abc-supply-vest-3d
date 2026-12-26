'use client';

import { memo, useEffect, useMemo, useState } from 'react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import {
  AlertCircle,
  Check,
  ChevronRight,
  Loader2,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  calculateOrderPricing,
  DEFAULT_PRICING_CONFIG,
  formatIDR,
  getJumboFee,
  isValidEmail,
  isValidIndoPhone,
  PaymentSchemeId,
  PricingConfig,
  VEST_COLORS,
  VEST_MENUS,
  VEST_SIZES,
  VestMenuId,
  VestSize,
} from '@/lib/pricing';
import FileUploadCard from './FileUploadCard';
import type { InvoiceData } from './InvoiceSuccessView';

const InvoiceSuccessView = dynamic(() => import('./InvoiceSuccessView'), {
  ssr: false,
});

interface MemberRow {
  id: string;
  nama: string;
  jabatan: string;
  ukuran: VestSize;
}

const INITIAL_MEMBER: MemberRow = {
  id: 'member-initial-1',
  nama: '',
  jabatan: '',
  ukuran: 'L',
};

function createMember(): MemberRow {
  const id =
    typeof globalThis.crypto !== 'undefined' && typeof globalThis.crypto.randomUUID === 'function'
      ? globalThis.crypto.randomUUID()
      : `${Date.now()}-${Math.random().toString(16).slice(2)}`;
  return { id, nama: '', jabatan: '', ukuran: 'L' };
}

function uploadFileResumable(
  uploadUrl: string,
  file: File,
  onProgress: (loadedBytes: number) => void
): Promise<{ fileId: string | null; fileUrl: string | null }> {
  return new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('PUT', uploadUrl, true);
    xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
    xhr.upload.onprogress = (evt) => {
      if (evt.lengthComputable) onProgress(evt.loaded);
    };
    xhr.onload = () => {
      if (xhr.status >= 200 && xhr.status < 300) {
        onProgress(file.size);
        let fileId: string | null = null;
        try {
          const parsed = JSON.parse(xhr.responseText || '{}') as { id?: string };
          if (typeof parsed.id === 'string' && parsed.id.trim()) {
            fileId = parsed.id.trim();
          }
        } catch {
          // Ignore non-JSON upload responses
        }
        resolve({
          fileId,
          fileUrl: fileId ? `https://drive.google.com/file/d/${fileId}/view` : null,
        });
      } else {
        reject(new Error(`Upload gagal (${xhr.status}) untuk ${file.name}`));
      }
    };
    xhr.onerror = () => reject(new Error(`Koneksi terputus saat mengunggah ${file.name}`));
    xhr.send(file);
  });
}

const ColorSwatchGrid = memo(function ColorSwatchGrid({
  label,
  selected,
  onSelect,
  error,
}: {
  label: string;
  selected: string;
  onSelect: (name: string) => void;
  error?: string;
}) {
  return (
    <div className="space-y-2.5">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-semibold text-brand-obsidian">
          {label}
          <span className="ml-1 text-red-600">*</span>
        </p>
        {selected && (
          <span className="text-xs font-semibold text-brand-muted">
            Dipilih: <span className="text-brand-obsidian">{selected}</span>
          </span>
        )}
      </div>
      <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-4">
        {VEST_COLORS.map((color) => {
          const isActive = selected === color.name;
          return (
            <button
              key={color.id}
              type="button"
              onClick={() => onSelect(color.name)}
              aria-pressed={isActive}
              className={`flex min-h-[48px] items-center gap-2.5 rounded-xl border-2 px-3 py-2 text-left text-sm font-medium transition active:scale-[0.98] ${
                isActive
                  ? 'border-brand-obsidian bg-amber-50/70 text-brand-obsidian shadow-sm'
                  : 'border-brand-line bg-white text-brand-obsidian hover:border-neutral-400'
              }`}
            >
              <span
                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-black/15"
                style={{ backgroundColor: color.hex }}
              >
                {isActive && <Check className="h-3.5 w-3.5 text-white drop-shadow" aria-hidden="true" />}
              </span>
              <span className="truncate">{color.name}</span>
            </button>
          );
        })}
      </div>
      {error && <p className="text-xs font-medium text-red-600">{error}</p>}
    </div>
  );
});

export default function OrderForm() {
  const [logoError, setLogoError] = useState(false);

  // Live pricing config from Master Google Sheets API
  const [pricingConfig, setPricingConfig] = useState<PricingConfig>(DEFAULT_PRICING_CONFIG);
  const [pricingSource, setPricingSource] = useState<'sheets' | 'fallback' | 'loading'>('loading');
  const [driveConfigured, setDriveConfigured] = useState<boolean | null>(null);

  // Form fields (all 13 fields)
  const [customerName, setCustomerName] = useState('');
  const [customerWa, setCustomerWa] = useState('');
  const [customerEmail, setCustomerEmail] = useState('');
  const [groupName, setGroupName] = useState('');
  const [menuId, setMenuId] = useState<VestMenuId>('1_warna');
  const [colorPrimary, setColorPrimary] = useState('Navy Blue');
  const [colorSecondary, setColorSecondary] = useState('Khaki');
  const [mockupFiles, setMockupFiles] = useState<File[]>([]);
  const [members, setMembers] = useState<MemberRow[]>([INITIAL_MEMBER]);
  const [frontDesignFiles, setFrontDesignFiles] = useState<File[]>([]);
  const [backDesignFiles, setBackDesignFiles] = useState<File[]>([]);
  const [lanyardFiles, setLanyardFiles] = useState<File[]>([]);
  const [idCardFiles, setIdCardFiles] = useState<File[]>([]);
  const [paymentScheme, setPaymentScheme] = useState<PaymentSchemeId>('dp50');

  // UI & submission states
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState('');
  const [submitStage, setSubmitStage] = useState<'idle' | 'init' | 'upload' | 'finalize'>('idle');
  const [uploadProgressPct, setUploadProgressPct] = useState(0);
  const [invoiceResult, setInvoiceResult] = useState<InvoiceData | null>(null);

  useEffect(() => {
    let active = true;
    fetch('/api/pricing', { cache: 'no-store' })
      .then((res) => res.json())
      .then((data) => {
        if (!active) return;
        if (data?.pricing) setPricingConfig(data.pricing);
        setPricingSource(data?.source === 'sheets' ? 'sheets' : 'fallback');
        setDriveConfigured(Boolean(data?.driveConfigured));
      })
      .catch(() => {
        if (!active) return;
        setPricingSource('fallback');
        setDriveConfigured(false);
      });
    return () => {
      active = false;
    };
  }, []);

  const pricingPreview = useMemo(
    () =>
      calculateOrderPricing({
        menuId,
        members,
        paymentScheme,
        pricingConfig,
        uniqueCode: 0,
      }),
    [menuId, members, paymentScheme, pricingConfig]
  );

  const handleMemberChange = (id: string, field: keyof Omit<MemberRow, 'id'>, value: string) => {
    setMembers((prev) =>
      prev.map((m) => (m.id === id ? { ...m, [field]: value } : m))
    );
    if (errors.members) {
      setErrors((prev) => {
        const copy = { ...prev };
        delete copy.members;
        return copy;
      });
    }
  };

  const handleAddMember = () => {
    setMembers((prev) => [...prev, createMember()]);
  };

  const handleRemoveMember = (id: string) => {
    setMembers((prev) => (prev.length > 1 ? prev.filter((m) => m.id !== id) : prev));
  };

  const validateAll = (): Record<string, string> => {
    const errs: Record<string, string> = {};
    if (!customerName.trim()) errs.customerName = 'Nama lengkap pemesan wajib diisi.';
    if (!isValidIndoPhone(customerWa)) {
      errs.customerWa = 'Masukkan nomor WhatsApp Indonesia yang valid (contoh: 081234567890).';
    }
    if (!isValidEmail(customerEmail)) {
      errs.customerEmail = 'Masukkan alamat Gmail/email yang valid untuk pengiriman invoice.';
    }
    if (!groupName.trim()) errs.groupName = 'Nama kelompok wajib diisi.';
    if (!colorPrimary) errs.colorPrimary = 'Pilih warna utama vest.';
    if (menuId === '2_warna' && !colorSecondary) {
      errs.colorSecondary = 'Pilih warna kombinasi vest.';
    }
    if (mockupFiles.length === 0) {
      errs.mockupFiles = 'Unggah minimal 1 file mockup vest (gambar atau PDF).';
    }
    if (members.length === 0) {
      errs.members = 'Minimal 1 data anggota wajib diisi.';
    } else {
      const invalidIdx = members.findIndex((m) => !m.nama.trim() || !m.jabatan.trim());
      if (invalidIdx !== -1) {
        errs.members = `Lengkapi Nama Lengkap & Jabatan pada Anggota #${invalidIdx + 1}.`;
      }
    }
    if (frontDesignFiles.length === 0) {
      errs.frontDesignFiles = 'Unggah file Design Depan (Bordir Dada Kiri).';
    }
    if (backDesignFiles.length === 0) {
      errs.backDesignFiles = 'Unggah file Design Belakang (Bordir Punggung Atas).';
    }
    if (lanyardFiles.length === 0) {
      errs.lanyardFiles = 'Unggah file Design Lanyard.';
    }
    if (idCardFiles.length === 0) {
      errs.idCardFiles = 'Unggah file Design ID Card (depan & belakang).';
    }
    return errs;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const validationErrors = validateAll();
    if (Object.keys(validationErrors).length > 0) {
      setErrors(validationErrors);
      const firstKey = Object.keys(validationErrors)[0];
      const targetEl = document.querySelector(`[data-field="${firstKey}"]`);
      if (targetEl) {
        targetEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
      setSubmitError('Mohon lengkapi seluruh field wajib yang ditandai merah.');
      return;
    }

    setErrors({});

    try {
      setSubmitStage('init');
      setUploadProgressPct(0);

      // Build upload file manifest
      const manifest: Array<{
        id: string;
        slot: 'mockup' | 'frontDesign' | 'backDesign' | 'lanyard' | 'idCard';
        index?: number;
        totalInSlot?: number;
        originalName: string;
        mimeType: string;
        size: number;
        file: File;
      }> = [
        {
          id: 'mockup-0',
          slot: 'mockup',
          originalName: mockupFiles[0].name,
          mimeType: mockupFiles[0].type || 'application/octet-stream',
          size: mockupFiles[0].size,
          file: mockupFiles[0],
        },
        {
          id: 'front-0',
          slot: 'frontDesign',
          originalName: frontDesignFiles[0].name,
          mimeType: frontDesignFiles[0].type || 'application/octet-stream',
          size: frontDesignFiles[0].size,
          file: frontDesignFiles[0],
        },
        {
          id: 'back-0',
          slot: 'backDesign',
          originalName: backDesignFiles[0].name,
          mimeType: backDesignFiles[0].type || 'application/octet-stream',
          size: backDesignFiles[0].size,
          file: backDesignFiles[0],
        },
        {
          id: 'lanyard-0',
          slot: 'lanyard',
          originalName: lanyardFiles[0].name,
          mimeType: lanyardFiles[0].type || 'application/octet-stream',
          size: lanyardFiles[0].size,
          file: lanyardFiles[0],
        },
        ...idCardFiles.map((f, idx) => ({
          id: `idcard-${idx}`,
          slot: 'idCard' as const,
          index: idx,
          totalInSlot: idCardFiles.length,
          originalName: f.name,
          mimeType: f.type || 'application/octet-stream',
          size: f.size,
          file: f,
        })),
      ];

      // Step 1: Init order, create vendor folders & resumable upload sessions
      const initRes = await fetch('/api/orders/init', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          customerName: customerName.trim(),
          customerWa: customerWa.trim(),
          groupName: groupName.trim(),
          menuId,
          colorPrimary,
          colorSecondary: menuId === '2_warna' ? colorSecondary : undefined,
          members: members.map((m) => ({
            nama: m.nama.trim(),
            jabatan: m.jabatan.trim(),
            ukuran: m.ukuran,
          })),
          files: manifest.map(({ file: _file, ...meta }) => meta),
        }),
      });

      const initData = await initRes.json();
      if (!initRes.ok) {
        throw new Error(initData?.error || 'Gagal menyiapkan pemesanan.');
      }

      // Step 2: Direct browser -> Google Drive Resumable Uploads (bypasses Vercel 4.5 MB limit)
      let driveUploaded = false;
      const uploadedLinks: {
        mockupUrl: string | null;
        membersPdfUrl: string | null;
        frontDesignUrl: string | null;
        backDesignUrl: string | null;
        lanyardUrl: string | null;
        idCardUrls: string[];
      } = {
        mockupUrl: null,
        membersPdfUrl: initData.membersPdfUrl || null,
        frontDesignUrl: null,
        backDesignUrl: null,
        lanyardUrl: null,
        idCardUrls: [],
      };

      if (initData.driveConfigured && Array.isArray(initData.uploadSessions) && initData.uploadSessions.length > 0) {
        setSubmitStage('upload');
        const totalBytes = manifest.reduce((sum, item) => sum + Math.max(1, item.size), 0);
        const loadedMap = new Map<string, number>();

        const reportProgress = () => {
          const sumLoaded = Array.from(loadedMap.values()).reduce((a, b) => a + b, 0);
          setUploadProgressPct(Math.min(100, Math.round((sumLoaded / totalBytes) * 100)));
        };

        for (const session of initData.uploadSessions as Array<{
          id: string;
          slot: string;
          uploadUrl: string;
        }>) {
          const item = manifest.find((m) => m.id === session.id);
          if (!item) continue;
          const uploaded = await uploadFileResumable(session.uploadUrl, item.file, (loaded) => {
            loadedMap.set(item.id, loaded);
            reportProgress();
          });
          if (uploaded.fileUrl) {
            if (item.slot === 'mockup') uploadedLinks.mockupUrl = uploaded.fileUrl;
            else if (item.slot === 'frontDesign') uploadedLinks.frontDesignUrl = uploaded.fileUrl;
            else if (item.slot === 'backDesign') uploadedLinks.backDesignUrl = uploaded.fileUrl;
            else if (item.slot === 'lanyard') uploadedLinks.lanyardUrl = uploaded.fileUrl;
            else if (item.slot === 'idCard') uploadedLinks.idCardUrls.push(uploaded.fileUrl);
          }
        }
        driveUploaded = true;
      }

      // Step 3: Finalize pricing, Dynamic QRIS, Master Sheets, and Gmail HTML Invoice
      setSubmitStage('finalize');
      const finRes = await fetch('/api/orders/finalize', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          invoiceNo: initData.invoiceNo,
          uniqueCode: initData.uniqueCode,
          customerName: customerName.trim(),
          customerWa: customerWa.trim(),
          customerEmail: customerEmail.trim(),
          groupName: groupName.trim(),
          menuId,
          colorPrimary,
          colorSecondary: menuId === '2_warna' ? colorSecondary : undefined,
          paymentScheme,
          members: members.map((m) => ({
            nama: m.nama.trim(),
            jabatan: m.jabatan.trim(),
            ukuran: m.ukuran,
          })),
          vestFolderUrl: initData.vestFolderUrl,
          lanyardFolderUrl: initData.lanyardFolderUrl,
          driveUploaded,
          fileLinks: uploadedLinks,
          fileSummary: {
            mockup: mockupFiles[0]?.name,
            frontDesign: frontDesignFiles[0]?.name,
            backDesign: backDesignFiles[0]?.name,
            lanyard: lanyardFiles[0]?.name,
            idCards: idCardFiles.map((f) => f.name),
          },
        }),
      });

      const finData = await finRes.json();
      if (!finRes.ok) {
        throw new Error(finData?.error || 'Gagal membuat invoice & QRIS Dinamis.');
      }

      setInvoiceResult(finData as InvoiceData);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      console.error('Order submit error:', err);
      setSubmitError(
        err instanceof Error
          ? err.message
          : 'Terjadi kesalahan saat memproses pesanan. Silakan coba lagi.'
      );
    } finally {
      setSubmitStage('idle');
    }
  };

  const handleResetAll = () => {
    setInvoiceResult(null);
    setSubmitError('');
    setErrors({});
    setCustomerName('');
    setCustomerWa('');
    setCustomerEmail('');
    setGroupName('');
    setMenuId('1_warna');
    setColorPrimary('Navy Blue');
    setColorSecondary('Khaki');
    setMockupFiles([]);
    setMembers([{ ...INITIAL_MEMBER }]);
    setFrontDesignFiles([]);
    setBackDesignFiles([]);
    setLanyardFiles([]);
    setIdCardFiles([]);
    setPaymentScheme('dp50');
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const isBusy = submitStage !== 'idle';

  return (
    <div className="min-h-dvh bg-brand-paper font-edgy text-brand-obsidian">
      {/* Branded Mobile-First Header */}
      <header className="sticky top-0 z-30 border-b border-white/10 bg-brand-obsidian text-white">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <Link href="/" className="flex min-w-0 items-center gap-2.5">
            {process.env.NEXT_PUBLIC_BRAND_LOGO_URL && !logoError ? (
              <img
                src={process.env.NEXT_PUBLIC_BRAND_LOGO_URL}
                alt="ABC Supply"
                className="h-8 w-auto max-w-[120px] object-contain"
                onError={() => setLogoError(true)}
              />
            ) : (
              <span className="font-brand text-sm tracking-wider text-brand-gold sm:text-base">
                ABC SUPPLY
              </span>
            )}
          </Link>

          <nav className="flex shrink-0 items-center gap-2">
            <Link
              href="/mockup"
              className="rounded-lg border border-white/25 px-3 py-1.5 font-rebel text-[11px] font-bold uppercase tracking-wide text-white transition hover:border-brand-gold hover:text-brand-gold"
            >
              Mockup 3D
            </Link>
            <Link
              href="/"
              className="rounded-lg bg-white/10 px-3 py-1.5 font-rebel text-[11px] font-bold uppercase tracking-wide text-white transition hover:bg-white/20"
            >
              Menu
            </Link>
          </nav>
        </div>
      </header>

      {invoiceResult ? (
        <InvoiceSuccessView invoice={invoiceResult} onNewOrder={handleResetAll} />
      ) : (
        <main className="mx-auto max-w-2xl px-4 pb-32 pt-5 sm:pt-7">
          {/* Intro Card (Google Form Accent Strip + Rebel Typography) */}
          <section className="overflow-hidden rounded-2xl border border-brand-line bg-white shadow-sm">
            <div className="h-2.5 w-full bg-gradient-to-r from-brand-obsidian via-brand-obsidian to-brand-gold" />
            <div className="p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h1 className="font-rebel text-2xl font-extrabold uppercase leading-tight tracking-tight text-brand-obsidian sm:text-3xl">
                  Form Pemesanan Paket KKN
                </h1>
                <span className="-rotate-1 inline-flex items-center gap-1 rounded-md border-2 border-brand-obsidian bg-brand-gold px-2.5 py-1 font-rebel text-[10px] font-extrabold uppercase tracking-wider text-brand-obsidian shadow-[2px_2px_0_#151417]">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  QRIS Dinamis 0% Admin
                </span>
              </div>
              <p className="mt-2 text-sm leading-relaxed text-brand-muted">
                Lengkapi 13 data pemesanan Vest, Lanyard, dan ID Card di bawah ini. Total harga &amp; biaya ukuran jumbo dihitung otomatis.
              </p>
              <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-brand-muted">
                <span className="inline-flex items-center gap-1">
                  <ShieldCheck className="h-3.5 w-3.5 text-emerald-600" aria-hidden="true" />
                  {pricingSource === 'sheets'
                    ? 'Tarif tersinkron dari Google Sheets'
                    : pricingSource === 'loading'
                      ? 'Memuat tarif...'
                      : 'Tarif default aktif'}
                </span>
                {driveConfigured === false && (
                  <span className="text-amber-700">
                    Mode lokal (Google Drive OAuth belum diisi)
                  </span>
                )}
              </div>
            </div>
          </section>

          <form onSubmit={handleSubmit} noValidate className="mt-4 space-y-4">
            {/* Section 1: Data Pemesan & Kelompok (Fields 1-4) */}
            <section className="space-y-4 rounded-2xl border border-brand-line bg-white p-5 shadow-sm sm:p-6">
              <div className="border-b border-brand-line pb-3">
                <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian sm:text-lg">
                  1. Data Pemesan &amp; Kelompok
                </h2>
                <p className="text-xs text-brand-muted">
                  Invoice &amp; QRIS Dinamis otomatis dikirim ke Gmail Anda.
                </p>
              </div>

              <div data-field="customerName" className="space-y-1.5">
                <label htmlFor="customer-name" className="block text-sm font-semibold text-brand-obsidian">
                  Nama Lengkap Pemesan <span className="text-red-600">*</span>
                </label>
                <input
                  id="customer-name"
                  type="text"
                  autoComplete="name"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  placeholder="Contoh: Budi Santoso"
                  className={`min-h-[48px] w-full rounded-xl border px-3.5 text-sm text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40 ${
                    errors.customerName ? 'border-red-400 bg-red-50/40' : 'border-brand-line bg-brand-paper/60'
                  }`}
                />
                {errors.customerName && (
                  <p className="text-xs font-medium text-red-600">{errors.customerName}</p>
                )}
              </div>

              <div data-field="customerWa" className="space-y-1.5">
                <label htmlFor="customer-wa" className="block text-sm font-semibold text-brand-obsidian">
                  Nomor WhatsApp Pemesan <span className="text-red-600">*</span>
                </label>
                <input
                  id="customer-wa"
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  value={customerWa}
                  onChange={(e) => setCustomerWa(e.target.value)}
                  placeholder="0812xxxxxxxx"
                  className={`min-h-[48px] w-full rounded-xl border px-3.5 text-sm text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40 ${
                    errors.customerWa ? 'border-red-400 bg-red-50/40' : 'border-brand-line bg-brand-paper/60'
                  }`}
                />
                <p className="text-[11px] text-brand-muted">Format Indonesia: 08xx atau +628xx</p>
                {errors.customerWa && (
                  <p className="text-xs font-medium text-red-600">{errors.customerWa}</p>
                )}
              </div>

              <div data-field="customerEmail" className="space-y-1.5">
                <label htmlFor="customer-email" className="block text-sm font-semibold text-brand-obsidian">
                  Alamat Gmail Pemesan <span className="text-red-600">*</span>
                </label>
                <input
                  id="customer-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  value={customerEmail}
                  onChange={(e) => setCustomerEmail(e.target.value)}
                  placeholder="nama@gmail.com"
                  className={`min-h-[48px] w-full rounded-xl border px-3.5 text-sm text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40 ${
                    errors.customerEmail ? 'border-red-400 bg-red-50/40' : 'border-brand-line bg-brand-paper/60'
                  }`}
                />
                {errors.customerEmail && (
                  <p className="text-xs font-medium text-red-600">{errors.customerEmail}</p>
                )}
              </div>

              <div data-field="groupName" className="space-y-1.5">
                <label htmlFor="group-name" className="block text-sm font-semibold text-brand-obsidian">
                  Nama Kelompok <span className="text-red-600">*</span>
                </label>
                <input
                  id="group-name"
                  type="text"
                  value={groupName}
                  onChange={(e) => setGroupName(e.target.value)}
                  placeholder="KKN Desa Penari - Kelompok 61 Unsika"
                  className={`min-h-[48px] w-full rounded-xl border px-3.5 text-sm text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40 ${
                    errors.groupName ? 'border-red-400 bg-red-50/40' : 'border-brand-line bg-brand-paper/60'
                  }`}
                />
                {errors.groupName && (
                  <p className="text-xs font-medium text-red-600">{errors.groupName}</p>
                )}
              </div>
            </section>

            {/* Section 2: Pilih Menu & Warna Vest (Fields 5-6) */}
            <section className="space-y-5 rounded-2xl border border-brand-line bg-white p-5 shadow-sm sm:p-6">
              <div className="border-b border-brand-line pb-3">
                <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian sm:text-lg">
                  2. Menu &amp; Warna Vest
                </h2>
                <p className="text-xs text-brand-muted">
                  Pilih paket 1 warna atau kombinasi 2 warna.
                </p>
              </div>

              <div className="space-y-2.5">
                <p className="text-sm font-semibold text-brand-obsidian">
                  Pilih Menu Vest <span className="text-red-600">*</span>
                </p>
                <div className="grid gap-3 sm:grid-cols-2">
                  {VEST_MENUS.map((menu) => {
                    const isSelected = menuId === menu.id;
                    const price =
                      menu.id === '2_warna'
                        ? pricingConfig.price2Warna
                        : pricingConfig.price1Warna;
                    return (
                      <button
                        key={menu.id}
                        type="button"
                        onClick={() => setMenuId(menu.id)}
                        aria-pressed={isSelected}
                        className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition active:scale-[0.99] ${
                          isSelected
                            ? 'border-brand-obsidian bg-amber-50/70 shadow-sm'
                            : 'border-brand-line bg-brand-paper/40 hover:border-neutral-400'
                        }`}
                      >
                        <div className="flex w-full items-start justify-between gap-2">
                          <span className="font-rebel text-sm font-extrabold leading-snug tracking-tight text-brand-obsidian sm:text-base">
                            {menu.label}
                          </span>
                          <span
                            className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                              isSelected
                                ? 'border-brand-obsidian bg-brand-obsidian text-brand-gold'
                                : 'border-neutral-300 bg-white'
                            }`}
                          >
                            {isSelected && <Check className="h-3 w-3" aria-hidden="true" />}
                          </span>
                        </div>
                        <p className="mt-1.5 text-xs leading-relaxed text-brand-muted">
                          {menu.desc}
                        </p>
                        <p className="mt-3 text-base font-extrabold tabular-nums text-brand-obsidian">
                          {formatIDR(price)}{' '}
                          <span className="text-xs font-medium text-brand-muted">/ pcs</span>
                        </p>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div data-field="colorPrimary">
                <ColorSwatchGrid
                  label={menuId === '2_warna' ? 'Warna Utama Vest' : 'Pilih Warna Vest'}
                  selected={colorPrimary}
                  onSelect={setColorPrimary}
                  error={errors.colorPrimary}
                />
              </div>

              {menuId === '2_warna' && (
                <div
                  data-field="colorSecondary"
                  className="rounded-xl border border-brand-line bg-brand-paper/70 p-4"
                >
                  <ColorSwatchGrid
                    label="Warna Kombinasi Vest"
                    selected={colorSecondary}
                    onSelect={setColorSecondary}
                    error={errors.colorSecondary}
                  />
                </div>
              )}
            </section>

            {/* Section 3: Daftar Anggota & Ringkasan Jumbo (Fields 8-9) */}
            <section className="space-y-4 rounded-2xl border border-brand-line bg-white p-5 shadow-sm sm:p-6">
              <div className="flex items-start justify-between gap-3 border-b border-brand-line pb-3">
                <div>
                  <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian sm:text-lg">
                    3. Daftar Anggota &amp; Ukuran
                  </h2>
                  <p className="text-xs text-brand-muted">
                    Ukuran S–XXL normal. Mulai XXXL +{formatIDR(pricingConfig.jumboStepFee)} per tingkat ukuran.
                  </p>
                </div>
                <span className="shrink-0 rounded-full bg-brand-obsidian px-3 py-1 text-xs font-bold tabular-nums text-brand-gold">
                  {members.length} pcs
                </span>
              </div>

              <div data-field="members" className="space-y-3">
                {members.map((member, index) => {
                  const extraFee = getJumboFee(member.ukuran, pricingConfig.jumboStepFee);
                  return (
                    <div
                      key={member.id}
                      className="space-y-3 rounded-xl border border-brand-line bg-brand-paper/60 p-4"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs font-bold uppercase tracking-wider text-brand-obsidian">
                          Anggota #{index + 1}
                        </span>
                        {members.length > 1 && (
                          <button
                            type="button"
                            onClick={() => handleRemoveMember(member.id)}
                            aria-label={`Hapus anggota #${index + 1}`}
                            className="inline-flex min-h-[34px] items-center gap-1 rounded-lg border border-red-200 bg-white px-2.5 text-xs font-semibold text-red-600 transition hover:bg-red-50 active:scale-95"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            Hapus
                          </button>
                        )}
                      </div>

                      <div className="space-y-2.5 sm:grid sm:grid-cols-3 sm:gap-2.5 sm:space-y-0">
                        <div>
                          <label
                            htmlFor={`m-nama-${member.id}`}
                            className="mb-1 block text-xs font-semibold text-brand-muted"
                          >
                            Nama Lengkap
                          </label>
                          <input
                            id={`m-nama-${member.id}`}
                            type="text"
                            value={member.nama}
                            onChange={(e) => handleMemberChange(member.id, 'nama', e.target.value)}
                            placeholder="Nama bordir"
                            className="min-h-[44px] w-full rounded-xl border border-brand-line bg-white px-3 text-sm text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`m-jab-${member.id}`}
                            className="mb-1 block text-xs font-semibold text-brand-muted"
                          >
                            Jabatan
                          </label>
                          <input
                            id={`m-jab-${member.id}`}
                            type="text"
                            value={member.jabatan}
                            onChange={(e) => handleMemberChange(member.id, 'jabatan', e.target.value)}
                            placeholder="Anggota / Ketua"
                            className="min-h-[44px] w-full rounded-xl border border-brand-line bg-white px-3 text-sm text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40"
                          />
                        </div>

                        <div>
                          <label
                            htmlFor={`m-size-${member.id}`}
                            className="mb-1 block text-xs font-semibold text-brand-muted"
                          >
                            Ukuran
                          </label>
                          <select
                            id={`m-size-${member.id}`}
                            value={member.ukuran}
                            onChange={(e) =>
                              handleMemberChange(member.id, 'ukuran', e.target.value)
                            }
                            className="min-h-[44px] w-full rounded-xl border border-brand-line bg-white px-3 text-sm font-semibold text-brand-obsidian outline-none transition focus:border-brand-obsidian focus:ring-2 focus:ring-brand-gold/40"
                          >
                            {VEST_SIZES.map((sz) => {
                              const szFee = getJumboFee(sz, pricingConfig.jumboStepFee);
                              return (
                                <option key={sz} value={sz}>
                                  {sz}
                                  {szFee > 0 ? ` (+${formatIDR(szFee)})` : ''}
                                </option>
                              );
                            })}
                          </select>
                        </div>
                      </div>

                      {extraFee > 0 && (
                        <p className="inline-block rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-semibold text-amber-900">
                          Ukuran Jumbo {member.ukuran}: biaya tambahan +{formatIDR(extraFee)}
                        </p>
                      )}
                    </div>
                  );
                })}
                {errors.members && (
                  <p className="text-xs font-medium text-red-600">{errors.members}</p>
                )}
              </div>

              <button
                type="button"
                onClick={handleAddMember}
                className="flex min-h-[48px] w-full items-center justify-center gap-2 rounded-xl border-2 border-dashed border-brand-obsidian/40 bg-brand-paper px-4 text-sm font-bold text-brand-obsidian transition hover:border-brand-obsidian hover:bg-amber-50/50 active:scale-[0.99]"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                <span>Tambah Anggota</span>
              </button>

              {/* Field 9: Auto Jumbo Size Summary */}
              <div
                className={`rounded-xl border p-4 ${
                  pricingPreview.totalJumboPcs > 0
                    ? 'border-amber-300 bg-amber-50/80'
                    : 'border-brand-line bg-brand-paper'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-brand-obsidian">
                    Ringkasan Tambahan Ukuran Jumbo (Otomatis)
                  </h3>
                  <span className="shrink-0 whitespace-nowrap text-sm font-extrabold tabular-nums text-brand-obsidian">
                    +{formatIDR(pricingPreview.jumboSubtotal)}
                  </span>
                </div>
                {pricingPreview.jumboBreakdown.length === 0 ? (
                  <p className="mt-1 text-xs text-brand-muted">
                    Belum ada anggota ukuran XXXL ke atas — biaya tambahan jumbo Rp 0.
                  </p>
                ) : (
                  <ul className="mt-2 space-y-1 text-xs text-amber-950">
                    {pricingPreview.jumboBreakdown.map((item) => (
                      <li key={item.size} className="flex justify-between gap-2 font-medium">
                        <span>
                          {item.count} pcs ukuran <strong>{item.size}</strong> (×{' '}
                          {formatIDR(item.feePerPcs)})
                        </span>
                        <span className="tabular-nums font-bold">
                          +{formatIDR(item.subtotal)}
                        </span>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            </section>

            {/* Section 4: Upload File Desain (Fields 7, 10, 11, 12, 13) */}
            <section className="space-y-6 rounded-2xl border border-brand-line bg-white p-5 shadow-sm sm:p-6">
              <div className="border-b border-brand-line pb-3">
                <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian sm:text-lg">
                  4. Upload Mockup &amp; File Desain
                </h2>
                <p className="text-xs text-brand-muted">
                  Mendukung file besar (PDF/AI/CDR/ZIP) — otomatis dipisah ke folder vendor Vest &amp; Lanyard.
                </p>
              </div>

              <div data-field="mockupFiles">
                <FileUploadCard
                  id="upload-mockup"
                  label="Mockup Vest"
                  hint="Format gambar (PNG/JPG/WEBP) atau PDF hasil desain mockup."
                  accept="image/png,image/jpeg,image/webp,application/pdf"
                  files={mockupFiles}
                  onChange={setMockupFiles}
                  error={errors.mockupFiles}
                  example={{
                    title: 'Mockup Vest (Depan & Belakang)',
                    caption:
                      'Tampak depan & belakang jelas seperti hasil unduhan dari Studio Mockup 3D.',
                    imageSrc: '/examples/contoh-mockup-vest.jpg',
                    alt: 'Contoh mockup vest tampak depan dan belakang ABC Supply',
                    layout: 'card',
                  }}
                  extraAction={
                    <Link
                      href="/mockup"
                      className="text-xs font-semibold text-amber-800 underline underline-offset-2 hover:text-brand-obsidian"
                    >
                      Buat di studio 3D
                    </Link>
                  }
                />
              </div>

              <div data-field="frontDesignFiles" className="border-t border-brand-line pt-5">
                <FileUploadCard
                  id="upload-front"
                  label="Design Depan (Bordir Dada Kiri)"
                  hint="Format: PNG, JPG, PDF, SVG, atau ZIP."
                  accept=".png,.jpg,.jpeg,.pdf,.svg,.zip,image/png,image/jpeg,application/pdf,image/svg+xml,application/zip"
                  files={frontDesignFiles}
                  onChange={setFrontDesignFiles}
                  error={errors.frontDesignFiles}
                />
              </div>

              <div data-field="backDesignFiles" className="border-t border-brand-line pt-5">
                <FileUploadCard
                  id="upload-back"
                  label="Design Belakang (Bordir Punggung Atas)"
                  hint="Format: PNG, JPG, PDF, SVG, atau ZIP."
                  accept=".png,.jpg,.jpeg,.pdf,.svg,.zip,image/png,image/jpeg,application/pdf,image/svg+xml,application/zip"
                  files={backDesignFiles}
                  onChange={setBackDesignFiles}
                  error={errors.backDesignFiles}
                />
              </div>

              <div data-field="lanyardFiles" className="border-t border-brand-line pt-5">
                <FileUploadCard
                  id="upload-lanyard"
                  label="Design Lanyard"
                  hint="Format: PDF, PNG, JPG, AI, atau CDR."
                  accept=".pdf,.png,.jpg,.jpeg,.ai,.cdr,application/pdf,image/png,image/jpeg"
                  files={lanyardFiles}
                  onChange={setLanyardFiles}
                  error={errors.lanyardFiles}
                  example={{
                    title: 'Design Lanyard (Format 90 × 2 cm)',
                    caption:
                      'Desain memanjang 90 × 2 cm siap cetak. Geser ke samping untuk melihat detail atau tap Perbesar.',
                    imageSrc: '/examples/contoh-design-lanyard.webp',
                    alt: 'Contoh desain lanyard format memanjang 90 x 2 cm',
                    layout: 'ribbon',
                    pdfHref: '/examples/contoh-design-lanyard.pdf',
                  }}
                />
              </div>

              <div data-field="idCardFiles" className="border-t border-brand-line pt-5">
                <FileUploadCard
                  id="upload-idcard"
                  label="Design ID Card — Depan & Belakang"
                  hint="Bisa 1 file PDF multi-halaman atau unggah beberapa file gambar sekaligus."
                  accept=".pdf,.png,.jpg,.jpeg,.webp,application/pdf,image/png,image/jpeg,image/webp"
                  files={idCardFiles}
                  multiple
                  onChange={setIdCardFiles}
                  error={errors.idCardFiles}
                />
              </div>
            </section>

            {/* Section 5: Skema Pembayaran & Ringkasan Harga */}
            <section
              id="section-payment"
              className="space-y-4 rounded-2xl border border-brand-line bg-white p-5 shadow-sm sm:p-6"
            >
              <div className="border-b border-brand-line pb-3">
                <h2 className="font-rebel text-base font-extrabold uppercase tracking-tight text-brand-obsidian sm:text-lg">
                  5. Skema Pembayaran
                </h2>
                <p className="text-xs text-brand-muted">
                  3 digit kode unik acak akan ditambahkan otomatis pada nominal akhir untuk memudahkan verifikasi mutasi.
                </p>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <button
                  type="button"
                  onClick={() => setPaymentScheme('dp50')}
                  aria-pressed={paymentScheme === 'dp50'}
                  className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition active:scale-[0.99] ${
                    paymentScheme === 'dp50'
                      ? 'border-brand-obsidian bg-amber-50/70'
                      : 'border-brand-line bg-brand-paper/40 hover:border-neutral-400'
                  }`}
                >
                  <span className="font-rebel text-base font-extrabold tracking-tight text-brand-obsidian">
                    DP {pricingConfig.dpPercent}%
                  </span>
                  <span className="mt-1 text-xs text-brand-muted">
                    Bayar uang muka sekarang, sisa pelunasan saat produksi selesai.
                  </span>
                  <span className="mt-2.5 text-base font-extrabold tabular-nums text-brand-obsidian">
                    {formatIDR(Math.round((pricingPreview.grandTotal * pricingConfig.dpPercent) / 100))}
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => setPaymentScheme('lunas')}
                  aria-pressed={paymentScheme === 'lunas'}
                  className={`flex flex-col items-start rounded-2xl border-2 p-4 text-left transition active:scale-[0.99] ${
                    paymentScheme === 'lunas'
                      ? 'border-brand-obsidian bg-amber-50/70'
                      : 'border-brand-line bg-brand-paper/40 hover:border-neutral-400'
                  }`}
                >
                  <span className="font-rebel text-base font-extrabold tracking-tight text-brand-obsidian">
                    Bayar Lunas 100%
                  </span>
                  <span className="mt-1 text-xs text-brand-muted">
                    Langsung lunas tanpa sisa tagihan pelunasan.
                  </span>
                  <span className="mt-2.5 text-base font-extrabold tabular-nums text-brand-obsidian">
                    {formatIDR(pricingPreview.grandTotal)}
                  </span>
                </button>
              </div>

              <div className="rounded-xl border border-brand-line bg-brand-paper p-4 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-brand-muted">
                    Paket ({pricingPreview.totalPcs} × {formatIDR(pricingPreview.unitPrice)})
                  </span>
                  <span className="font-semibold tabular-nums text-brand-obsidian">
                    {formatIDR(pricingPreview.baseSubtotal)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between gap-2">
                  <span className="text-brand-muted">
                    Tambahan Ukuran Jumbo ({pricingPreview.totalJumboPcs} pcs)
                  </span>
                  <span className="font-semibold tabular-nums text-brand-obsidian">
                    {formatIDR(pricingPreview.jumboSubtotal)}
                  </span>
                </div>
                <div className="mt-2.5 flex justify-between gap-2 border-t border-dashed border-brand-line pt-2.5">
                  <span className="font-bold text-brand-obsidian">Total Harga</span>
                  <span className="font-extrabold tabular-nums text-brand-obsidian">
                    {formatIDR(pricingPreview.grandTotal)}
                  </span>
                </div>
                <div className="mt-1.5 flex justify-between gap-2">
                  <span className="font-semibold text-emerald-800">
                    Estimasi Bayar Sekarang ({paymentScheme === 'dp50' ? `DP ${pricingConfig.dpPercent}%` : 'Lunas'})
                  </span>
                  <span className="font-extrabold tabular-nums text-emerald-800">
                    {formatIDR(pricingPreview.payableBase)} + kode unik
                  </span>
                </div>
                {pricingPreview.remainingBalance > 0 && (
                  <div className="mt-1 flex justify-between gap-2 text-xs text-amber-800">
                    <span>Sisa Pelunasan</span>
                    <span className="font-bold tabular-nums">
                      {formatIDR(pricingPreview.remainingBalance)}
                    </span>
                  </div>
                )}
              </div>

              {submitError && (
                <div className="flex items-start gap-2.5 rounded-xl border border-red-300 bg-red-50 p-3.5 text-sm text-red-700">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" aria-hidden="true" />
                  <p>{submitError}</p>
                </div>
              )}

              {submitStage === 'upload' && (
                <div className="space-y-1.5 rounded-xl border border-brand-line bg-brand-paper p-3.5">
                  <div className="flex justify-between text-xs font-semibold text-brand-obsidian">
                    <span>Mengunggah file desain ke Google Drive...</span>
                    <span className="tabular-nums">{uploadProgressPct}%</span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-neutral-200">
                    <div
                      className="h-full bg-brand-goldDark transition-all duration-150"
                      style={{ width: `${uploadProgressPct}%` }}
                    />
                  </div>
                </div>
              )}

              <button
                type="submit"
                disabled={isBusy}
                className="flex min-h-[54px] w-full items-center justify-center gap-2 rounded-2xl bg-brand-obsidian px-6 font-rebel text-sm font-extrabold uppercase tracking-wide text-brand-gold shadow-sm transition hover:bg-neutral-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-60 sm:text-base"
              >
                {isBusy ? (
                  <>
                    <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" />
                    <span>
                      {submitStage === 'init'
                        ? 'Menyiapkan folder & invoice...'
                        : submitStage === 'upload'
                          ? `Mengunggah file (${uploadProgressPct}%)...`
                          : 'Membuat QRIS Dinamis & email...'}
                    </span>
                  </>
                ) : (
                  <>
                    <span>Buat Invoice &amp; QRIS Dinamis</span>
                    <ChevronRight className="h-5 w-5" aria-hidden="true" />
                  </>
                )}
              </button>
            </section>
          </form>
        </main>
      )}

      {/* Sticky Bottom Summary Bar (Mobile-First) */}
      {!invoiceResult && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-brand-line bg-white/95 shadow-[0_-4px_20px_rgba(0,0,0,0.08)] backdrop-blur-sm">
          <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
            <div className="min-w-0">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-brand-muted">
                {pricingPreview.totalPcs} pcs ·{' '}
                {paymentScheme === 'dp50' ? `DP ${pricingConfig.dpPercent}%` : 'Lunas 100%'}
              </p>
              <p className="truncate font-rebel text-lg font-extrabold tabular-nums text-brand-obsidian sm:text-xl">
                {formatIDR(pricingPreview.payableBase)}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                const el = document.getElementById('section-payment');
                el?.scrollIntoView({ behavior: 'smooth', block: 'start' });
              }}
              className="inline-flex min-h-[44px] shrink-0 items-center gap-1 rounded-xl bg-brand-obsidian px-4 font-rebel text-xs font-extrabold uppercase tracking-wide text-brand-gold transition hover:bg-neutral-800 active:scale-95 sm:text-sm"
            >
              <span>Lanjut Bayar</span>
              <ChevronRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
