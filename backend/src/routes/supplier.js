const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

const buatSchema = z.object({
  nama: z.string().trim().min(1, 'Nama supplier wajib diisi'),
  kontak: z.string().trim().nullable().optional(),
  telepon: z.string().trim().nullable().optional(),
  alamat: z.string().trim().nullable().optional(),
  catatan: z.string().trim().nullable().optional(),
});

const ubahSchema = buatSchema.partial().extend({
  aktif: z.boolean().optional(),
});

function parseId(param) {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'ID tidak valid');
  }
  return id;
}

function bersihkanKosong(data) {
  const hasil = { ...data };
  for (const field of ['kontak', 'telepon', 'alamat', 'catatan']) {
    if (hasil[field] === '') hasil[field] = null;
  }
  return hasil;
}

router.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = {};
    if (req.query.aktif === 'true') where.aktif = true;
    if (req.query.aktif === 'false') where.aktif = false;

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q) {
      where.OR = [
        { nama: { contains: q } },
        { kontak: { contains: q } },
        { telepon: { contains: q } },
      ];
    }

    const daftar = await prisma.supplier.findMany({
      where,
      orderBy: { nama: 'asc' },
    });
    res.json(daftar);
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const supplier = await prisma.supplier.findUnique({ where: { id } });
    if (!supplier) throw new HttpError(404, 'Supplier tidak ditemukan');
    res.json(supplier);
  }),
);

router.post(
  '/',
  izinkan('OWNER', 'ADMIN'),
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const data = bersihkanKosong(req.body);
    const supplier = await prisma.supplier.create({ data });
    await catatLog(req.user.id, 'CREATE_SUPPLIER', 'Supplier', supplier.id, supplier.nama);
    res.status(201).json(supplier);
  }),
);

router.put(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  validate(ubahSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.supplier.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Supplier tidak ditemukan');

    const data = bersihkanKosong(req.body);
    const supplier = await prisma.supplier.update({ where: { id }, data });
    await catatLog(req.user.id, 'UPDATE_SUPPLIER', 'Supplier', id, supplier.nama);
    res.json(supplier);
  }),
);

// Nonaktifkan (soft delete) agar riwayat stok masuk dari supplier tetap utuh
router.delete(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.supplier.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Supplier tidak ditemukan');

    await prisma.supplier.update({ where: { id }, data: { aktif: false } });
    await catatLog(req.user.id, 'DEACTIVATE_SUPPLIER', 'Supplier', id, target.nama);
    res.json({ pesan: 'Supplier dinonaktifkan' });
  }),
);

module.exports = router;