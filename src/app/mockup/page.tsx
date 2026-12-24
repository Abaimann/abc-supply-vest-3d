import type { Metadata } from 'next';
import '@/styles/app.css';
import VestConfigurator from '@/components/VestConfigurator';

export const metadata: Metadata = {
  title: 'ABC Supply: Konfigurator 3D Rompi Utilitas',
  description:
    'Konfigurator 3D interaktif rompi utilitas ABC Supply kain Ripstop dengan furing jaring, 8 pilihan warna, bordir nama, 6 ganci 3D, hapus background otomatis, dan unduh mockup PNG.',
};

export default function MockupPage() {
  return <VestConfigurator />;
}
