import type { Metadata, Viewport } from 'next';
import { Bricolage_Grotesque, Hanken_Grotesk, League_Spartan, Michroma, Space_Grotesk } from 'next/font/google';
import './globals.css';

const hankenGrotesk = Hanken_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-next-body',
  display: 'swap',
});

const leagueSpartan = League_Spartan({
  subsets: ['latin'],
  weight: ['600', '700'],
  variable: '--font-next-display',
  display: 'swap',
  preload: false,
});

const michroma = Michroma({
  subsets: ['latin'],
  weight: ['400'],
  variable: '--font-next-outlier',
  display: 'swap',
  preload: false,
});

const bricolageGrotesque = Bricolage_Grotesque({
  subsets: ['latin'],
  weight: ['700', '800'],
  variable: '--font-next-rebel',
  display: 'swap',
  preload: false,
});

const spaceGrotesk = Space_Grotesk({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-next-edgy',
  display: 'swap',
});

export const metadata: Metadata = {
  title: 'ABC Supply — Mockup 3D & Pemesanan Vest KKN',
  description:
    'Platform pemesanan otomatis ABC Supply: desain mockup 3D rompi utilitas Ripstop dan sistem pembayaran QRIS dinamis.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#151417',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html
      lang="id"
      className={`${hankenGrotesk.variable} ${leagueSpartan.variable} ${michroma.variable} ${bricolageGrotesque.variable} ${spaceGrotesk.variable}`}
    >
      <body>{children}</body>
    </html>
  );
}
