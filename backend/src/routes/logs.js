const router = require('express').Router();
const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const { wajibLogin, izinkan } = require('../middleware/auth');

router.get(
  '/',
  wajibLogin,
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const halaman = Math.max(1, Number(req.query.halaman) || 1);
    const perHalaman = Math.min(100, Number(req.query.perHalaman) || 25);
    const [total, data] = await Promise.all([
      prisma.activityLog.count(),
      prisma.activityLog.findMany({
        orderBy: { createdAt: 'desc' },
        skip: (halaman - 1) * perHalaman,
        take: perHalaman,
        include: { user: { select: { nama: true, username: true } } },
      }),
    ]);
    res.json({ total, halaman, perHalaman, data });
  }),
);

module.exports = router;
