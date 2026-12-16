const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const bukaSchema = z.object({ kasAwal: z.number().int().min(0) });
const tutupSchema = z.object({ kasAktual: z.number().int().min(0), catatan: z.string().trim().max(300).nullable().optional() });
const admin = (req) => req.user.role === 'OWNER' || req.user.role === 'ADMIN';

async function hitungShift(shift) {
  const penjualanTunai = shift.transaksi.reduce((n, trx) => n + trx.pembayaran.filter((p) => p.metode === 'TUNAI').reduce((a, p) => a + p.jumlah, 0), 0);
  const returTunai = shift.transaksi.reduce((n, trx) => n + trx.retur.reduce((a, r) => a + r.refund, 0), 0);
  const cicilanTunai = (shift.cicilan || []).reduce((n, c) => n + c.jumlah, 0);
  const kasMasuk = shift.mutasi.filter((m) => m.tipe === 'MASUK').reduce((n, m) => n + m.jumlah, 0);
  const kasKeluar = shift.mutasi.filter((m) => m.tipe === 'KELUAR').reduce((n, m) => n + m.jumlah, 0);
  const kasSeharusnya = shift.kasAwal + penjualanTunai + cicilanTunai - returTunai + kasMasuk - kasKeluar;
  return { ...shift, perhitungan: { kasAwal: shift.kasAwal, penjualanTunai, cicilanTunai, returTunai, kasMasuk, kasKeluar, kasSeharusnya } };
}

const includeShift = {
  user: { select: { id: true, nama: true, username: true } },
  mutasi: { orderBy: { createdAt: 'desc' }, include: { user: { select: { nama: true } } } },
  transaksi: { where: { status: 'SELESAI' }, include: { pembayaran: true, retur: { select: { refund: true } } } },
  cicilan: { where: { metode: 'TUNAI' } },
  _count: { select: { transaksi: true, mutasi: true, cicilan: true } },
};

router.get('/aktif', asyncHandler(async (req, res) => {
  const shift = await prisma.shiftKas.findFirst({ where: { userId: req.user.id, status: 'BUKA' }, include: includeShift });
  res.json(shift ? await hitungShift(shift) : null);
}));

router.get('/', asyncHandler(async (req, res) => {
  const where = admin(req) ? {} : { userId: req.user.id };
  const data = await prisma.shiftKas.findMany({ where, include: includeShift, orderBy: { dibukaAt: 'desc' }, take: 100 });
  res.json(await Promise.all(data.map(hitungShift)));
}));

router.post('/buka', validate(bukaSchema), asyncHandler(async (req, res) => {
  const aktif = await prisma.shiftKas.findFirst({ where: { userId: req.user.id, status: 'BUKA' } });
  if (aktif) throw new HttpError(409, 'Masih ada shift yang belum ditutup');
  const shift = await prisma.shiftKas.create({ data: { userId: req.user.id, kasAwal: req.body.kasAwal }, include: { user: { select: { id: true, nama: true } } } });
  await catatLog(req.user.id, 'BUKA_SHIFT', 'ShiftKas', shift.id, `Kas awal ${shift.kasAwal}`);
  res.status(201).json(shift);
}));

router.post('/:id/tutup', validate(tutupSchema), asyncHandler(async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Shift tidak ditemukan');
  const awal = await prisma.shiftKas.findUnique({ where: { id } });
  if (!awal) throw new HttpError(404, 'Shift tidak ditemukan');
  if (!admin(req) && awal.userId !== req.user.id) throw new HttpError(403, 'Anda tidak boleh menutup shift kasir lain');
  if (awal.status !== 'BUKA') throw new HttpError(400, 'Shift ini sudah ditutup');
  const detail = await prisma.shiftKas.findUnique({ where: { id }, include: includeShift });
  const hasilHitung = await hitungShift(detail);
  const shift = await prisma.shiftKas.update({
    where: { id },
    data: {
      status: 'TUTUP', ditutupAt: new Date(), kasSeharusnya: hasilHitung.perhitungan.kasSeharusnya,
      kasAktual: req.body.kasAktual, selisih: req.body.kasAktual - hasilHitung.perhitungan.kasSeharusnya,
      catatan: req.body.catatan || null,
    },
  });
  await catatLog(req.user.id, 'TUTUP_SHIFT', 'ShiftKas', id, `Kas seharusnya ${shift.kasSeharusnya}; aktual ${shift.kasAktual}; selisih ${shift.selisih}`);
  res.json({ ...shift, perhitungan: hasilHitung.perhitungan });
}));


// Hapus hanya shift yang sudah ditutup dan benar-benar tidak memiliki catatan keuangan.
// OWNER/ADMIN diperlukan karena penghapusan menghilangkan satu baris riwayat shift.
router.delete('/:id', asyncHandler(async (req, res) => {
  if (!admin(req)) throw new HttpError(403, 'Hanya OWNER atau ADMIN yang boleh menghapus riwayat shift');

  const id = Number(req.params.id);
  if (!Number.isInteger(id) || id <= 0) throw new HttpError(404, 'Shift tidak ditemukan');

  const shift = await prisma.$transaction(async (tx) => {
    const data = await tx.shiftKas.findUnique({
      where: { id },
      include: {
        _count: { select: { transaksi: true, mutasi: true, cicilan: true } },
      },
    });

    if (!data) throw new HttpError(404, 'Shift tidak ditemukan');
    if (data.status !== 'TUTUP') {
      throw new HttpError(409, 'Shift yang masih terbuka tidak dapat dihapus. Tutup shift terlebih dahulu.');
    }

    const { transaksi, mutasi, cicilan } = data._count;
    if (transaksi > 0 || mutasi > 0 || cicilan > 0) {
      throw new HttpError(
        409,
        `Riwayat shift tidak dapat dihapus karena masih memiliki ${transaksi} transaksi, ${cicilan} cicilan, dan ${mutasi} mutasi kas.`,
      );
    }

    await tx.shiftKas.delete({ where: { id } });
    return data;
  });

  await catatLog(
    req.user.id,
    'HAPUS_SHIFT_KAS',
    'ShiftKas',
    id,
    `Shift kosong dihapus; pemilik userId ${shift.userId}; kas awal ${shift.kasAwal}; kas aktual ${shift.kasAktual ?? '-'}; selisih ${shift.selisih ?? '-'}`,
  );
  res.json({ pesan: 'Riwayat shift kosong berhasil dihapus', id });
}));

module.exports = router;
