import Link from 'next/link';
import '@/styles/portal.css';

// Ganti handle di sini bila nama akun berubah
const SOCIALS = {
  instagram: { handle: 'abcsupply.7', url: 'https://www.instagram.com/abcsupply.7/' },
  tiktok: { handle: 'abc.supply', url: 'https://www.tiktok.com/@abc.supply' },
};

export default function HomePage() {
  return (
    <div className="portal-shell">
      <div className="portal-backdrop" aria-hidden="true" />

      <header className="portal-header">
        <div className="container portal-header__inner">
          <Link className="portal-wordmark" href="/">
            ABC SUPPLY
          </Link>
        </div>
      </header>

      <main className="container portal-main">
        <section className="portal-content" aria-labelledby="portal-title">
          <div className="portal-hero">
            <h1 id="portal-title" className="portal-title">
              Pilih layanan vest
            </h1>
            <p className="portal-sub">
              Masuk ke konfigurator desain mockup 3D atau lanjutkan ke halaman pemesanan dan pembayaran.
            </p>
          </div>

          <div className="choice-grid">
            <Link className="choice-card choice-card--primary" href="/mockup">
              <div className="choice-icon" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <path d="M12 2L4 6.5v11L12 22l8-4.5v-11L12 2z" />
                  <path d="M12 12l8-4.5M12 12L4 7.5M12 12v10" />
                </svg>
              </div>
              <h2 className="choice-title">Desain Mock Up 3D</h2>
              <p className="choice-desc">
                Atur warna kain Ripstop, bordir nama, logo depan &amp; belakang, ganci 3D, lalu unduh mockup PNG.
              </p>
              <span className="choice-cta choice-cta--primary">Buka desain 3D</span>
            </Link>

            <Link className="choice-card choice-card--secondary" href="/pembayaran">
              <div className="choice-icon" aria-hidden="true">
                <svg
                  width="22"
                  height="22"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.7"
                >
                  <rect x="2.5" y="5.5" width="19" height="13" rx="2" />
                  <path d="M2.5 10h19" />
                  <path d="M6.5 14.5h5" />
                </svg>
              </div>
              <h2 className="choice-title">Pembayaran</h2>
              <p className="choice-desc">
                Isi form pemesanan paket KKN, upload desain, hitung harga otomatis, dan bayar via QRIS Dinamis.
              </p>
              <span className="choice-cta choice-cta--secondary">Masuk pembayaran</span>
            </Link>
          </div>

          <nav className="portal-socials" aria-label="Media sosial ABC Supply">
            <a
              className="social-link"
              href={SOCIALS.instagram.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
                <rect x="3" y="3" width="18" height="18" rx="5" />
                <circle cx="12" cy="12" r="4.2" />
                <circle cx="17.4" cy="6.6" r="1.1" fill="currentColor" stroke="none" />
              </svg>
              <span>@{SOCIALS.instagram.handle}</span>
            </a>
            <a
              className="social-link"
              href={SOCIALS.tiktok.url}
              target="_blank"
              rel="noopener noreferrer"
            >
              <svg width="18" height="18" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
                <path d="M16.6 3c.3 2.2 1.6 3.7 3.9 3.9v3.1c-1.4.1-2.7-.3-3.9-1.1v6.2c0 3.5-2.6 5.9-5.9 5.9S4.8 18.6 4.8 15.3c0-3.4 2.8-5.9 6.4-5.6v3.2c-1.6-.3-3.1.7-3.1 2.4 0 1.5 1.1 2.6 2.6 2.6 1.6 0 2.7-1 2.7-3V3h3.2z" />
              </svg>
              <span>@{SOCIALS.tiktok.handle}</span>
            </a>
          </nav>
        </section>
      </main>
    </div>
  );
}
