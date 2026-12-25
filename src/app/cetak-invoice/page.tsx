import type { Metadata } from 'next';
import CetakInvoiceClient from '@/components/cetak/CetakInvoiceClient';

export const metadata: Metadata = {
  title: 'ABC Supply — Cetak Invoice',
  description: 'Cetak invoice pembayaran berdasarkan kelompok pesanan.',
  robots: { index: false, follow: false },
};

export default function CetakInvoicePage() {
  return <CetakInvoiceClient />;
}
