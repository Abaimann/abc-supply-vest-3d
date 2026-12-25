import { NextResponse } from 'next/server';
import {
  deleteOrderRowFromSheets,
  fetchOrdersFromSheets,
  fetchPricingFromSheets,
} from '@/lib/google';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [orders, pricingResult] = await Promise.all([
      fetchOrdersFromSheets(),
      fetchPricingFromSheets(),
    ]);

    return NextResponse.json({
      orders,
      pricing: pricingResult.config,
    });
  } catch (err) {
    console.error('Error in GET /api/cetak-invoice:', err);
    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Gagal memuat data pesanan dari Google Sheets.',
      },
      { status: 500 }
    );
  }
}

export async function DELETE(req: Request) {
  let body: { rowNumber?: unknown; invoiceNo?: unknown };
  try {
    body = (await req.json()) as { rowNumber?: unknown; invoiceNo?: unknown };
  } catch {
    return NextResponse.json(
      { error: 'Format permintaan tidak valid.' },
      { status: 400 }
    );
  }

  const rowNumber = Number(body?.rowNumber);
  const invoiceNo =
    typeof body?.invoiceNo === 'string' ? body.invoiceNo.trim() : '';

  if (!Number.isInteger(rowNumber) || rowNumber < 2) {
    return NextResponse.json(
      { error: 'Parameter baris pesanan tidak valid.' },
      { status: 400 }
    );
  }

  try {
    const result = await deleteOrderRowFromSheets({ rowNumber, invoiceNo });
    return NextResponse.json({
      ok: true,
      deletedRowNumber: result.deletedRowNumber,
      invoiceNo: result.invoiceNo,
    });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Gagal menghapus pesanan.';
    if (msg.startsWith('ORDER_NOT_FOUND:')) {
      return NextResponse.json(
        { error: msg.replace(/^ORDER_NOT_FOUND:\s*/, '') },
        { status: 404 }
      );
    }
    console.error('Error in DELETE /api/cetak-invoice:', err);
    return NextResponse.json({ error: msg }, { status: 500 });
  }
}
