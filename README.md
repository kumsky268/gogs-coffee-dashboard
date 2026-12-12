# Dashboard Review Google Maps Real-Time — Gogs Coffee

Aplikasi web pemantauan ulasan & analisis sentimen Google Maps secara *near real-time* untuk **Gogs Coffee** (`@gogs.coffee`, Karang Tengah, Kota Tangerang) — dibangun untuk Proyek Kuliah **Sistem Informasi** dengan **biaya operasional Rp 0** (tanpa API berbayar, tanpa kunci OpenAI/SerpAPI).

## Arsitektur & Tech Stack (Rp 0 / 100% Open-Source)
- **Frontend (`/frontend`):** React 18 + Vite + TypeScript + Tailwind CSS + Recharts + Lucide React + `qrcode.react`
- **Backend (`/backend`):** Node.js + Express + TypeScript + Playwright Chromium (scraper Google Maps gratis) + SQLite (`better-sqlite3`, mode jurnal aman untuk folder OneDrive)
- **Komunikasi Real-Time:** Server-Sent Events (`GET /api/stream`) dari Express ke React (`EventSource`)
- **Analisis Sentimen & 5 Aspek Lokal:** Hybrid Lexicon NLP Bahasa Indonesia + Inggris domain *coffee shop* + skor bintang (`kopi_menu`, `suasana_tempat`, `pelayanan`, `fasilitas`, `parkir_akses`)

## Struktur Proyek
```text
project_Capstone/
├── package.json                 # Monorepo script (npm run dev menggunakan concurrently)
├── jalankan-dashboard.bat       # Launcher cepat Windows (double-click)
├── backend/
│   ├── .env                     # Konfigurasi aktif (GOOGLE_MAPS_CID=14791321943305136198)
│   ├── .env.example             # Contoh konfigurasi variabel lingkungan
│   ├── data/
│   │   └── gogs-coffee.db       # Database lokal SQLite (dibuat otomatis)
│   └── src/
│       ├── config.ts            # Loader & updater .env tanpa restart server
│       ├── db.ts                # Skema & query SQLite (reviews, place_profile, scrape_logs)
│       ├── scraper.ts           # Playwright Google Maps scraper berbasis CID
│       ├── sentiment.ts         # Modul NLP Lexicon lokal & ekstraksi 5 aspek
│       ├── analytics.ts         # Agregasi KPI, tren, kata kunci, peak hours, ekspor CSV
│       ├── scheduler.ts         # Background polling scheduler + simulasi SSE
│       ├── sse.ts               # Hub Server-Sent Events (/api/stream)
│       ├── seed.ts              # Fallback seed data & generator simulasi ulasan
│       ├── test-scrape.ts       # Skrip uji scraping mandiri via CLI
│       └── index.ts             # Server HTTP Express
└── frontend/
    └── src/
        ├── App.tsx              # State utama, koneksi EventSource SSE, notifikasi toast
        ├── api.ts               # Helper REST API & logika jam operasional WIB
        └── components/          # Sidebar, Topbar, Overview, Ulasan, Sentimen, Kata Kunci, Aspek, Poster QR, Pengaturan
```

## Cara Menjalankan di Windows

### 1. Menjalankan Backend + Frontend Sekaligus
Buka **Command Prompt (CMD)** atau **PowerShell** di folder proyek:

```powershell
cd "C:\Users\arfim\OneDrive\Documents\project_Capstone"
npm.cmd run dev
```
*(Catatan Windows PowerShell: gunakan `npm.cmd` apabila PowerShell memblokir eksekusi skrip `.ps1`, atau klik dua kali file `jalankan-dashboard.bat`).*

- **Dashboard Web (Frontend):** http://localhost:5173
- **API & Stream SSE (Backend):** http://localhost:3001 (`/api/dashboard`, `/api/stream`)

### 2. (Opsional) Smart Hybrid Apify untuk Auto-Sync Review Terbaru
Apabila ingin sistem otomatis menarik teks ulasan urutan *Terbaru* (`newest`) begitu ada ulasan baru masuk (melampaui batasan *Limited View* Google Maps tanpa login):
1. Daftar akun gratis di https://console.apify.com (mendapat kredit gratis \$5/bulan tanpa kartu kredit).
2. Buka **Settings → Integrations → Personal API tokens** lalu salin token (`apify_api_...`).
3. Buka **Dashboard → Pengaturan → Smart Hybrid Apify**, tempel token, lalu klik **Simpan & Uji Token**.
4. Playwright lokal (Rp 0) tetap memantau profil tiap 3 menit; Apify **hanya** dipanggil otomatis saat angka total ulasan di profil bertambah.

### 3. Perintah Tambahan
- **Tes Scraping Langsung via Terminal:** `npm.cmd run scrape:test`
- **Cek Tipe TypeScript:** `npm.cmd run typecheck`
- **Build Production:** `npm.cmd run build`
