import { NextRequest, NextResponse } from 'next/server';
import {
  buildWhatsAppUrl,
  calculateOrderPricing,
  formatIDR,
  formatJakartaDateTime,
  generateInvoiceNumber,
  generateUniqueCode,
  getMenuLabel,
  isValidEmail,
  isValidIndoPhone,
  isValidVestSize,
  normalizeIndoPhone,
  PaymentSchemeId,
  VestMenuId,
  VestSize,
} from '@/lib/pricing';
import {
  convertStaticToDynamicQris,
  extractMerchantInfo,
  generateQrisQrAssets,
} from '@/lib/qris';
import {
  appendOrderRowToSheets,
  fetchPricingFromSheets,
  isGoogleOAuthConfigured,
} from '@/lib/google';
import { isEmailConfigured, sendOrderInvoiceEmail } from '@/lib/email';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface FinalizeOrderBody {
  invoiceNo?: string;
  uniqueCode?: number;
  customerName: string;
  customerWa: string;
  customerEmail: string;
  groupName: string;
  menuId: VestMenuId;
  colorPrimary: string;
  colorSecondary?: string;
  paymentScheme: PaymentSchemeId;
  members: Array<{ nama: string; jabatan: string; ukuran: string }>;
  vestFolderUrl?: string | null;
  lanyardFolderUrl?: string | null;
  driveUploaded?: boolean;
  fileSummary?: {
    mockup?: string;
    frontDesign?: string;
    backDesign?: string;
    lanyard?: string;
    idCards?: string[];
  };
}

export async function POST(req: NextRequest) {
  try {
    const body = (await req.json()) as FinalizeOrderBody;

    const customerName = String(body.customerName || '').trim();
    const customerWaRaw = String(body.customerWa || '').trim();
    const customerEmail = String(body.customerEmail || '').trim();
    const groupName = String(body.groupName || '').trim();
    const menuId: VestMenuId = body.menuId === '2_warna' ? '2_warna' : '1_warna';
    const colorPrimary = String(body.colorPrimary || '').trim();
    const colorSecondary =
      menuId === '2_warna' ? String(body.colorSecondary || '').trim() : '';
    const paymentScheme: PaymentSchemeId =
      body.paymentScheme === 'lunas' ? 'lunas' : 'dp50';

    // Strict server-side validation
    if (!customerName) {
      return NextResponse.json({ error: 'Nama lengkap pemesan wajib diisi.' }, { status: 400 });
    }
    if (!isValidIndoPhone(customerWaRaw)) {
      return NextResponse.json(
        { error: 'Nomor WhatsApp harus format Indonesia yang valid (contoh: 0812xxxxxxxx).' },
        { status: 400 }
      );
    }
    if (!isValidEmail(customerEmail)) {
      return NextResponse.json(
        { error: 'Alamat Gmail pemesan tidak valid.' },
        { status: 400 }
      );
    }
    if (!groupName) {
      return NextResponse.json({ error: 'Nama kelompok wajib diisi.' }, { status: 400 });
    }
    if (!colorPrimary) {
      return NextResponse.json({ error: 'Warna utama vest wajib dipilih.' }, { status: 400 });
    }
    if (menuId === '2_warna' && !colorSecondary) {
      return NextResponse.json({ error: 'Warna kombinasi vest wajib dipilih.' }, { status: 400 });
    }

    const rawMembers = Array.isArray(body.members) ? body.members : [];
    const members: Array<{ nama: string; jabatan: string; ukuran: VestSize }> = [];
    for (let i = 0; i < rawMembers.length; i += 1) {
      const m = rawMembers[i];
      const nama = String(m?.nama || '').trim();
      const jabatan = String(m?.jabatan || '').trim();
      const ukuran = String(m?.ukuran || '').trim();
      if (!nama || !jabatan || !isValidVestSize(ukuran)) {
        return NextResponse.json(
          { error: `Data anggota ke-${i + 1} belum lengkap atau ukuran tidak valid.` },
          { status: 400 }
        );
      }
      members.push({ nama, jabatan, ukuran });
    }
    if (members.length === 0) {
      return NextResponse.json({ error: 'Minimal 1 data anggota wajib diisi.' }, { status: 400 });
    }

    const invoiceNo =
      body.invoiceNo && /^ABC-\d{8}-[A-Z0-9]{4}$/.test(body.invoiceNo)
        ? body.invoiceNo
        : generateInvoiceNumber();

    const uniqueCode =
      typeof body.uniqueCode === 'number' &&
      Number.isInteger(body.uniqueCode) &&
      body.uniqueCode >= 100 &&
      body.uniqueCode <= 999
        ? body.uniqueCode
        : generateUniqueCode();

    const createdAtLabel = formatJakartaDateTime();
    const menuLabel = getMenuLabel(menuId);
    const colorDisplay =
      menuId === '2_warna'
        ? `Utama: ${colorPrimary} | Kombinasi: ${colorSecondary}`
        : colorPrimary;

    // Fetch authoritative live pricing from Master Google Sheets (with fallback)
    const { config: pricingConfig, source: pricingSource } = await fetchPricingFromSheets();
    const pricing = calculateOrderPricing({
      menuId,
      members,
      paymentScheme,
      pricingConfig,
      uniqueCode,
    });

    // Generate EMVCo Dynamic QRIS from shop's Static QRIS
    const staticQris = process.env.STATIC_QRIS_STRING?.trim() || '';
    const dynamicQris = convertStaticToDynamicQris(staticQris, pricing.payableWithUniqueCode);
    const { merchantName, merchantCity } = extractMerchantInfo(staticQris);
    const { pngBuffer, dataUrl: qrisDataUrl } = await generateQrisQrAssets(dynamicQris);

    // Build prefilled WhatsApp Admin confirmation URL
    const adminWa = process.env.ADMIN_WA_NUMBER?.trim() || '+6281958369057';
    const schemeLabel =
      paymentScheme === 'dp50'
        ? `DP ${pricing.dpPercentApplied}%`
        : 'Bayar Lunas 100%';

    const waMessageLines = [
      'Halo Admin ABC Supply, saya sudah melakukan pembayaran pesanan paket KKN.',
      '',
      `Nama Kelompok : ${groupName}`,
      `No. Invoice   : ${invoiceNo}`,
      `Skema         : ${schemeLabel}`,
      `Nominal Bayar : ${formatIDR(pricing.payableWithUniqueCode)}`,
      pricing.remainingBalance > 0
        ? `Sisa Pelunasan: ${formatIDR(pricing.remainingBalance)}`
        : null,
      '',
      'Berikut saya lampirkan bukti pembayarannya. Terima kasih!',
    ].filter((line): line is string => line !== null);

    const whatsappUrl = buildWhatsAppUrl(adminWa, waMessageLines.join('\n'));
    const normalizedWa = `+${normalizeIndoPhone(customerWaRaw)}`;

    // 1. Append to Master Google Sheets (`Orders`)
    let sheetsSaved = false;
    let sheetsWarning: string | undefined;
    if (isGoogleOAuthConfigured() && process.env.SPREADSHEET_ID?.trim()) {
      try {
        await appendOrderRowToSheets([
          createdAtLabel,
          invoiceNo,
          customerName,
          normalizedWa,
          customerEmail,
          groupName,
          menuLabel,
          colorDisplay,
          pricing.totalPcs,
          pricing.jumboSummaryText,
          pricing.grandTotal,
          schemeLabel,
          pricing.payableWithUniqueCode,
          pricing.remainingBalance,
          'Menunggu Konfirmasi Admin',
          body.vestFolderUrl || '-',
          body.lanyardFolderUrl || '-',
        ]);
        sheetsSaved = true;
      } catch (err) {
        console.error('Gagal menyimpan pesanan ke Google Sheets:', err);
        sheetsWarning =
          err instanceof Error ? err.message : 'Gagal mencatat ke Google Sheets.';
      }
    } else {
      sheetsWarning = 'Google OAuth belum dikonfigurasi (belum dicatat ke Sheets).';
    }

    // 2. Send automated HTML Invoice + Dynamic QRIS to customer Gmail & CC Admin
    let emailSent = false;
    let emailWarning: string | undefined;
    if (isEmailConfigured()) {
      try {
        await sendOrderInvoiceEmail({
          invoiceNo,
          createdAtLabel,
          customerName,
          customerWa: normalizedWa,
          customerEmail,
          groupName,
          menuLabel,
          colorDisplay,
          paymentScheme,
          pricing,
          qrisPngBuffer: pngBuffer,
          whatsappUrl,
          merchantName,
          merchantCity,
        });
        emailSent = true;
      } catch (err) {
        console.error('Gagal mengirim email invoice Gmail:', err);
        emailWarning =
          'Email invoice otomatis belum terkirim (periksa App Password Gmail 16 karakter di .env.local).';
      }
    } else {
      emailWarning = 'SMTP Gmail belum dikonfigurasi.';
    }

    return NextResponse.json({
      invoiceNo,
      createdAtLabel,
      status: 'Menunggu Konfirmasi Admin',
      customerName,
      customerWa: normalizedWa,
      customerEmail,
      groupName,
      menuId,
      menuLabel,
      colorPrimary,
      colorSecondary: colorSecondary || null,
      colorDisplay,
      paymentScheme,
      schemeLabel,
      pricing,
      pricingSource,
      dynamicQris,
      qrisDataUrl,
      merchantName,
      merchantCity,
      whatsappUrl,
      integrations: {
        driveUploaded: Boolean(body.driveUploaded),
        vestFolderUrl: body.vestFolderUrl || null,
        lanyardFolderUrl: body.lanyardFolderUrl || null,
        sheetsSaved,
        sheetsWarning,
        emailSent,
        emailWarning,
      },
    });
  } catch (err) {
    console.error('Error in /api/orders/finalize:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memfinalisasi pesanan dan membuat QRIS Dinamis.',
      },
      { status: 500 }
    );
  }
}
