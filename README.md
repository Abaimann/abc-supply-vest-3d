# ABC Supply — Studio Mockup 3D & Sistem Pemesanan Vest KKN

**Platform web terpadu ABC Supply** berbasis **Next.js 15 (App Router)**, **React 19**, **TypeScript**, **Tailwind CSS**, dan **Three.js (WebGL PBR + Draco)** — menggabungkan portal layanan, konfigurator mockup vest 3D *real-time*, dan sistem pemesanan otomatis dengan **QRIS Dinamis**.

![Next.js](https://img.shields.io/badge/Next.js-15-000000?logo=nextdotjs&logoColor=white)
![React](https://img.shields.io/badge/React-19-149ECA?logo=react&logoColor=white)
![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-3.4-06B6D4?logo=tailwindcss&logoColor=white)
![Three.js](https://img.shields.io/badge/Three.js-0.170-000000?logo=threedotjs&logoColor=white)
![License](https://img.shields.io/badge/License-MIT-green)

---

## Halaman & Fitur Utama

### 1. Portal Layanan (`/`)
- Gerbang masuk dua pilihan bersih (**Desain Mock Up 3D** dan **Pembayaran**) bertema *dark-obsidian*.
- Tautan langsung ke akun media sosial **Instagram** dan **TikTok** ABC Supply di bawah kartu layanan.

### 2. Konfigurator Mockup 3D (`/mockup`)
- **Pratinjau 3D Interaktif (PBR + Draco Studio Rig)**: Putar 360°, *zoom* detail, mode putar otomatis, 4 *preset* sudut kamera (**Depan**, **3/4**, **Belakang**, **Dada**), tombol reset kamera, serta pencahayaan studio 4-lampu dengan *PMREM* 4-*softbox*.
- **Mode 1 Warna & 2 Warna (Horizontal Yoke Split)**: Palet 8 warna kain Ripstop (*Khaki*, *Navy Blue*, *Merah Cabe*, *Biru Benhur*, *Merah Maroon*, *Abu Tua*, *Hijau Army Tua*, dan *Coklat Mahogany*) dengan potongan yoke horizontal. Pada mode **2 Warna**, warna **Kantong** dan **Tali Ring** dapat diatur mengikuti warna *Atas* atau *Bawah*.
- **Bordir Nama & Jabatan Live (`Patch hitam` / `Bordir langsung`)**: Pembaruan *real-time* melalui *canvas texture* (`1024×376 px`) dengan opsi **Patch hitam** berbingkai atau **Bordir langsung** transparan langsung di atas kain Ripstop (jabatan bersifat opsional).
- **Unggah Logo Depan & Desain Belakang + Hapus Latar Otomatis**: Mendukung `PNG`, `JPG`, `WEBP`, dan `SVG` dengan hapus background otomatis, slider sensitivitas latar (`10–80`), pengatur posisi X/Y & skala (`40%–150%`), serta mode **Geser di model 3D** berbasis *raycasting* UV.
- **6 Pilihan Gantungan Kunci (Ganci) 3D pada 4 D-Ring** *(simulasi tampilan)*: Model 3D prosedural (*Strap*, *Paracord*, *Kompas*, *Peluit*, *Akrilik*, dan *Kulit*) dengan *raycast clearance* anti-*clipping* dan ayunan gravitasi halus.
- **Unduh Mockup Resolusi Tinggi (PNG)**: Pratinjau langsung untuk **Depan & belakang** (lembar spesifikasi studio `2400×1500 px`), **Sudut saat ini** (`1920×1440 px`), serta opsi **Latar transparan**.

### 3. Pemesanan & Pembayaran Otomatis (`/pembayaran`)
- **Form Pemesanan Paket KKN Mobile-First**: Tipografi *Syne* + *Space Grotesk*, kalkulasi harga otomatis untuk paket 1 warna & 2 warna, daftar anggota vertikal dengan biaya tambahan ukuran jumbo (`XXXL`+), dan *sticky summary bar*.
- **Contoh Referensi File & Upload Besar**: Dilengkapi contoh visual *tap-to-zoom* untuk **Mockup Vest** dan **Design Lanyard (90 × 2 cm)** serta unggahan langsung ke Google Drive (*Resumable Upload*) terpisah untuk vendor **Vest** dan **Lanyard**.
- **QRIS Dinamis, Google Sheets & Invoice Email**: Konversi QRIS statis menjadi QRIS dinamis (`CRC16-CCITT`) lengkap dengan 3 digit kode unik, sinkronisasi otomatis ke Master Google Sheets, pengiriman invoice HTML via Gmail SMTP, serta tombol konfirmasi WhatsApp Admin.

---

## Perintah Cepat

| Perintah | Fungsi |
| :--- | :--- |
| `npm install` | Memasang seluruh dependensi proyek |
| `npm run dev` | Menjalankan server pengembangan Next.js secara lokal |
| `npx next dev --hostname 0.0.0.0 --port 3000` | Menjalankan server dev agar dapat diakses dari HP/jaringan LAN |
| `npx tsc --noEmit` | Pemeriksaan tipe TypeScript tanpa menghasilkan file build |
| `npm run build` | Mengompilasi aplikasi produksi Next.js |
| `npm run start` | Menjalankan server produksi hasil `npm run build` |

---

## Struktur Berkas

```text
abc-supply-web/
├── .env.example                      # Template variabel lingkungan (tanpa rahasia)
├── .gitignore
├── LICENSE
├── README.md
├── SETUP_GOOGLE.md                   # Panduan setup Google Drive OAuth, Sheets & Gmail SMTP
├── next.config.mjs
├── package.json
├── package-lock.json
├── postcss.config.mjs
├── tailwind.config.ts
├── tsconfig.json
├── scripts/
│   └── get-google-token.mjs          # Helper generator Google OAuth Refresh Token
├── public/
│   ├── draco/                        # Decoder & wrapper Draco WebAssembly untuk GLB
│   ├── examples/                     # Contoh visual mockup vest & desain lanyard
│   ├── models/
│   │   └── vest_kkn_web.glb          # Model 3D rompi utilitas terkompresi Draco
│   └── thumbs/                       # Thumbnail 4 preset sudut kamera
└── src/
    ├── app/
    │   ├── layout.tsx                # Root layout & Google Fonts (Hanken, League Spartan, Michroma, Syne, Space Grotesk)
    │   ├── globals.css               # Base Tailwind CSS & mobile input rules
    │   ├── page.tsx                  # Portal pilihan layanan & link media sosial
    │   ├── mockup/page.tsx           # Halaman konfigurator 3D
    │   ├── pembayaran/page.tsx       # Halaman pemesanan & pembayaran QRIS Dinamis
    │   └── api/
    │       ├── pricing/route.ts      # Endpoint tarif dari Google Sheets / default
    │       └── orders/
    │           ├── init/route.ts     # Pembuatan folder 2 vendor & sesi resumable upload Drive
    │           └── finalize/route.ts # Finalisasi harga, QRIS Dinamis, Sheets & Gmail invoice
    ├── components/
    │   ├── VestConfigurator.tsx      # UI interaktif konfigurator 3D & dialog ekspor PNG
    │   └── pembayaran/
    │       ├── OrderForm.tsx         # Form 13 field, kartu anggota, kalkulasi & submit
    │       ├── FileUploadCard.tsx    # Upload card + pratinjau contoh & lightbox
    │       └── InvoiceSuccessView.tsx# Halaman invoice, QRIS Dinamis & tombol WhatsApp Admin
    ├── lib/
    │   ├── pricing.ts                # Logika tarif, ukuran jumbo & formatter Rupiah
    │   ├── qris.ts                   # Generator QRIS Dinamis (CRC16-CCITT)
    │   ├── google.ts                 # Integrasi OAuth 2.0 Google Drive & Sheets
    │   └── email.ts                  # Template & pengirim invoice HTML via Gmail SMTP
    ├── scene/
    │   ├── vestViewer.js             # Engine Three.js, yoke-split shader, D-ring & snapshot offscreen
    │   ├── keychains.js              # 6 model 3D prosedural gantungan kunci (ganci)
    │   ├── mockupExporter.js         # Kompositor lembar spesifikasi & pengunduh PNG
    │   ├── nameplateCanvas.js        # Generator tekstur bordir (patch hitam & bordir langsung)
    │   ├── artworkCanvas.js          # Mapper kanvas & transformasi logo depan / desain belakang
    │   └── removeBackground.js       # Algoritma hapus background otomatis
    └── styles/
        ├── tokens.css                # Token desain OKLCH, spasi, tipografi & warna kain
        ├── base.css                  # Reset CSS & prefers-reduced-motion
        ├── portal.css                # Styling halaman portal awal (`/`)
        └── app.css                   # Styling konfigurator 3D (`/mockup`)
```

---

## Prasyarat & Setup Lokal

- **Node.js** `>= 18` (disarankan `20+`) & **npm**
- Browser modern dengan dukungan **WebGL**

```bash
git clone https://github.com/Abaimann/abc-supply-web.git
cd abc-supply-web
npm install
cp .env.example .env.local
# Isi kredensial di .env.local (lihat SETUP_GOOGLE.md)
npm run dev
```

---

## Deploy ke Vercel

1. Import repository `Abaimann/abc-supply-web` di [Vercel](https://vercel.com/) — framework otomatis terdeteksi sebagai **Next.js**.
2. Salin seluruh variabel dari [`.env.example`](.env.example) ke **Settings → Environment Variables** (jangan pernah commit `.env.local`).
3. Ikuti panduan [SETUP_GOOGLE.md](SETUP_GOOGLE.md) untuk mengaktifkan upload Google Drive, Google Sheets, dan invoice email otomatis.
4. Klik **Deploy**.

---

## Lisensi

Hak Cipta © 2026 **Abaimann**. Dirilis di bawah lisensi [MIT](LICENSE).
