# ABC Supply — Konfigurator Mockup 3D Rompi Utilitas

**Kustomisasi rompi utilitas Ripstop secara interaktif langsung di browser.**  
Aplikasi web konfigurator 3D *real-time* untuk rompi utilitas **ABC Supply** berbasis **Three.js**, **WebGL (PBR + Draco)**, **Vite 6**, **HTML5**, **CSS3 (OKLCH Design Tokens)**, dan **Vanilla JavaScript (ES6+)**.

![Three.js](https://img.shields.io/badge/Three.js-0.170-000000?logo=threedotjs&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-6-646CFF?logo=vite&logoColor=white)
![JavaScript](https://img.shields.io/badge/JavaScript-ES6%2B-F7DF1E?logo=javascript&logoColor=black)
![WebGL](https://img.shields.io/badge/WebGL-PBR%20%2B%20Draco-990000)
![License](https://img.shields.io/badge/License-MIT-green)

---

## Fitur Utama

- **Pratinjau 3D Interaktif (PBR + Draco Studio Rig)**: Putar model 360°, *zoom* detail, mode putar otomatis, 4 *preset* sudut kamera (**Depan**, **3/4**, **Belakang**, **Dada**), tombol reset kamera, serta pencahayaan studio 4-lampu dengan *PMREM* 4-*softbox* untuk kilau realistis pada kawat D-ring dan resleting.
- **8 Pilihan Warna Kain Ripstop**: Transisi warna halus untuk *Khaki*, *Navy Blue*, *Merah Cabe*, *Biru Benhur*, *Merah Maroon*, *Abu Tua*, *Hijau Army Tua*, dan *Coklat Mahogany* yang tersinkron otomatis pada kain luar, *bias trim*, *webbing*, furing jaring dalam, dan jahitan *topstitch*.
- **Bordir Nama & Jabatan Live**: Pembaruan papan nama bordir di dada kanan secara *real-time* melalui *canvas texture* (`1024×376 px`) lengkap dengan tekstur *twill*, garis pembatas satin, dan jahitan tepi *overlock*.
- **Unggah Logo Depan & Desain Belakang + Hapus Latar Otomatis**: Mendukung format `PNG`, `JPG`, `WEBP`, dan `SVG` dengan hapus background otomatis, slider sensitivitas latar (`10–80`), pengatur posisi X/Y serta skala (`40%–150%`), tombol **Tengah** & **Reset**, dan mode **Geser di model 3D** berbasis *raycasting* UV.
- **6 Pilihan Gantungan Kunci (Ganci) 3D pada 4 D-Ring**: Model 3D prosedural (*Strap Woven ABC*, *Carabiner Paracord*, *Kompas Mini Ekspedisi*, *Peluit Survival Metal*, *Ganci Akrilik Emblem*, dan *Ganci Kulit & Kunci*) dengan dukungan pemasangan multi-ring (`Ring 1`–`Ring 4`), *anchoring* presisi pada kawat D-ring, *raycast clearance* anti-*clipping* tutup saku, ayunan gravitasi halus, serta tombol **Lihat ring**, **Lepas**, dan **Lepas semua**.
- **Unduh Mockup Resolusi Tinggi (PNG)**: Dialog pratinjau langsung dengan 2 format ekspor (**Depan & belakang** berupa lembar spesifikasi studio `2400×1500 px`, dan **Sudut saat ini** `1920×1440 px`) serta opsi **Latar transparan** (`PNG` *cut-out* tanpa latar & tanpa bayangan lantai).
- **Desain Token OKLCH & Responsif**: Tema gelap *dark-obsidian* terpusat di [`src/styles/tokens.css`](src/styles/tokens.css), tata letak adaptif untuk desktop maupun mobile, serta dukungan `prefers-reduced-motion`.

---

## Perintah Cepat

| Perintah | Fungsi |
| :--- | :--- |
| `npm install` | Memasang seluruh dependensi proyek (`three` & `vite`) |
| `npm run dev` | Menjalankan server pengembangan Vite secara lokal |
| `npx vite --host 0.0.0.0 --port 5173` | Menjalankan server dev agar bisa diakses dari HP/jaringan LAN |
| `npm run build` | Mengompilasi aset produksi ke folder `dist/` |
| `npm run preview` | Menjalankan pratinjau hasil build produksi di browser |

---

## Struktur Berkas

```text
abc-supply-vest-3d/
├── .gitignore
├── LICENSE
├── README.md
├── index.html                        # Halaman utama konfigurator 3D & dialog ekspor mockup
├── package.json
├── package-lock.json
├── vite.config.js                    # Konfigurasi Vite (base: './')
├── public/
│   ├── draco/                        # Decoder & wrapper Draco WebAssembly untuk GLB
│   ├── models/
│   │   └── vest_kkn_web.glb          # Model 3D rompi utilitas terkompresi Draco
│   └── thumbs/                       # Thumbnail 4 preset sudut kamera (depan, 3/4, belakang, dada)
└── src/
    ├── main.js                       # Entry point UI, kontrol warna, bordir, ganci & ekspor PNG
    ├── scene/
    │   ├── vestViewer.js             # Engine Three.js, kamera, rig lampu, anchor D-ring & snapshot offscreen
    │   ├── keychains.js              # 6 model 3D prosedural gantungan kunci (ganci) & metadata ring
    │   ├── mockupExporter.js         # Kompositor lembar spesifikasi & pengunduh file PNG
    │   ├── nameplateCanvas.js        # Generator tekstur kanvas bordir nama & jabatan
    │   ├── artworkCanvas.js          # Mapper kanvas & transformasi logo depan / desain belakang
    │   └── removeBackground.js       # Algoritma hapus background otomatis untuk gambar unggahan
    └── styles/
        ├── tokens.css                # Token desain OKLCH, spasi, tipografi & warna kain
        ├── base.css                  # Reset CSS, utilitas kontainer & prefers-reduced-motion
        └── app.css                   # Layout panggung 3D, panel HUD, kontrol ganci & dialog ekspor
```

---

## Prasyarat & Setup Lokal

- **Node.js** `>= 18` (disarankan `20+`) & **npm**
- Browser modern dengan dukungan **WebGL**

```bash
git clone https://github.com/Abaimann/abc-supply-vest-3d.git
cd abc-supply-vest-3d
npm install
npm run dev
```

---

## Konfigurasi Deploy

Proyek bersifat *fully static* setelah di-build dan siap di-deploy ke **Vercel**, **Netlify**, **Cloudflare Pages**, maupun hosting statis lainnya:

| Pengaturan | Nilai |
| :--- | :--- |
| **Build command** | `npm run build` |
| **Output / Publish directory** | `dist` |
| **Base path** | `./` (sudah diatur di `vite.config.js`) |

---

## Teknologi yang Digunakan

- **Three.js `0.170`** (`OrbitControls`, `GLTFLoader`, `DRACOLoader`, `PMREMGenerator`)
- **Vite `6`** (bundling & dev server)
- **HTML5 & Vanilla CSS3** (CSS Custom Properties OKLCH, Grid, Flexbox, `<dialog>`)
- **Vanilla JavaScript (ES6+)** (Canvas 2D Texture Generation, Offscreen Snapshot, Raycasting)
- **Google Fonts** (*League Spartan*, *Hanken Grotesk*, *Michroma*)

---

## Lisensi

Hak Cipta © 2026 **Abaimann**. Dirilis di bawah lisensi [MIT](LICENSE).
