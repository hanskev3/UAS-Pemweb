const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

const schema = z.object({
  namaToko: z.string().trim().min(1).optional(),
  alamat: z.string().trim().optional(),
  telepon: z.string().trim().nullable().optional(),
  pajakPersen: z.number().min(0).max(100).optional(),
  serviceCharge: z.number().min(0).max(100).optional(),
  footerStruk: z.string().trim().optional(),
  ukuranPrinter: z.union([z.literal(58), z.literal(80)]).optional(),
});

// Semua user login boleh membaca (kasir butuh pajak dan footer untuk struk)
router.get(
  '/',
  wajibLogin,
  asyncHandler(async (_req, res) => {
    const setting = await prisma.storeSetting.upsert({ where: { id: 1 }, update: {}, create: {} });
    res.json(setting);
  }),
);

router.put(
  '/',
  wajibLogin,
  izinkan('OWNER', 'ADMIN'),
  validate(schema),
  asyncHandler(async (req, res) => {
    const setting = await prisma.storeSetting.upsert({
      where: { id: 1 },
      update: req.body,
      create: req.body,
    });
    await catatLog(
      req.user.id,
      'UPDATE_SETTING',
      'StoreSetting',
      1,
      Object.keys(req.body).join(', '),
    );
    res.json(setting);
  }),
);

module.exports = router;
