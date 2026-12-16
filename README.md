# Kasir Pangkalan Rafael

Aplikasi kasir web untuk mitra Pangkalan Rafael (Jl. Tuamang No 9). Kelompok 6 Khaenri'ah.

Stack: Express + Prisma (SQLite) di `backend/`, React + Vite di `frontend/`.

## Menjalankan (semua anggota)

```bash
# 1. Backend
cd backend
npm install
cp .env.example .env        # lalu ganti JWT\_SECRET
npx prisma migrate dev --name init
npm run seed                # membuat akun awal + kategori
npm run dev                 # http://localhost:4000

# 2. Frontend (terminal lain)
cd frontend
npm install
npm run dev                 # http://localhost:5173
```

Akun awal (dari seed): `owner/owner123`, `admin/admin123`, `kasir/kasir123`. Ganti sebelum deploy.

## Endpoint yang sudah ada

|Method|Path|Akses|
|-|-|-|
|POST|/api/auth/login|publik (maks 10x/15 menit per IP)|
|GET|/api/auth/me|login|
|GET/POST|/api/users|OWNER, ADMIN|
|PUT/DELETE|/api/users/:id|OWNER, ADMIN (DELETE = nonaktifkan; hanya OWNER mengelola akun OWNER)|
|GET|/api/settings|semua yang login|
|PUT|/api/settings|OWNER, ADMIN|
|GET|/api/logs|OWNER, ADMIN|

##

## Endpoint Kasir & Transaksi (Anggota 2)

|Method|Path|Akses|
|-|-|-|
|GET|/api/kasir/katalog|login (produk aktif, kategori, id favorit = terlaris 30 hari)|
|GET|/api/kasir/pelanggan?q=|login (pencarian ringkas untuk transaksi hutang)|
|POST|/api/transaksi|login. Body: `items[{produkId,qty,diskon}]`, `diskon`, `pembayaran[{metode,jumlah}]`, `pelangganId?`, `jatuhTempo?`, `clientId?`, `parkirId?`|
|GET|/api/transaksi?dari=&sampai=&status=&q=|login (KASIR hanya melihat transaksinya sendiri)|
|GET|/api/transaksi/:id|login (detail + pembayaran + retur)|
|POST|/api/transaksi/:id/batal|OWNER, ADMIN (stok kembali, hutang disesuaikan)|
|POST|/api/transaksi/:id/retur|login (stok kembali; hutang dipotong lebih dulu, sisanya refund)|
|GET/POST|/api/parkir|login (hold transaksi, tidak mengurangi stok)|
|DELETE|/api/parkir/:id|pemilik parkir / OWNER / ADMIN|

Aturan: harga selalu dari database; total, pajak, kembalian dihitung server. Metode bayar: TUNAI, QRIS, TRANSFER, KARTU, HUTANG (boleh digabung = split payment; kelebihan bayar hanya dari tunai). `clientId` membuat pengiriman ulang (offline sync/klik ganda) tidak menggandakan transaksi.

Titik sambung untuk anggota lain: `backend/src/utils/stok.js` (`hook.setelahUbah` untuk riwayat stok, anggota 3), `backend/src/utils/harga.js` (harga grosir/promo, anggota 3). Uji logika hitung: `npm test` di `backend/`.

