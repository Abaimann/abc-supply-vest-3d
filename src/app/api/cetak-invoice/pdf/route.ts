import { NextResponse } from 'next/server';
import type { OrderInvoiceRecord } from '@/lib/google';
import {
  buildInvoicePdf,
  InvoicePdfStage,
  InvoicePdfStatus,
} from '@/lib/invoicePdf';
import { DEFAULT_PRICING_CONFIG, PricingConfig } from '@/lib/pricing';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

interface InvoicePdfRequestBody {
  order?: Partial<OrderInvoiceRecord>;
  pricing?: Partial<PricingConfig>;
  status?: string;
  paymentStage?: number;
}

function safeAsciiFilename(raw: string): string {
  return (
    String(raw || 'INVOICE')
      .replace(/[^A-Za-z0-9._-]+/g, '-')
      .replace(/-+/g, '-')
      .replace(/^-|-$/g, '') || 'INVOICE'
  );
}

export async function POST(req: Request) {
  let body: InvoicePdfRequestBody;
  try {
    body = (await req.json()) as InvoicePdfRequestBody;
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan PDF tidak valid.' },
      { status: 400 }
    );
  }

  if (!body?.order || typeof body.order !== 'object') {
    return NextResponse.json(
      { error: 'Data pesanan wajib disertakan untuk membuat PDF.' },
      { status: 400 }
    );
  }

  const raw = body.order;
  const order: OrderInvoiceRecord = {
    rowNumber: Number(raw.rowNumber) || 2,
    timestamp: String(raw.timestamp ?? '').trim(),
    invoiceNo: String(raw.invoiceNo ?? '').trim() || '-',
    customerEmail: String(raw.customerEmail ?? '').trim(),
    customerName: String(raw.customerName ?? '').trim(),
    customerWa: String(raw.customerWa ?? '').trim(),
    groupName: String(raw.groupName ?? '').trim(),
    menuLabel: String(raw.menuLabel ?? '').trim(),
    colorDisplay: String(raw.colorDisplay ?? '').trim(),
    totalPcs: Number(raw.totalPcs) || 0,
    sizeSummary: String(raw.sizeSummary ?? '-').trim(),
    jumboSummary: String(raw.jumboSummary ?? '').trim(),
    grandTotal: Number(raw.grandTotal) || 0,
    payableWithUniqueCode: Number(raw.payableWithUniqueCode) || 0,
    remainingBalance: Number(raw.remainingBalance) || 0,
    paymentStatus: String(raw.paymentStatus ?? '').trim(),
  };

  const pricing: PricingConfig = {
    price1Warna:
      Number(body.pricing?.price1Warna) > 0
        ? Number(body.pricing?.price1Warna)
        : DEFAULT_PRICING_CONFIG.price1Warna,
    price2Warna:
      Number(body.pricing?.price2Warna) > 0
        ? Number(body.pricing?.price2Warna)
        : DEFAULT_PRICING_CONFIG.price2Warna,
    jumboStepFee:
      Number(body.pricing?.jumboStepFee) > 0
        ? Number(body.pricing?.jumboStepFee)
        : DEFAULT_PRICING_CONFIG.jumboStepFee,
    dpPercent:
      Number(body.pricing?.dpPercent) > 0 && Number(body.pricing?.dpPercent) < 100
        ? Number(body.pricing?.dpPercent)
        : DEFAULT_PRICING_CONFIG.dpPercent,
  };

  const status: InvoicePdfStatus = body.status === 'LUNAS' ? 'LUNAS' : 'DP';
  const paymentStage: InvoicePdfStage = body.paymentStage === 2 ? 2 : 1;

  try {
    const pdfBytes = await buildInvoicePdf({
      order,
      pricing,
      status,
      paymentStage,
    });

    const filename = `Invoice-${safeAsciiFilename(order.invoiceNo)}-${status}-ke${paymentStage}.pdf`;

    return new NextResponse(Buffer.from(pdfBytes), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${filename}"`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    console.error('Error in POST /api/cetak-invoice/pdf:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal membuat file PDF invoice.',
      },
      { status: 500 }
    );
  }
}
