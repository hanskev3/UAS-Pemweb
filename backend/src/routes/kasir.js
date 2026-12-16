// Data pendukung layar kasir (hanya baca). Satu endpoint katalog supaya mudah di-cache untuk mode offline.
const router = require('express').Router();
const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const { wajibLogin } = require('../middleware/auth');

router.use(wajibLogin);

// Produk aktif + kategori + id produk favorit (terlaris 30 hari terakhir)
router.get(
  '/katalog',
  asyncHandler(async (_req, res) => {
    const sejak = new Date(Date.now() - 30 * 24 * 3600 * 1000);
    const [produk, kategori, terlaris] = await Promise.all([
      prisma.produk.findMany({
        where: { aktif: true },
        select: {
          id: true,
          nama: true,
          kode: true,
          kategoriId: true,
          hargaJual: true,
          satuan: true,
          stok: true,
          stokMinimum: true,
          foto: true,
        },
        orderBy: { nama: 'asc' },
      }),
      prisma.kategori.findMany({ orderBy: { nama: 'asc' } }),
      prisma.transaksiItem.groupBy({
        by: ['produkId'],
        where: { transaksi: { status: 'SELESAI', createdAt: { gte: sejak } } },
        _sum: { qty: true },
        orderBy: { _sum: { qty: 'desc' } },
        take: 12,
      }),
    ]);
    res.json({ produk, kategori, favorit: terlaris.map((t) => t.produkId) });
  }),
);

// Pencarian pelanggan ringkas untuk transaksi hutang (CRUD lengkap ada di modul pelanggan)
router.get(
  '/pelanggan',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const data = await prisma.pelanggan.findMany({
      where: { aktif: true, ...(q ? { OR: [{ nama: { contains: q } }, { telepon: { contains: q } }] } : {}) },
      select: { id: true, nama: true, telepon: true, hutang: true, isMember: true, poin: true, kodeMember: true },
      orderBy: { nama: 'asc' },
      take: 20,
    });
    res.json(data);
  }),
);

module.exports = router;
