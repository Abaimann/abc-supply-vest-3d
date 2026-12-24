import type { Metadata } from 'next';
import OrderForm from '@/components/pembayaran/OrderForm';

export const metadata: Metadata = {
  title: 'ABC Supply — Pemesanan & Pembayaran Paket KKN',
  description:
    'Sistem pemesanan otomatis ABC Supply untuk Vest, Lanyard, dan ID Card dengan kalkulasi harga real-time dan pembayaran QRIS Dinamis.',
};

export default function PembayaranPage() {
  return <OrderForm />;
}
