const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const stokMasukSchema = z.object({
  produkId: z.number().int().positive(),
  qty: z.number().int().positive('Jumlah stok masuk harus lebih dari 0'),
  supplierId: z.number().int().positive().nullable().optional(),
  hargaBeli: z.number().int().min(0).nullable().optional(),
  updateHargaModal: z.boolean().optional(),
  noFaktur: z.string().trim().nullable().optional(),
  catatan: z.string().trim().nullable().optional(),
});

const stokKeluarSchema = z.object({
  produkId: z.number().int().positive(),
  qty: z.number().int().positive('Jumlah stok keluar harus lebih dari 0'),
  catatan: z.string().trim().min(1, 'Alasan stok keluar wajib diisi'),
});

const stokOpnameSchema = z.object({
  produkId: z.number().int().positive(),
  stokFisik: z.number().int().min(0, 'Stok fisik tidak boleh negatif'),
  catatan: z.string().trim().nullable().optional(),
});

function kosongKeNull(val) {
  if (val === undefined || val === null || val === '') return null;
  return val;
}

// Riwayat pergerakan stok (masuk, keluar, opname, penjualan, batal, retur)
router.get(
  '/riwayat',
  asyncHandler(async (req, res) => {
    const where = {};

    if (req.query.produkId) {
      const pid = Number(req.query.produkId);
      if (!Number.isInteger(pid) || pid <= 0) throw new HttpError(400, 'produkId tidak valid');
      where.produkId = pid;
    }

    if (req.query.supplierId) {
      const sid = Number(req.query.supplierId);
      if (!Number.isInteger(sid) || sid <= 0) throw new HttpError(400, 'supplierId tidak valid');
      where.supplierId = sid;
    }

    if (req.query.tipe) {
      where.tipe = String(req.query.tipe).toUpperCase();
    }

    if (req.query.dari || req.query.sampai) {
      where.createdAt = {};
      if (req.query.dari) {
        const dari = new Date(req.query.dari);
        if (Number.isNaN(dari.getTime())) throw new HttpError(400, 'Tanggal dari tidak valid');
        where.createdAt.gte = dari;
      }
      if (req.query.sampai) {
        const sampai = new Date(req.query.sampai);
        if (Number.isNaN(sampai.getTime())) throw new HttpError(400, 'Tanggal sampai tidak valid');
        if (/^\d{4}-\d{2}-\d{2}$/.test(String(req.query.sampai))) {
          sampai.setHours(23, 59, 59, 999);
        }
        where.createdAt.lte = sampai;
      }
    }

    const limit = Math.min(Math.max(Number(req.query.limit) || 100, 1), 500);

    const riwayat = await prisma.pergerakanStok.findMany({
      where,
      include: {
        produk: { select: { id: true, nama: true, kode: true, satuan: true } },
        supplier: { select: { id: true, nama: true } },
        user: { select: { id: true, nama: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: limit,
    });

    res.json(riwayat);
  }),
);

// Stok masuk (kulakan dari supplier)
router.post(
  '/masuk',
  izinkan('OWNER', 'ADMIN'),
  validate(stokMasukSchema),
  asyncHandler(async (req, res) => {
    const { produkId, qty, supplierId, hargaBeli, updateHargaModal, noFaktur, catatan } = req.body;

    if (supplierId) {
      const sup = await prisma.supplier.findUnique({ where: { id: supplierId } });
      if (!sup) throw new HttpError(404, 'Supplier tidak ditemukan');
    }

    const hasil = await prisma.$transaction(async (tx) => {
      const produk = await tx.produk.findUnique({ where: { id: produkId } });
      if (!produk) throw new HttpError(404, 'Produk tidak ditemukan');

      const stokSebelum = produk.stok;
      const stokSesudah = stokSebelum + qty;

      const dataProduk = { stok: stokSesudah };
      if (updateHargaModal && hargaBeli !== undefined && hargaBeli !== null) {
        dataProduk.hargaModal = hargaBeli;
      }

      await tx.produk.update({ where: { id: produkId }, data: dataProduk });

      return tx.pergerakanStok.create({
        data: {
          produkId,
          tipe: 'MASUK',
          qty,
          stokSebelum,
          stokSesudah,
          hargaBeli: hargaBeli ?? null,
          noFaktur: kosongKeNull(noFaktur),
          supplierId: supplierId ?? null,
          userId: req.user.id,
          catatan: kosongKeNull(catatan) || 'Stok masuk dari supplier',
        },
        include: {
          produk: { select: { id: true, nama: true, satuan: true, stok: true } },
          supplier: { select: { id: true, nama: true } },
        },
      });
    });

    await catatLog(
      req.user.id,
      'STOK_MASUK',
      'Produk',
      produkId,
      `${hasil.produk.nama} +${qty} ${hasil.produk.satuan}`,
    );
    res.status(201).json(hasil);
  }),
);

// Stok keluar (rusak, kadaluarsa, dipakai sendiri, dll.)
router.post(
  '/keluar',
  izinkan('OWNER', 'ADMIN'),
  validate(stokKeluarSchema),
  asyncHandler(async (req, res) => {
    const { produkId, qty, catatan } = req.body;

    const hasil = await prisma.$transaction(async (tx) => {
      const produk = await tx.produk.findUnique({ where: { id: produkId } });
      if (!produk) throw new HttpError(404, 'Produk tidak ditemukan');

      const updated = await tx.produk.updateMany({
        where: { id: produkId, stok: { gte: qty } },
        data: { stok: { decrement: qty } },
      });
      if (updated.count === 0) {
        throw new HttpError(409, `Stok ${produk.nama} tidak cukup (sisa ${produk.stok})`);
      }

      const stokSebelum = produk.stok;
      const stokSesudah = stokSebelum - qty;

      return tx.pergerakanStok.create({
        data: {
          produkId,
          tipe: 'KELUAR',
          qty: -qty,
          stokSebelum,
          stokSesudah,
          userId: req.user.id,
          catatan,
        },
        include: {
          produk: { select: { id: true, nama: true, satuan: true, stok: true } },
        },
      });
    });

    await catatLog(
      req.user.id,
      'STOK_KELUAR',
      'Produk',
      produkId,
      `${hasil.produk.nama} -${qty} (${catatan})`,
    );
    res.status(201).json(hasil);
  }),
);

// Stok opname (penyesuaian stok sistem dengan hasil hitung fisik di toko/gudang)
router.post(
  '/opname',
  izinkan('OWNER', 'ADMIN'),
  validate(stokOpnameSchema),
  asyncHandler(async (req, res) => {
    const { produkId, stokFisik, catatan } = req.body;

    const hasil = await prisma.$transaction(async (tx) => {
      const produk = await tx.produk.findUnique({ where: { id: produkId } });
      if (!produk) throw new HttpError(404, 'Produk tidak ditemukan');

      const stokSebelum = produk.stok;
      const selisih = stokFisik - stokSebelum;

      await tx.produk.update({ where: { id: produkId }, data: { stok: stokFisik } });

      return tx.pergerakanStok.create({
        data: {
          produkId,
          tipe: 'OPNAME',
          qty: selisih,
          stokSebelum,
          stokSesudah: stokFisik,
          userId: req.user.id,
          catatan: kosongKeNull(catatan) || 'Stok opname',
        },
        include: {
          produk: { select: { id: true, nama: true, satuan: true, stok: true } },
        },
      });
    });

    await catatLog(
      req.user.id,
      'STOK_OPNAME',
      'Produk',
      produkId,
      `${hasil.produk.nama}: ${hasil.stokSebelum} -> ${hasil.stokSesudah} (selisih ${hasil.qty})`,
    );
    res.status(201).json(hasil);
  }),
);

module.exports = router;