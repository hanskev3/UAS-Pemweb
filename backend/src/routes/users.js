const router = require('express').Router();
const bcrypt = require('bcryptjs');
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

const ROLES = ['OWNER', 'ADMIN', 'KASIR'];
const pilih = { id: true, nama: true, username: true, role: true, aktif: true, createdAt: true };

router.use(wajibLogin, izinkan('OWNER', 'ADMIN'));

const buatSchema = z.object({
  nama: z.string().trim().min(1),
  username: z
    .string()
    .trim()
    .min(3)
    .regex(/^[a-zA-Z0-9_.]+$/, 'hanya huruf, angka, _ dan .'),
  password: z.string().min(6, 'minimal 6 karakter'),
  role: z.enum(ROLES),
});

const ubahSchema = z.object({
  nama: z.string().trim().min(1).optional(),
  password: z.string().min(6, 'minimal 6 karakter').optional(),
  role: z.enum(ROLES).optional(),
  aktif: z.boolean().optional(),
});

// Admin tidak boleh membuat atau mengubah akun OWNER
function cekHakRole(pelaku, roleTarget) {
  if (roleTarget === 'OWNER' && pelaku.role !== 'OWNER') {
    throw new HttpError(403, 'Hanya owner yang boleh mengelola akun owner');
  }
}

router.get(
  '/',
  asyncHandler(async (_req, res) => {
    res.json(await prisma.user.findMany({ select: pilih, orderBy: { id: 'asc' } }));
  }),
);

router.post(
  '/',
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const { nama, username, password, role } = req.body;
    cekHakRole(req.user, role);
    if (await prisma.user.findUnique({ where: { username } })) {
      throw new HttpError(409, 'Username sudah dipakai');
    }
    const user = await prisma.user.create({
      data: { nama, username, role, passwordHash: await bcrypt.hash(password, 10) },
      select: pilih,
    });
    await catatLog(req.user.id, 'CREATE_USER', 'User', user.id, `${username} (${role})`);
    res.status(201).json(user);
  }),
);

router.put(
  '/:id',
  validate(ubahSchema),
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'User tidak ditemukan');
    cekHakRole(req.user, target.role);
    if (req.body.role) cekHakRole(req.user, req.body.role);
    if (
      id === req.user.id &&
      (req.body.aktif === false || (req.body.role && req.body.role !== target.role))
    ) {
      throw new HttpError(400, 'Anda tidak bisa menonaktifkan atau mengubah role akun sendiri');
    }

    const { password, ...sisa } = req.body;
    const data = { ...sisa };
    if (password) data.passwordHash = await bcrypt.hash(password, 10);

    const user = await prisma.user.update({ where: { id }, data, select: pilih });
    await catatLog(req.user.id, 'UPDATE_USER', 'User', id, Object.keys(req.body).join(', '));
    res.json(user);
  }),
);

// Tidak ada hapus permanen: akun dinonaktifkan agar riwayat transaksi tetap utuh
router.delete(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = Number(req.params.id);
    if (id === req.user.id) throw new HttpError(400, 'Anda tidak bisa menonaktifkan akun sendiri');
    const target = await prisma.user.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'User tidak ditemukan');
    cekHakRole(req.user, target.role);
    await prisma.user.update({ where: { id }, data: { aktif: false } });
    await catatLog(req.user.id, 'DEACTIVATE_USER', 'User', id, target.username);
    res.json({ pesan: 'User dinonaktifkan' });
  }),
);

module.exports = router;
