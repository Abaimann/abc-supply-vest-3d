import { NextRequest, NextResponse } from 'next/server';
import {
  extractFileExt,
  formatJakartaDateTime,
  generateInvoiceNumber,
  generateUniqueCode,
  getMenuLabel,
  isValidVestSize,
  sanitizeFolderName,
  VestMenuId,
  VestSize,
} from '@/lib/pricing';
import {
  buildLanyardSummaryText,
  createDriveFolder,
  getGoogleAccessToken,
  initiateResumableUpload,
  isGoogleOAuthConfigured,
  uploadBinaryFile,
  uploadSmallTextFile,
} from '@/lib/google';
import { buildVestMembersPdf } from '@/lib/vestPdf';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

type UploadSlotKey = 'mockup' | 'frontDesign' | 'backDesign' | 'lanyard' | 'idCard';

interface FileManifestItem {
  id: string;
  slot: UploadSlotKey;
  index?: number;
  totalInSlot?: number;
  originalName: string;
  mimeType: string;
  size: number;
}

interface InitOrderBody {
  customerName: string;
  customerWa: string;
  groupName: string;
  menuId: VestMenuId;
  colorPrimary: string;
  colorSecondary?: string;
  members: Array<{ nama: string; jabatan: string; ukuran: string }>;
  files: FileManifestItem[];
}

function buildTargetFileInfo(item: FileManifestItem): {
  vendor: 'vest' | 'lanyard';
  fileName: string;
} {
  const ext = extractFileExt(item.originalName, 'bin');
  switch (item.slot) {
    case 'mockup':
      return { vendor: 'vest', fileName: `01_Mockup_Vest.${ext}` };
    case 'frontDesign':
      return { vendor: 'vest', fileName: `02_Bordir_Depan.${ext}` };
    case 'backDesign':
      return { vendor: 'vest', fileName: `03_Bordir_Belakang.${ext}` };
    case 'lanyard':
      return { vendor: 'lanyard', fileName: `01_Design_Lanyard.${ext}` };
    case 'idCard': {
      const total = item.totalInSlot ?? 1;
      const idx = (item.index ?? 0) + 1;
      const suffix = total > 1 ? `_${String(idx).padStart(2, '0')}` : '';
      return { vendor: 'lanyard', fileName: `02_Design_ID_Card${suffix}.${ext}` };
    }
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as InitOrderBody;
    const invoiceNo = generateInvoiceNumber();
    const uniqueCode = generateUniqueCode();
    const createdAtLabel = formatJakartaDateTime();

    const groupName = sanitizeFolderName(body.groupName || 'Kelompok KKN');
    const folderTitle = `${groupName} - ${invoiceNo}`;

    const vestRootId = process.env.DRIVE_FOLDER_VEST_ID?.trim();
    const lanyardRootId = process.env.DRIVE_FOLDER_LANYARD_ID?.trim();

    if (!isGoogleOAuthConfigured() || !vestRootId || !lanyardRootId) {
      return NextResponse.json({
        invoiceNo,
        uniqueCode,
        driveConfigured: false,
        vestFolderUrl: null,
        lanyardFolderUrl: null,
        uploadSessions: [],
        warning:
          'Google OAuth 2.0 belum diaktifkan di .env.local. Upload file ke Google Drive dilewati sementara, namun invoice & QRIS Dinamis tetap dibuat.',
      });
    }

    const origin =
      req.headers.get('origin') ||
      process.env.NEXT_PUBLIC_SITE_URL?.trim() ||
      'http://localhost:3000';

    const accessToken = await getGoogleAccessToken();

    // Create isolated vendor subfolders in parallel
    const [vestFolder, lanyardFolder] = await Promise.all([
      createDriveFolder(accessToken, folderTitle, vestRootId),
      createDriveFolder(accessToken, folderTitle, lanyardRootId),
    ]);

    const normalizedMembers = (Array.isArray(body.members) ? body.members : [])
      .filter((m) => m && isValidVestSize(String(m.ukuran || '')))
      .map((m) => ({
        nama: String(m.nama || '').trim(),
        jabatan: String(m.jabatan || '').trim(),
        ukuran: m.ukuran as VestSize,
      }));

    const menuId: VestMenuId = body.menuId === '2_warna' ? '2_warna' : '1_warna';
    const colorDisplay =
      menuId === '2_warna' && body.colorSecondary
        ? `Utama: ${body.colorPrimary || '-'} | Kombinasi: ${body.colorSecondary}`
        : body.colorPrimary || '-';

    // Generate Maroon-header member list PDF with per-size recap & total count
    const vestPdfBytes = await buildVestMembersPdf({
      invoiceNo,
      groupName: body.groupName || '-',
      menuLabel: getMenuLabel(menuId),
      colorDisplay,
      members: normalizedMembers,
    });

    const lanyardTxtContent = buildLanyardSummaryText({
      invoiceNo,
      groupName: body.groupName,
      totalPcs: normalizedMembers.length,
      customerName: body.customerName || '-',
      customerWa: body.customerWa || '-',
      createdAtLabel,
    });

    const [membersPdfFile] = await Promise.all([
      uploadBinaryFile(accessToken, {
        name: '04_Daftar_Anggota_Produksi.pdf',
        parentId: vestFolder.id,
        mimeType: 'application/pdf',
        buffer: vestPdfBytes,
      }),
      uploadSmallTextFile(accessToken, {
        name: '03_Ringkasan_Produksi_Lanyard.txt',
        parentId: lanyardFolder.id,
        mimeType: 'text/plain',
        content: lanyardTxtContent,
      }),
    ]);

    // Create direct browser-to-Google-Drive Resumable Upload sessions
    const manifest = Array.isArray(body.files) ? body.files : [];
    const uploadSessions = await Promise.all(
      manifest.map(async (item) => {
        const target = buildTargetFileInfo(item);
        const parentId = target.vendor === 'vest' ? vestFolder.id : lanyardFolder.id;
        const uploadUrl = await initiateResumableUpload(accessToken, {
          name: target.fileName,
          parentId,
          mimeType: item.mimeType || 'application/octet-stream',
          size: item.size || 0,
          origin,
        });
        return {
          id: item.id,
          slot: item.slot,
          fileName: target.fileName,
          vendor: target.vendor,
          uploadUrl,
        };
      })
    );

    return NextResponse.json({
      invoiceNo,
      uniqueCode,
      driveConfigured: true,
      vestFolderUrl: vestFolder.url,
      lanyardFolderUrl: lanyardFolder.url,
      membersPdfUrl: membersPdfFile.url,
      uploadSessions,
    });
  } catch (err) {
    console.error('Error in /api/orders/init:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal menyiapkan sesi pemesanan & Google Drive.',
      },
      { status: 500 }
    );
  }
}
