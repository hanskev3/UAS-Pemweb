const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const kategoriSchema = z.object({
  nama: z.string().trim().min(1, 'Nama kategori wajib diisi'),
});

function parseId(param) {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'ID tidak valid');
  }
  return id;
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    const daftar = await prisma.kategori.findMany({
      include: { _count: { select: { produk: true } } },
      orderBy: { nama: 'asc' },
    });
    res.json(daftar);
  }),
);

router.post(
  '/',
  izinkan('OWNER', 'ADMIN'),
  validate(kategoriSchema),
  asyncHandler(async (req, res) => {
    const { nama } = req.body;
    const ada = await prisma.kategori.findUnique({ where: { nama } });
    if (ada) throw new HttpError(409, 'Nama kategori sudah ada');

    const kategori = await prisma.kategori.create({ data: { nama } });
    await catatLog(req.user.id, 'CREATE_KATEGORI', 'Kategori', kategori.id, kategori.nama);
    res.status(201).json(kategori);
  }),
);

router.put(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  validate(kategoriSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const { nama } = req.body;

    const target = await prisma.kategori.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Kategori tidak ditemukan');

    const duplikat = await prisma.kategori.findFirst({ where: { nama, NOT: { id } } });
    if (duplikat) throw new HttpError(409, 'Nama kategori sudah dipakai');

    const kategori = await prisma.kategori.update({ where: { id }, data: { nama } });
    await catatLog(req.user.id, 'UPDATE_KATEGORI', 'Kategori', id, `${target.nama} -> ${nama}`);
    res.json(kategori);
  }),
);

router.delete(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.kategori.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Kategori tidak ditemukan');

    const dipakai = await prisma.produk.count({ where: { kategoriId: id } });
    if (dipakai > 0) {
      throw new HttpError(400, `Kategori masih dipakai oleh ${dipakai} produk`);
    }

    await prisma.kategori.delete({ where: { id } });
    await catatLog(req.user.id, 'DELETE_KATEGORI', 'Kategori', id, target.nama);
    res.json({ pesan: 'Kategori dihapus' });
  }),
);

module.exports = router;