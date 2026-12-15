const router = require('express').Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { rateLimit } = require('express-rate-limit');
const { z } = require('zod');
const prisma = require('../config/prisma');
const env = require('../config/env');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

// Batasi percobaan login: 10x per 15 menit per IP
const limiterLogin = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { pesan: 'Terlalu banyak percobaan login, coba lagi nanti' },
});

const loginSchema = z.object({
  username: z.string().trim().min(1, 'wajib diisi'),
  password: z.string().min(1, 'wajib diisi'),
});

router.post(
  '/login',
  limiterLogin,
  validate(loginSchema),
  asyncHandler(async (req, res) => {
    const { username, password } = req.body;
    const user = await prisma.user.findUnique({ where: { username } });
    const cocok = user && user.aktif && (await bcrypt.compare(password, user.passwordHash));
    if (!cocok) throw new HttpError(401, 'Username atau password salah');

    const token = jwt.sign(
      { id: user.id, role: user.role, username: user.username },
      env.jwtSecret,
      {
        expiresIn: env.jwtExpiresIn,
      },
    );
    await catatLog(user.id, 'LOGIN', 'User', user.id);
    res.json({
      token,
      user: { id: user.id, nama: user.nama, username: user.username, role: user.role },
    });
  }),
);

router.get(
  '/me',
  wajibLogin,
  asyncHandler(async (req, res) => {
    const user = await prisma.user.findUnique({
      where: { id: req.user.id },
      select: { id: true, nama: true, username: true, role: true, aktif: true },
    });
    if (!user || !user.aktif) throw new HttpError(401, 'Akun tidak aktif');
    res.json(user);
  }),
);

module.exports = router;
