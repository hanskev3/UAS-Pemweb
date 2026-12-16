const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const TIPE_PROMO = ['DISKON_PERSEN', 'BELI_GRATIS'];

const buatSchema = z.object({
  nama: z.string().trim().min(1, 'Nama promo wajib diisi'),
  tipe: z.enum(TIPE_PROMO),
  produkId: z.number().int().positive().nullable().optional(),
  diskonPersen: z.number().min(0.1).max(100).nullable().optional(),
  minBeli: z.number().int().min(1).nullable().optional(),
  gratisQty: z.number().int().min(1).nullable().optional(),
  mulaiAt: z.string().nullable().optional(),
  berakhirAt: z.string().nullable().optional(),
  aktif: z.boolean().optional(),
});

const ubahSchema = buatSchema.partial();

function parseId(param) {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID tidak valid');
  return id;
}

function parseTanggal(val, akhirHari = false) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  const d = new Date(val);
  if (Number.isNaN(d.getTime())) throw new HttpError(400, 'Format tanggal tidak valid');
  if (akhirHari && typeof val === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(val)) {
    d.setHours(23, 59, 59, 999);
  }
  return d;
}

function validasiAturanPromo(data) {
  if (data.tipe === 'DISKON_PERSEN') {
    if (!data.diskonPersen || data.diskonPersen <= 0 || data.diskonPersen > 100) {
      throw new HttpError(400, 'Promo diskon % wajib mengisi diskonPersen (1 - 100)');
    }
    data.minBeli = null;
    data.gratisQty = null;
  } else if (data.tipe === 'BELI_GRATIS') {
    if (!data.minBeli || !data.gratisQty) {
      throw new HttpError(400, 'Promo beli gratis wajib mengisi minBeli dan gratisQty');
    }
    data.diskonPersen = null;
  }

  if (data.mulaiAt && data.berakhirAt && data.berakhirAt < data.mulaiAt) {
    throw new HttpError(400, 'Tanggal berakhir tidak boleh lebih awal dari tanggal mulai');
  }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = {};
    if (req.query.aktif === 'true') where.aktif = true;
    if (req.query.aktif === 'false') where.aktif = false;
    if (req.query.produkId) where.produkId = parseId(req.query.produkId);

    if (req.query.berlaku === 'true') {
      const sekarang = new Date();
      where.aktif = true;
      where.AND = [
        { OR: [{ mulaiAt: null }, { mulaiAt: { lte: sekarang } }] },
        { OR: [{ berakhirAt: null }, { berakhirAt: { gte: sekarang } }] },
      ];
    }

    const daftar = await prisma.promo.findMany({
      where,
      include: {
        produk: { select: { id: true, nama: true, kode: true, hargaJual: true, satuan: true } },
      },
      orderBy: { createdAt: 'desc' },
    });
    res.json(daftar);
  }),
);

router.post(
  '/',
  izinkan('OWNER', 'ADMIN'),
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const body = req.body;
    if (body.produkId) {
      const p = await prisma.produk.findUnique({ where: { id: body.produkId } });
      if (!p) throw new HttpError(404, 'Produk tidak ditemukan');
    }

    const data = {
      nama: body.nama,
      tipe: body.tipe,
      produkId: body.produkId ?? null,
      diskonPersen: body.diskonPersen ?? null,
      minBeli: body.minBeli ?? null,
      gratisQty: body.gratisQty ?? null,
      mulaiAt: parseTanggal(body.mulaiAt) ?? null,
      berakhirAt: parseTanggal(body.berakhirAt, true) ?? null,
      aktif: body.aktif ?? true,
    };

    validasiAturanPromo(data);

    const promo = await prisma.promo.create({
      data,
      include: { produk: { select: { id: true, nama: true } } },
    });

    await catatLog(req.user.id, 'CREATE_PROMO', 'Promo', promo.id, promo.nama);
    res.status(201).json(promo);
  }),
);

router.put(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  validate(ubahSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.promo.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Promo tidak ditemukan');

    const body = req.body;
    if (body.produkId) {
      const p = await prisma.produk.findUnique({ where: { id: body.produkId } });
      if (!p) throw new HttpError(404, 'Produk tidak ditemukan');
    }

    const gabungan = {
      nama: body.nama ?? target.nama,
      tipe: body.tipe ?? target.tipe,
      produkId: 'produkId' in body ? body.produkId : target.produkId,
      diskonPersen: 'diskonPersen' in body ? body.diskonPersen : target.diskonPersen,
      minBeli: 'minBeli' in body ? body.minBeli : target.minBeli,
      gratisQty: 'gratisQty' in body ? body.gratisQty : target.gratisQty,
      mulaiAt: 'mulaiAt' in body ? parseTanggal(body.mulaiAt) : target.mulaiAt,
      berakhirAt: 'berakhirAt' in body ? parseTanggal(body.berakhirAt, true) : target.berakhirAt,
      aktif: body.aktif ?? target.aktif,
    };

    validasiAturanPromo(gabungan);

    const promo = await prisma.promo.update({
      where: { id },
      data: gabungan,
      include: { produk: { select: { id: true, nama: true } } },
    });

    await catatLog(req.user.id, 'UPDATE_PROMO', 'Promo', id, promo.nama);
    res.json(promo);
  }),
);

router.delete(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.promo.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Promo tidak ditemukan');

    await prisma.promo.update({ where: { id }, data: { aktif: false } });
    await catatLog(req.user.id, 'DEACTIVATE_PROMO', 'Promo', id, target.nama);
    res.json({ pesan: 'Promo dinonaktifkan' });
  }),
);

module.exports = router;