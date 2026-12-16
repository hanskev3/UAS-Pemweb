const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const itemSchema = z.object({
  produkId: z.number().int().positive(),
  qty: z.number().int().positive('Qty minimal 1'),
});

const buatSchema = z.object({
  nama: z.string().trim().min(1, 'Nama paket wajib diisi'),
  kode: z.string().trim().nullable().optional(),
  deskripsi: z.string().trim().nullable().optional(),
  harga: z.number().int().min(0, 'Harga paket tidak boleh negatif'),
  item: z.array(itemSchema).min(1, 'Paket harus berisi minimal 1 produk'),
});

const ubahSchema = z.object({
  nama: z.string().trim().min(1).optional(),
  kode: z.string().trim().nullable().optional(),
  deskripsi: z.string().trim().nullable().optional(),
  harga: z.number().int().min(0).optional(),
  aktif: z.boolean().optional(),
  item: z.array(itemSchema).min(1).optional(),
});

const sertakanItem = {
  item: {
    include: {
      produk: {
        select: { id: true, nama: true, kode: true, hargaJual: true, satuan: true, stok: true },
      },
    },
  },
};

function parseId(param) {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(400, 'ID tidak valid');
  return id;
}

function kosongKeNull(val) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  return val;
}

async function validasiItem(items) {
  const unik = new Set();
  for (const it of items) {
    if (unik.has(it.produkId)) {
      throw new HttpError(400, 'Produk tidak boleh duplikat di dalam satu paket');
    }
    unik.add(it.produkId);
  }
  const ids = [...unik];
  const ditemukan = await prisma.produk.count({ where: { id: { in: ids } } });
  if (ditemukan !== ids.length) {
    throw new HttpError(404, 'Salah satu produk dalam paket tidak ditemukan');
  }
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = {};
    if (req.query.aktif === 'true') where.aktif = true;
    if (req.query.aktif === 'false') where.aktif = false;

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q) {
      where.OR = [{ nama: { contains: q } }, { kode: { contains: q } }];
    }

    const daftar = await prisma.paket.findMany({
      where,
      include: sertakanItem,
      orderBy: { nama: 'asc' },
    });
    res.json(daftar);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const paket = await prisma.paket.findUnique({ where: { id }, include: sertakanItem });
    if (!paket) throw new HttpError(404, 'Paket tidak ditemukan');
    res.json(paket);
  }),
);

router.post(
  '/',
  izinkan('OWNER', 'ADMIN'),
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const { item, ...isi } = req.body;
    const kode = kosongKeNull(isi.kode);
    const deskripsi = kosongKeNull(isi.deskripsi);

    if (kode) {
      const ada = await prisma.paket.findUnique({ where: { kode } });
      if (ada) throw new HttpError(409, 'Kode paket sudah dipakai');
    }
    await validasiItem(item);

    const paket = await prisma.paket.create({
      data: {
        nama: isi.nama,
        kode,
        deskripsi,
        harga: isi.harga,
        item: { create: item.map((it) => ({ produkId: it.produkId, qty: it.qty })) },
      },
      include: sertakanItem,
    });

    await catatLog(req.user.id, 'CREATE_PAKET', 'Paket', paket.id, paket.nama);
    res.status(201).json(paket);
  }),
);

router.put(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  validate(ubahSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.paket.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Paket tidak ditemukan');

    const { item, ...isi } = req.body;
    const data = { ...isi };
    if ('kode' in data) data.kode = kosongKeNull(data.kode);
    if ('deskripsi' in data) data.deskripsi = kosongKeNull(data.deskripsi);

    if (data.kode) {
      const duplikat = await prisma.paket.findFirst({ where: { kode: data.kode, NOT: { id } } });
      if (duplikat) throw new HttpError(409, 'Kode paket sudah dipakai');
    }
    if (item !== undefined) await validasiItem(item);

    const paket = await prisma.$transaction(async (tx) => {
      if (item !== undefined) {
        await tx.paketItem.deleteMany({ where: { paketId: id } });
        await tx.paketItem.createMany({
          data: item.map((it) => ({ paketId: id, produkId: it.produkId, qty: it.qty })),
        });
      }
      return tx.paket.update({ where: { id }, data, include: sertakanItem });
    });

    await catatLog(req.user.id, 'UPDATE_PAKET', 'Paket', id, paket.nama);
    res.json(paket);
  }),
);

router.delete(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.paket.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Paket tidak ditemukan');

    await prisma.paket.update({ where: { id }, data: { aktif: false } });
    await catatLog(req.user.id, 'DEACTIVATE_PAKET', 'Paket', id, target.nama);
    res.json({ pesan: 'Paket dinonaktifkan' });
  }),
);

module.exports = router;