-- CreateTable
CREATE TABLE "ProdukVarian" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "produkId" INTEGER NOT NULL,
    "nama" TEXT NOT NULL,
    "kode" TEXT,
    "satuan" TEXT NOT NULL,
    "konversi" REAL NOT NULL DEFAULT 1,
    "hargaModal" INTEGER NOT NULL DEFAULT 0,
    "hargaJual" INTEGER NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    CONSTRAINT "ProdukVarian_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "HargaGrosir" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "produkId" INTEGER NOT NULL,
    "minQty" INTEGER NOT NULL,
    "harga" INTEGER NOT NULL,
    CONSTRAINT "HargaGrosir_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Supplier" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nama" TEXT NOT NULL,
    "kontak" TEXT,
    "telepon" TEXT,
    "alamat" TEXT,
    "catatan" TEXT,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PergerakanStok" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "produkId" INTEGER NOT NULL,
    "tipe" TEXT NOT NULL,
    "qty" INTEGER NOT NULL,
    "stokSebelum" INTEGER NOT NULL,
    "stokSesudah" INTEGER NOT NULL,
    "hargaBeli" INTEGER,
    "noFaktur" TEXT,
    "supplierId" INTEGER,
    "userId" INTEGER,
    "catatan" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "PergerakanStok_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk" ("id") ON DELETE RESTRICT ON UPDATE CASCADE,
    CONSTRAINT "PergerakanStok_supplierId_fkey" FOREIGN KEY ("supplierId") REFERENCES "Supplier" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "PergerakanStok_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Paket" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nama" TEXT NOT NULL,
    "kode" TEXT,
    "deskripsi" TEXT,
    "harga" INTEGER NOT NULL,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL
);

-- CreateTable
CREATE TABLE "PaketItem" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "paketId" INTEGER NOT NULL,
    "produkId" INTEGER NOT NULL,
    "qty" INTEGER NOT NULL,
    CONSTRAINT "PaketItem_paketId_fkey" FOREIGN KEY ("paketId") REFERENCES "Paket" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "PaketItem_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk" ("id") ON DELETE RESTRICT ON UPDATE CASCADE
);

-- CreateTable
CREATE TABLE "Promo" (
    "id" INTEGER NOT NULL PRIMARY KEY AUTOINCREMENT,
    "nama" TEXT NOT NULL,
    "tipe" TEXT NOT NULL,
    "produkId" INTEGER,
    "diskonPersen" REAL,
    "minBeli" INTEGER,
    "gratisQty" INTEGER,
    "mulaiAt" DATETIME,
    "berakhirAt" DATETIME,
    "aktif" BOOLEAN NOT NULL DEFAULT true,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Promo_produkId_fkey" FOREIGN KEY ("produkId") REFERENCES "Produk" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- CreateIndex
CREATE UNIQUE INDEX "ProdukVarian_kode_key" ON "ProdukVarian"("kode");

-- CreateIndex
CREATE UNIQUE INDEX "HargaGrosir_produkId_minQty_key" ON "HargaGrosir"("produkId", "minQty");

-- CreateIndex
CREATE INDEX "PergerakanStok_produkId_createdAt_idx" ON "PergerakanStok"("produkId", "createdAt");

-- CreateIndex
CREATE INDEX "PergerakanStok_createdAt_idx" ON "PergerakanStok"("createdAt");

-- CreateIndex
CREATE UNIQUE INDEX "Paket_kode_key" ON "Paket"("kode");

-- CreateIndex
CREATE UNIQUE INDEX "PaketItem_paketId_produkId_key" ON "PaketItem"("paketId", "produkId");
