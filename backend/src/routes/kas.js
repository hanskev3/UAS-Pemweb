const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const admin = (req) => req.user.role === 'OWNER' || req.user.role === 'ADMIN';

const schema = z.object({
  tipe: z.enum(['MASUK', 'KELUAR']),
  jumlah: z.number().int().positive(),
  kategori: z.string().trim().min(1).max(80),
  keterangan: z.string().trim().max(250).nullable().optional(),
});

router.get('/', asyncHandler(async (req, res) => {
  const shift = await prisma.shiftKas.findFirst({ where: { userId: req.user.id, status: 'BUKA' }, select: { id: true } });
  let where = {};
  if (req.query.shiftId) {
    const shiftId = Number(req.query.shiftId);
    const target = await prisma.shiftKas.findUnique({ where: { id: shiftId } });
    if (!target) throw new HttpError(404, 'Shift tidak ditemukan');
    if (req.user.role === 'KASIR' && target.userId !== req.user.id) throw new HttpError(403, 'Akses shift ditolak');
    where.shiftId = shiftId;
  } else if (shift) where.shiftId = shift.id;
  else where.userId = req.user.id;
  const data = await prisma.mutasiKas.findMany({ where, include: { user: { select: { nama: true } }, shift: { select: { id: true, status: true, dibukaAt: true } } }, orderBy: { createdAt: 'desc' }, take: 200 });
  res.json({ shiftAktifId: shift?.id || null, data });
}));

router.post('/', validate(schema), asyncHandler(async (req, res) => {
  const shift = await prisma.shiftKas.findFirst({ where: { userId: req.user.id, status: 'BUKA' } });
  if (!shift) throw new HttpError(400, 'Buka shift kas terlebih dahulu sebelum mencatat kas masuk atau keluar');
  const mutasi = await prisma.mutasiKas.create({
    data: { shiftId: shift.id, userId: req.user.id, ...req.body, keterangan: req.body.keterangan || null },
    include: { user: { select: { nama: true } } },
  });
  await catatLog(req.user.id, req.body.tipe === 'MASUK' ? 'KAS_MASUK' : 'KAS_KELUAR', 'MutasiKas', mutasi.id, `${mutasi.kategori}: ${mutasi.jumlah}`);
  res.status(201).json(mutasi);
}));


// Mutasi hanya boleh dihapus ketika shift terkait masih terbuka.
// Catatan pada shift yang sudah direkonsiliasi dikunci agar laporan tidak berubah diam-diam.
router.delete('/:id', asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Mutasi kas tidak ditemukan');

  const mutasi = await prisma.$transaction(async (tx) => {
    const data = await tx.mutasiKas.findUnique({
      where: { id },
      include: { shift: { select: { id: true, status: true, userId: true } } },
    });

    if (!data) throw new HttpError(404, 'Mutasi kas tidak ditemukan');
    if (data.shift.status !== 'BUKA') {
      throw new HttpError(409, 'Mutasi pada shift yang sudah ditutup tidak dapat dihapus agar hasil rekonsiliasi tetap konsisten.');
    }

    const bolehKelola = admin(req);
    const milikPengguna = data.shift.userId === req.user.id && data.userId === req.user.id;
    if (!bolehKelola && !milikPengguna) {
      throw new HttpError(403, 'Anda tidak memiliki akses untuk menghapus mutasi kas ini');
    }

    await tx.mutasiKas.delete({ where: { id } });
    return data;
  });

  await catatLog(
    req.user.id,
    'HAPUS_MUTASI_KAS',
    'MutasiKas',
    id,
    `${mutasi.tipe} ${mutasi.kategori} Rp${mutasi.jumlah}; shift #${mutasi.shiftId}; ${mutasi.keterangan || 'tanpa keterangan'}`,
  );
  res.json({ pesan: 'Mutasi kas berhasil dihapus', id });
}));

module.exports = router;
