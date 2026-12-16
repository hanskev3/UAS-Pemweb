-- AlterTable
ALTER TABLE "Transaksi" ADD COLUMN "clientId" TEXT;
ALTER TABLE "Transaksi" ADD COLUMN "serviceCharge" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Transaksi" ADD COLUMN "hutang" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "Transaksi" ADD COLUMN "jatuhTempo" DATETIME;
ALTER TABLE "Transaksi" ADD COLUMN "catatan" TEXT;
ALTER TABLE "Transaksi" ADD COLUMN "alasanBatal" TEXT;
ALTER TABLE "Transaksi" ADD COLUMN "dibatalkanAt" DATETIME;
ALTER TABLE "Transaksi" ADD COLUMN "dibatalkanOleh" INTEGER;

-- CreateTable
CREATE TABLE "Pembayaran" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "transaksiId" INTEGER NOT NULL,
    "metode" TEXT NOT NULL,
    "jumlah" INTEGER NOT NULL,
    CONSTRAINT "Pembayaran_transaksiId_fkey" FOREIGN KEY ("transaksiId") REFERENCES "Transaksi" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Retur" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "noRetur" TEXT NOT NULL,
    "transaksiId" INTEGER NOT NULL,
    "kasirId" INTEGER NOT NULL,
    "total" INTEGER NOT NULL,
    "potongHutang" INTEGER NOT NULL DEFAULT 0,
    "refund" INTEGER NOT NULL DEFAULT 0,
    "alasan" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Retur_transaksiId_fkey" FOREIGN KEY ("transaksiId") REFERENCES "Transaksi" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "Retur_kasirId_fkey" FOREIGN KEY ("kasirId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "ReturItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "returId" INTEGER NOT NULL,
    "transaksiItemId" INTEGER NOT NULL,
    "produkId" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "nilai" INTEGER NOT NULL,
    CONSTRAINT "ReturItem_returId_fkey" FOREIGN KEY ("returId") REFERENCES "Retur" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ReturItem_transaksiItemId_fkey" FOREIGN KEY ("transaksiItemId") REFERENCES "TransaksiItem" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Parkir" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nama" TEXT,
    "kasirId" INTEGER NOT NULL,
    "data" TEXT NOT NULL,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "Parkir_kasirId_fkey" FOREIGN KEY ("kasirId") REFERENCES "User" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "Transaksi_clientId_key" ON "Transaksi"("clientId");
CREATE UNIQUE INDEX "Retur_noRetur_key" ON "Retur"("noRetur");
CREATE INDEX "Retur_transaksiId_idx" ON "Retur"("transaksiId");
