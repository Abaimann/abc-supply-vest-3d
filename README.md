# ABC Supply — Konfigurator 3D Rompi Utilitas

Aplikasi web interaktif untuk melakukan kustomisasi mockup 3D rompi utilitas **ABC Supply** secara langsung di browser menggunakan **Three.js** dan **Vite**.

## Halaman Utama

- **Konfigurator 3D (`index.html`)** — Pratinjau rompi Ripstop 3D interaktif yang dapat diputar 360° dan di-zoom langsung saat web dibuka.

## Fitur Utama

- **8 Pilihan Warna Kain Ripstop** — Khaki, Navy Blue, Merah Cabe, Biru Benhur, Merah Maroon, Abu Tua, Hijau Army Tua, dan Coklat Mahogany.
- **Bordir Nama & Jabatan Live** — Perbarui teks papan nama bordir di dada kanan secara real-time.
- **Unggah Logo Depan & Desain Belakang** — Dilengkapi fitur hapus background otomatis, pengaturan sensitivitas latar, slider skala/posisi, dan mode geser logo langsung di model 3D.
- **6 Pilihan Gantungan Kunci (Ganci) 3D** — Pasang *Strap Woven ABC*, *Carabiner Paracord*, *Kompas Mini Ekspedisi*, *Peluit Survival Metal*, *Ganci Akrilik Emblem*, atau *Ganci Kulit & Kunci* ke salah satu atau beberapa dari 4 D-ring rompi dengan fitur **Lihat ring** dan **Lepas**.

## Menjalankan Secara Lokal

```bash
npm install
npm run dev
```

Perintah lainnya:

```bash
npm run build     # Build produksi ke folder dist/
npm run preview   # Pratinjau hasil build produksi
```

## Konfigurasi Deploy (Vercel / Netlify / Cloudflare Pages)

- **Build command:** `npm run build`
- **Output / Publish directory:** `dist`
