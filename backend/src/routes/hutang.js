const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const cicilanSchema = z.object({
  jumlah: z.number().int().positive('Jumlah cicilan harus lebih dari nol'),
  metode: z.enum(['TUNAI', 'QRIS', 'TRANSFER', 'KARTU']).default('TUNAI'),
  catatan: z.string().trim().max(200).nullable().optional(),
});

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const where = { status: 'SELESAI', hutang: { gt: 0 }, pelangganId: { not: null } };
    if (q) where.pelanggan = { is: { OR: [{ nama: { contains: q } }, { telepon: { contains: q } }] } };
    const transaksi = await prisma.transaksi.findMany({
      where,
      include: {
        pelanggan: { select: { id: true, nama: true, telepon: true, hutang: true } },
        cicilan: { orderBy: { createdAt: 'asc' }, include: { user: { select: { nama: true } } } },
        retur: { select: { potongHutang: true } },
      },
      orderBy: [{ jatuhTempo: 'asc' }, { createdAt: 'desc' }],
    });
    const sekarang = new Date();
    const batasPengingat = new Date(sekarang.getTime() + 3 * 24 * 60 * 60 * 1000);
    const data = transaksi.map((trx) => {
      const totalCicilan = trx.cicilan.reduce((n, c) => n + c.jumlah, 0);
      const potongRetur = trx.retur.reduce((n, r) => n + r.potongHutang, 0);
      const sisa = Math.max(0, trx.hutang - totalCicilan - potongRetur);
      const due = trx.jatuhTempo ? new Date(trx.jatuhTempo) : null;
      const terlambat = Boolean(due && due < sekarang && sisa > 0);
      const segeraJatuhTempo = Boolean(due && due >= sekarang && due <= batasPengingat && sisa > 0);
      return { ...trx, totalCicilan, potongRetur, sisa, terlambat, segeraJatuhTempo };
    }).filter((trx) => trx.sisa > 0);
    const totalHutang = data.reduce((n, t) => n + t.sisa, 0);
    const jatuhTempo = data.filter((t) => t.terlambat || t.segeraJatuhTempo);
    res.json({ data, totalHutang, totalJatuhTempo: jatuhTempo.reduce((n, t) => n + t.sisa, 0), jumlahJatuhTempo: jatuhTempo.length });
  }),
);

router.post(
  '/:transaksiId/cicilan',
  validate(cicilanSchema),
  asyncHandler(async (req, res) => {
    const transaksiId = Number(req.params.transaksiId);
    if (!Number.isInteger(transaksiId) || transaksiId <= 0) throw new HttpError(404, 'Tagihan tidak ditemukan');
    const hasil = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id: transaksiId },
        include: { cicilan: true, retur: { select: { potongHutang: true } } },
      });
      if (!trx || trx.status !== 'SELESAI' || !trx.pelangganId) throw new HttpError(404, 'Tagihan tidak ditemukan');
      const totalCicilan = trx.cicilan.reduce((n, c) => n + c.jumlah, 0);
      const potongRetur = trx.retur.reduce((n, r) => n + r.potongHutang, 0);
      const sisa = Math.max(0, trx.hutang - totalCicilan - potongRetur);
      if (req.body.jumlah > sisa) throw new HttpError(400, `Cicilan melebihi sisa hutang ${sisa.toLocaleString('id-ID')}`);
      const pelanggan = await tx.pelanggan.findUnique({ where: { id: trx.pelangganId } });
      if (!pelanggan) throw new HttpError(404, 'Pelanggan tidak ditemukan');
      if (req.body.jumlah > pelanggan.hutang) throw new HttpError(400, 'Saldo hutang pelanggan tidak mencukupi');
      const shiftAktif = await tx.shiftKas.findFirst({ where: { userId: req.user.id, status: 'BUKA' } });
      if (req.body.metode === 'TUNAI' && !shiftAktif) {
        throw new HttpError(400, 'Buka shift kas terlebih dahulu sebelum menerima cicilan tunai');
      }
      const cicilan = await tx.cicilanHutang.create({
        data: { pelangganId: trx.pelangganId, transaksiId, jumlah: req.body.jumlah, metode: req.body.metode, shiftKasId: req.body.metode === 'TUNAI' ? shiftAktif.id : null, catatan: req.body.catatan || null, userId: req.user.id },
        include: { user: { select: { nama: true } } },
      });
      await tx.pelanggan.update({ where: { id: trx.pelangganId }, data: { hutang: { decrement: req.body.jumlah } } });
      return { cicilan, sisa: sisa - req.body.jumlah, pelangganId: trx.pelangganId };
    });
    await catatLog(req.user.id, 'BAYAR_CICILAN', 'CicilanHutang', hasil.cicilan.id, `${hasil.cicilan.jumlah} untuk transaksi #${transaksiId}`);
    res.status(201).json(hasil);
  }),
);

module.exports = router;
