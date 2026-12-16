CREATE TABLE "ShiftKas" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "userId" INTEGER NOT NULL,
  "kasAwal" INTEGER NOT NULL,
  "kasSeharusnya" INTEGER NOT NULL DEFAULT 0,
  "kasAktual" INTEGER,
  "selisih" INTEGER,
  "catatan" TEXT,
  "dibukaAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "ditutupAt" DATETIME,
  "status" TEXT NOT NULL DEFAULT 'BUKA',
  CONSTRAINT "ShiftKas_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "ShiftKas_status_dibukaAt_idx" ON "ShiftKas"("status", "dibukaAt");

ALTER TABLE "Pelanggan" ADD COLUMN "isMember" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Pelanggan" ADD COLUMN "poin" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Pelanggan" ADD COLUMN "kodeMember" TEXT;
ALTER TABLE "Pelanggan" ADD COLUMN "aktif" BOOLEAN NOT NULL DEFAULT true;
CREATE UNIQUE INDEX "Pelanggan_kodeMember_key" ON "Pelanggan"("kodeMember");
ALTER TABLE "Transaksi" ADD COLUMN "shiftKasId" INTEGER REFERENCES "ShiftKas"("id") ON DELETE SET NULL ON UPDATE CASCADE;
ALTER TABLE "Transaksi" ADD COLUMN "poinDidapat" INTEGER NOT NULL DEFAULT 0;
CREATE INDEX "Transaksi_shiftKasId_idx" ON "Transaksi"("shiftKasId");

CREATE TABLE "CicilanHutang" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "pelangganId" INTEGER NOT NULL,
  "transaksiId" INTEGER NOT NULL,
  "jumlah" INTEGER NOT NULL,
  "metode" TEXT NOT NULL DEFAULT 'TUNAI',
  "shiftKasId" INTEGER,
  "catatan" TEXT,
  "userId" INTEGER NOT NULL,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CicilanHutang_pelangganId_fkey" FOREIGN KEY ("pelangganId") REFERENCES "Pelanggan"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CicilanHutang_transaksiId_fkey" FOREIGN KEY ("transaksiId") REFERENCES "Transaksi"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "CicilanHutang_shiftKasId_fkey" FOREIGN KEY ("shiftKasId") REFERENCES "ShiftKas"("id") ON DELETE SET NULL ON UPDATE CASCADE,
  CONSTRAINT "CicilanHutang_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "CicilanHutang_pelangganId_createdAt_idx" ON "CicilanHutang"("pelangganId", "createdAt");
CREATE INDEX "CicilanHutang_transaksiId_createdAt_idx" ON "CicilanHutang"("transaksiId", "createdAt");
CREATE INDEX "CicilanHutang_shiftKasId_idx" ON "CicilanHutang"("shiftKasId");

CREATE TABLE "Voucher" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "pelangganId" INTEGER NOT NULL,
  "kode" TEXT NOT NULL,
  "nama" TEXT NOT NULL,
  "nilai" INTEGER NOT NULL DEFAULT 0,
  "berlakuSampai" DATETIME,
  "status" TEXT NOT NULL DEFAULT 'AKTIF',
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "Voucher_pelangganId_fkey" FOREIGN KEY ("pelangganId") REFERENCES "Pelanggan"("id") ON DELETE CASCADE ON UPDATE CASCADE
);
CREATE UNIQUE INDEX "Voucher_kode_key" ON "Voucher"("kode");
CREATE INDEX "Voucher_pelangganId_status_idx" ON "Voucher"("pelangganId", "status");

CREATE TABLE "MutasiKas" (
  "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
  "shiftId" INTEGER NOT NULL,
  "userId" INTEGER NOT NULL,
  "tipe" TEXT NOT NULL,
  "jumlah" INTEGER NOT NULL,
  "kategori" TEXT NOT NULL,
  "keterangan" TEXT,
  "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "MutasiKas_shiftId_fkey" FOREIGN KEY ("shiftId") REFERENCES "ShiftKas"("id") ON DELETE RESTRICT ON UPDATE CASCADE,
  CONSTRAINT "MutasiKas_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE
);
CREATE INDEX "MutasiKas_shiftId_createdAt_idx" ON "MutasiKas"("shiftId", "createdAt");
