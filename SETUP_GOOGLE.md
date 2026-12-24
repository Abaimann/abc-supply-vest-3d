# Panduan Setup Google Drive, Google Sheets & Gmail (ABC Supply)

Sistem pemesanan `/pembayaran` menggunakan **OAuth 2.0 (Refresh Token)** agar seluruh file desain diunggah langsung ke kuota Google Drive **akun Gmail pribadi Anda** (bukan Service Account yang kuotanya 0 GB).

---

## 1. Buat OAuth 2.0 Credentials di Google Cloud Console

1. Buka [Google Cloud Console](https://console.cloud.google.com/) dan buat / pilih project (misal: `ABC Supply Order`).
2. Aktifkan 2 API berikut di **APIs & Services → Library**:
   - **Google Drive API**
   - **Google Sheets API**
3. Buka **APIs & Services → OAuth consent screen**:
   - Pilih **External**, isi nama aplikasi `ABC Supply`, email Anda, lalu tambahkan akun Gmail Anda di **Test users**.
4. Buka **APIs & Services → Credentials → Create Credentials → OAuth client ID**:
   - Application type: **Web application**
   - Name: `ABC Supply Local & Vercel`
   - Authorized redirect URIs: tambahkan `http://localhost:3456/oauth2callback`
5. Salin **Client ID** dan **Client Secret** ke file `.env.local`:
   ```env
   GOOGLE_OAUTH_CLIENT_ID=...
   GOOGLE_OAUTH_CLIENT_SECRET=...
   ```

---

## 2. Generate `GOOGLE_OAUTH_REFRESH_TOKEN`

Jalankan skrip bantu yang sudah disediakan:

```bash
node scripts/get-google-token.mjs
```

1. Buka URL yang muncul di terminal menggunakan akun Gmail pemilik folder Drive & Spreadsheet.
2. Klik **Allow / Izinkan** untuk akses Google Drive & Google Sheets.
3. Terminal akan mencetak `GOOGLE_OAUTH_REFRESH_TOKEN=...`.
4. Tempel token tersebut ke `.env.local` **dan** ke **Vercel → Project Settings → Environment Variables**.

Begitu aktif, sistem akan otomatis:
- Membuat tab **`Orders`** (17 kolom) & **`Pengaturan Harga`** di Master Spreadsheet Anda (`SPREADSHEET_ID`) saat pertama kali diakses.
- Membuat subfolder terpisah di **`DRIVE_FOLDER_VEST_ID`** (`01_Mockup_Vest`, `02_Bordir_Depan`, `03_Bordir_Belakang`, `04_Daftar_Anggota_Produksi.csv`) dan **`DRIVE_FOLDER_LANYARD_ID`** (`01_Design_Lanyard`, `02_Design_ID_Card`, `03_Ringkasan_Produksi_Lanyard.txt`).
- Mengunggah file besar langsung dari browser melalui **Google Drive Resumable Upload** (bebas limit 4,5 MB Vercel).

> **Catatan CORS Google Drive:** Pastikan saat deploy ke Vercel, variabel `NEXT_PUBLIC_SITE_URL` diisi domain Vercel Anda (misal `https://abc-supply.vercel.app`). Endpoint `/api/orders/init` juga otomatis meneruskan header `Origin` browser ke Google Drive agar `PUT` langsung diizinkan.

---

## 3. Verifikasi `GMAIL_APP_PASSWORD`

App Password Gmail resmi selalu terdiri dari **16 karakter huruf** (4 blok × 4 huruf, misal `abcd efgh ijkl mnop`).

> ⚠️ Pastikan nilai `GMAIL_APP_PASSWORD` di `.env.local` dan Vercel tepat **16 karakter huruf** (4 blok × 4 huruf). Jika pengiriman email invoice otomatis gagal otentikasi, buat ulang/periksa App Password 16 karakter di **myaccount.google.com → Security → 2-Step Verification → App passwords**.

---

## 4. Deploy ke Vercel

1. Push kode ke GitHub (pastikan `.env.local` **tidak** ter-commit — sudah di-ignore otomatis oleh `.gitignore`).
2. Import repo di [Vercel](https://vercel.com/) — framework otomatis terdeteksi sebagai **Next.js**.
3. Masukkan seluruh variabel dari `.env.example` ke **Settings → Environment Variables**.
4. Klik **Deploy**.
