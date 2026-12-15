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

