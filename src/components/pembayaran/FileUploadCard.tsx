'use client';

import { memo, useEffect, useState } from 'react';
import {
  ExternalLink,
  FileText,
  Image as ImageIcon,
  Trash2,
  Upload,
  X,
  ZoomIn,
} from 'lucide-react';

export interface FileUploadExample {
  title: string;
  caption: string;
  imageSrc: string;
  alt: string;
  layout?: 'card' | 'ribbon';
  pdfHref?: string;
}

interface FileUploadCardProps {
  id: string;
  label: string;
  hint: string;
  accept: string;
  files: File[];
  multiple?: boolean;
  required?: boolean;
  error?: string;
  onChange: (files: File[]) => void;
  extraAction?: React.ReactNode;
  example?: FileUploadExample;
}

function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

function FilePreviewItem({
  file,
  onRemove,
}: {
  file: File;
  onRemove: () => void;
}) {
  const isImage = file.type.startsWith('image/') && !file.type.includes('svg');
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!isImage) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => URL.revokeObjectURL(url);
  }, [file, isImage]);

  return (
    <div className="flex items-center gap-3 rounded-xl border border-brand-line bg-brand-paper p-2.5">
      <div className="flex h-12 w-12 shrink-0 items-center justify-center overflow-hidden rounded-lg border border-brand-line bg-white text-brand-muted">
        {previewUrl ? (
          <img
            src={previewUrl}
            alt={file.name}
            className="h-full w-full object-cover"
          />
        ) : file.type.startsWith('image/') ? (
          <ImageIcon className="h-5 w-5" aria-hidden="true" />
        ) : (
          <FileText className="h-5 w-5" aria-hidden="true" />
        )}
      </div>
      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-medium text-brand-obsidian">{file.name}</p>
        <p className="text-xs text-brand-muted">{formatFileSize(file.size)}</p>
      </div>
      <button
        type="button"
        onClick={onRemove}
        aria-label={`Hapus file ${file.name}`}
        className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-brand-line bg-white text-red-600 transition hover:bg-red-50 active:scale-95"
      >
        <Trash2 className="h-4 w-4" aria-hidden="true" />
      </button>
    </div>
  );
}

function FileUploadCard({
  id,
  label,
  hint,
  accept,
  files,
  multiple = false,
  required = true,
  error,
  onChange,
  extraAction,
  example,
}: FileUploadCardProps) {
  const [lightboxOpen, setLightboxOpen] = useState(false);

  useEffect(() => {
    if (!lightboxOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setLightboxOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [lightboxOpen]);

  const handleSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const picked = Array.from(e.target.files || []);
    if (picked.length === 0) return;
    if (multiple) {
      onChange([...files, ...picked]);
    } else {
      onChange([picked[0]]);
    }
    e.target.value = '';
  };

  const handleRemove = (idx: number) => {
    onChange(files.filter((_, i) => i !== idx));
  };

  const isRibbon = example?.layout === 'ribbon';

  return (
    <div className="min-w-0 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <label htmlFor={id} className="block text-sm font-semibold text-brand-obsidian">
          {label}
          {required && <span className="ml-1 text-red-600">*</span>}
        </label>
        {extraAction}
      </div>
      <p className="text-xs leading-relaxed text-brand-muted">{hint}</p>

      {example && (
        <div className="min-w-0 max-w-full overflow-hidden rounded-xl border border-brand-line bg-brand-paper p-3">
          <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex min-w-0 items-center gap-2">
              <span className="shrink-0 rounded-full bg-brand-obsidian px-2 py-0.5 font-rebel text-[10px] font-bold uppercase tracking-wide text-brand-gold">
                Contoh
              </span>
              <span className="truncate text-xs font-semibold text-brand-obsidian">
                {example.title}
              </span>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-brand-line bg-white px-2.5 text-[11px] font-semibold text-brand-obsidian transition hover:border-brand-obsidian active:scale-95"
              >
                <ZoomIn className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Perbesar</span>
              </button>
              {example.pdfHref && (
                <a
                  href={example.pdfHref}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-[30px] items-center gap-1 rounded-lg border border-brand-line bg-white px-2.5 text-[11px] font-semibold text-brand-obsidian transition hover:border-brand-obsidian active:scale-95"
                >
                  <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Buka PDF</span>
                </a>
              )}
            </div>
          </div>

          {isRibbon ? (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Perbesar ${example.title}`}
              className="block w-full max-w-full cursor-zoom-in overflow-x-auto rounded-lg border border-brand-line bg-neutral-100 p-2 text-left focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
            >
              <img
                src={example.imageSrc}
                alt={example.alt}
                loading="lazy"
                decoding="async"
                className="block h-12 w-auto max-w-none rounded"
              />
            </button>
          ) : (
            <button
              type="button"
              onClick={() => setLightboxOpen(true)}
              aria-label={`Perbesar ${example.title}`}
              className="block w-full cursor-zoom-in overflow-hidden rounded-lg border border-brand-line bg-brand-obsidian focus:outline-none focus:ring-2 focus:ring-brand-gold/50"
            >
              <img
                src={example.imageSrc}
                alt={example.alt}
                loading="lazy"
                decoding="async"
                className="max-h-56 w-full object-contain"
              />
            </button>
          )}

          <p className="mt-2 text-[11px] leading-relaxed text-brand-muted">
            {example.caption}
          </p>
        </div>
      )}

      <input
        id={id}
        type="file"
        accept={accept}
        multiple={multiple}
        onChange={handleSelect}
        className="sr-only"
      />

      <label
        htmlFor={id}
        className={`flex min-h-[76px] w-full cursor-pointer flex-col items-center justify-center gap-1.5 rounded-xl border-2 border-dashed px-4 py-4 text-center transition active:scale-[0.99] ${
          error
            ? 'border-red-400 bg-red-50/60 text-red-700'
            : files.length > 0
              ? 'border-brand-obsidian/30 bg-brand-paper text-brand-obsidian hover:border-brand-obsidian'
              : 'border-brand-line bg-brand-paper/70 text-brand-muted hover:border-brand-goldDark hover:bg-amber-50/40'
        }`}
      >
        <Upload className="h-5 w-5" aria-hidden="true" />
        <span className="text-sm font-semibold text-brand-obsidian">
          {files.length === 0
            ? multiple
              ? 'Tap untuk pilih file (bisa lebih dari 1)'
              : 'Tap untuk unggah file'
            : multiple
              ? '+ Tambah file lagi'
              : 'Ganti file'}
        </span>
      </label>

      {files.length > 0 && (
        <div className="space-y-2">
          {files.map((file, idx) => (
            <FilePreviewItem
              key={`${file.name}-${file.size}-${idx}`}
              file={file}
              onRemove={() => handleRemove(idx)}
            />
          ))}
        </div>
      )}

      {error && <p className="text-xs font-medium text-red-600">{error}</p>}

      {example && lightboxOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={example.title}
          onClick={(e) => {
            if (e.target === e.currentTarget) setLightboxOpen(false);
          }}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4"
        >
          <div className="flex max-h-[90dvh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/15 bg-brand-obsidian text-white shadow-2xl">
            <div className="flex items-center justify-between gap-3 border-b border-white/10 px-4 py-3">
              <div className="min-w-0">
                <p className="truncate font-rebel text-sm font-extrabold uppercase tracking-wide text-white sm:text-base">
                  {example.title}
                </p>
                <p className="text-xs text-neutral-300">
                  {isRibbon
                    ? 'Geser ke samping untuk melihat keseluruhan panjang 90 × 2 cm'
                    : 'Contoh referensi file yang sesuai standar produksi'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setLightboxOpen(false)}
                aria-label="Tutup pratinjau contoh"
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-white/20 bg-white/10 text-white transition hover:bg-white/20 active:scale-95"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="flex-1 overflow-auto p-4">
              {isRibbon ? (
                <div className="w-full max-w-full overflow-x-auto rounded-xl border border-white/15 bg-white p-3">
                  <img
                    src={example.imageSrc}
                    alt={example.alt}
                    className="block h-20 w-auto max-w-none rounded sm:h-24"
                  />
                </div>
              ) : (
                <img
                  src={example.imageSrc}
                  alt={example.alt}
                  className="mx-auto max-h-[70dvh] w-full rounded-xl object-contain"
                />
              )}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 bg-black/25 px-4 py-3">
              <p className="text-xs text-neutral-300">{example.caption}</p>
              <div className="flex shrink-0 items-center gap-2">
                {example.pdfHref && (
                  <a
                    href={example.pdfHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-brand-gold px-3.5 text-xs font-bold text-brand-obsidian transition hover:bg-brand-goldDark"
                  >
                    <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>Buka / Unduh PDF Asli</span>
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setLightboxOpen(false)}
                  className="inline-flex min-h-[38px] items-center rounded-lg border border-white/20 bg-white/10 px-3.5 text-xs font-semibold text-white transition hover:bg-white/20"
                >
                  Tutup
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default memo(FileUploadCard);
