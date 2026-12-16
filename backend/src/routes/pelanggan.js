const router = require('express').Router();
const crypto = require('crypto');
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const buatSchema = z.object({
  nama: z.string().trim().min(1, 'Nama pelanggan wajib diisi').max(120),
  telepon: z.string().trim().max(40).nullable().optional(),
  alamat: z.string().trim().max(300).nullable().optional(),
  isMember: z.boolean().optional(),
});
const ubahSchema = buatSchema.partial().extend({ aktif: z.boolean().optional() });
const voucherSchema = z.object({
  nama: z.string().trim().min(1).max(100),
  nilai: z.number().int().min(0),
  berlakuSampai: z.string().refine((v) => !Number.isNaN(Date.parse(v)), 'tanggal tidak valid').nullable().optional(),
});

async function kodeMember() {
  for (let i = 0; i < 5; i += 1) {
    const kode = `MBR-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    if (!(await prisma.pelanggan.findUnique({ where: { kodeMember: kode } }))) return kode;
  }
  throw new HttpError(500, 'Gagal membuat kode member, coba lagi');
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const q = String(req.query.q || '').trim();
    const where = {};
    if (req.query.aktif !== 'semua') where.aktif = req.query.aktif === 'false' ? false : true;
    if (q) where.OR = [{ nama: { contains: q } }, { telepon: { contains: q } }, { kodeMember: { contains: q } }];
    const data = await prisma.pelanggan.findMany({
      where,
      select: {
        id: true, nama: true, telepon: true, alamat: true, hutang: true, isMember: true,
        poin: true, kodeMember: true, aktif: true, createdAt: true,
        _count: { select: { transaksi: true } },
      },
      orderBy: { nama: 'asc' },
    });
    res.json(data);
  }),
);

router.post(
  '/',
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const data = { ...req.body, telepon: req.body.telepon || null, alamat: req.body.alamat || null };
    if (data.isMember) data.kodeMember = await kodeMember();
    const pelanggan = await prisma.pelanggan.create({ data });
    await catatLog(req.user.id, 'CREATE_PELANGGAN', 'Pelanggan', pelanggan.id, pelanggan.nama);
    res.status(201).json(pelanggan);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    const pelanggan = await prisma.pelanggan.findUnique({
      where: { id },
      include: {
        transaksi: {
          orderBy: { createdAt: 'desc' }, take: 50,
          include: { item: true, pembayaran: true, cicilan: { orderBy: { createdAt: 'desc' } }, retur: { select: { total: true, potongHutang: true } } },
        },
        voucher: { orderBy: { createdAt: 'desc' } },
        _count: { select: { transaksi: true, cicilan: true } },
      },
    });
    if (!pelanggan) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    res.json(pelanggan);
  }),
);

router.put(
  '/:id',
  validate(ubahSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const lama = await prisma.pelanggan.findUnique({ where: { id } });
    if (!lama) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    const data = { ...req.body };
    if (data.telepon !== undefined) data.telepon = data.telepon || null;
    if (data.alamat !== undefined) data.alamat = data.alamat || null;
    if (data.isMember === true && !lama.isMember) data.kodeMember = await kodeMember();
    if (data.isMember === false) data.kodeMember = null;
    const hasil = await prisma.pelanggan.update({ where: { id }, data });
    await catatLog(req.user.id, 'UPDATE_PELANGGAN', 'Pelanggan', id, Object.keys(req.body).join(', '));
    res.json(hasil);
  }),
);

// Hapus permanen hanya untuk pelanggan yang benar-benar belum memiliki catatan keuangan.
// Voucher pelanggan akan ikut terhapus melalui relasi onDelete: Cascade.
router.delete(
  '/:id/permanen',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Pelanggan tidak ditemukan');

    const pelanggan = await prisma.$transaction(async (tx) => {
      const data = await tx.pelanggan.findUnique({
        where: { id },
        select: {
          id: true,
          nama: true,
          hutang: true,
          _count: { select: { transaksi: true, cicilan: true } },
        },
      });

      if (!data) throw new HttpError(404, 'Pelanggan tidak ditemukan');

      const punyaRiwayat = data._count.transaksi > 0 || data._count.cicilan > 0;
      const punyaSaldo = data.hutang !== 0;
      if (punyaRiwayat || punyaSaldo) {
        throw new HttpError(409, 'Pelanggan tidak dapat dihapus permanen karena masih memiliki riwayat transaksi, cicilan, atau saldo hutang. Gunakan fitur Arsipkan agar catatan keuangan tetap tersimpan.');
      }

      return tx.pelanggan.delete({ where: { id } });
    });

    await catatLog(req.user.id, 'DELETE_PELANGGAN_PERMANEN', 'Pelanggan', id, pelanggan.nama);
    res.json({ pesan: 'Pelanggan berhasil dihapus permanen', id });
  }),
);

// Pelanggan diarsipkan, bukan dihapus permanen, agar riwayat dan saldo tetap utuh.
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const pelanggan = await prisma.pelanggan.findUnique({ where: { id } });
    if (!pelanggan) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    const hasil = await prisma.pelanggan.update({ where: { id }, data: { aktif: false } });
    await catatLog(req.user.id, 'ARSIP_PELANGGAN', 'Pelanggan', id, pelanggan.nama);
    res.json(hasil);
  }),
);

router.post(
  '/:id/voucher',
  validate(voucherSchema),
  asyncHandler(async (req, res) => {
    const pelangganId = Number(req.params.id);
    const pelanggan = await prisma.pelanggan.findUnique({ where: { id: pelangganId } });
    if (!pelanggan) throw new HttpError(404, 'Pelanggan tidak ditemukan');
    const kode = `VCH-${Date.now().toString(36).toUpperCase()}-${crypto.randomBytes(2).toString('hex').toUpperCase()}`;
    const voucher = await prisma.voucher.create({
      data: {
        pelangganId, kode, nama: req.body.nama, nilai: req.body.nilai,
        berlakuSampai: req.body.berlakuSampai ? new Date(req.body.berlakuSampai) : null,
      },
    });
    await catatLog(req.user.id, 'CREATE_VOUCHER', 'Voucher', voucher.id, `${kode} untuk ${pelanggan.nama}`);
    res.status(201).json(voucher);
  }),
);

router.put(
  '/:id/voucher/:voucherId',
  asyncHandler(async (req, res) => {
    const pelangganId = Number(req.params.id);
    const voucherId = Number(req.params.voucherId);
    const status = String(req.body.status || '').toUpperCase();
    if (!['AKTIF', 'DIGUNAKAN', 'KADALUARSA'].includes(status)) throw new HttpError(400, 'Status voucher tidak valid');
    const hasil = await prisma.voucher.updateMany({ where: { id: voucherId, pelangganId }, data: { status } });
    if (!hasil.count) throw new HttpError(404, 'Voucher tidak ditemukan');
    res.json(await prisma.voucher.findUnique({ where: { id: voucherId } }));
  }),
);

module.exports = router;
