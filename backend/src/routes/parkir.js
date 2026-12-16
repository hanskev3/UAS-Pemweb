// Hold/parkir transaksi: simpan keranjang sementara, tidak mengurangi stok.
const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');

const MAKS_PARKIR = 20;

router.use(wajibLogin);

const schema = z.object({
  nama: z.string().trim().max(60).nullable().optional(),
  pelangganId: z.number().int().positive().nullable().optional(),
  diskon: z.number().int().min(0).default(0),
  items: z
    .array(
      z.object({
        produkId: z.number().int().positive(),
        qty: z.number().int().positive(),
        diskon: z.number().int().min(0).default(0),
      }),
    )
    .min(1, 'Keranjang kosong'),
});

const bentuk = (p) => ({
  id: p.id,
  nama: p.nama,
  createdAt: p.createdAt,
  kasir: p.kasir,
  ...JSON.parse(p.data),
});

// Kasir melihat parkirannya sendiri; owner/admin melihat semua
const milik = (req) => (req.user.role === 'KASIR' ? { kasirId: req.user.id } : {});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await prisma.parkir.findMany({
      where: milik(req),
      include: { kasir: { select: { id: true, nama: true } } },
      orderBy: { createdAt: 'desc' },
    });
    res.json(data.map(bentuk));
  }),
);

router.post(
  '/',
  validate(schema),
  asyncHandler(async (req, res) => {
    const { nama, ...isi } = req.body;
    const jumlah = await prisma.parkir.count({ where: { kasirId: req.user.id } });
    if (jumlah >= MAKS_PARKIR) throw new HttpError(400, `Maksimal ${MAKS_PARKIR} transaksi parkir`);
    const p = await prisma.parkir.create({
      data: { nama: nama || null, kasirId: req.user.id, data: JSON.stringify(isi) },
      include: { kasir: { select: { id: true, nama: true } } },
    });
    res.status(201).json(bentuk(p));
  }),
);

// Dipanggil saat parkiran dibuka kembali ke keranjang, atau dibuang
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const hasil = await prisma.parkir.deleteMany({ where: { id, ...milik(req) } });
    if (hasil.count === 0) throw new HttpError(404, 'Transaksi parkir tidak ditemukan');
    res.json({ pesan: 'Parkir dihapus' });
  }),
);

module.exports = router;
