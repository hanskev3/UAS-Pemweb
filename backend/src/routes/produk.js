const fs = require('fs');
const path = require('path');
const router = require('express').Router();
const multer = require('multer');
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');

router.use(wajibLogin);

// Konfigurasi upload foto ke folder backend/uploads
const uploadDir = path.join(__dirname, '../../uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase() || '.jpg';
    cb(null, `produk-${Date.now()}-${Math.round(Math.random() * 1e6)}${ext}`);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 2 * 1024 * 1024 }, // maksimal 2MB
  fileFilter: (_req, file, cb) => {
    const valid = ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype);
    if (!valid) return cb(new HttpError(400, 'Format foto harus JPG, PNG, atau WEBP'));
    cb(null, true);
  },
});

const varianSchema = z.object({
  nama: z.string().trim().min(1, 'Nama varian wajib diisi'),
  kode: z.string().trim().nullable().optional(),
  satuan: z.string().trim().min(1, 'Satuan varian wajib diisi'),
  konversi: z.number().positive('Konversi harus lebih dari 0').default(1),
  hargaModal: z.number().int().min(0).default(0),
  hargaJual: z.number().int().min(0),
  aktif: z.boolean().optional(),
});

const grosirSchema = z.object({
  minQty: z.number().int().min(2, 'Minimal qty grosir minimal 2'),
  harga: z.number().int().min(0),
});

const buatSchema = z.object({
  nama: z.string().trim().min(1, 'Nama produk wajib diisi'),
  kode: z.string().trim().nullable().optional(),
  kategoriId: z.number().int().positive().nullable().optional(),
  hargaModal: z.number().int().min(0).default(0),
  hargaJual: z.number().int().min(0),
  satuan: z.string().trim().min(1).default('pcs'),
  stok: z.number().int().min(0).default(0),
  stokMinimum: z.number().int().min(0).default(0),
  foto: z.string().trim().nullable().optional(),
  varian: z.array(varianSchema).optional(),
  hargaGrosir: z.array(grosirSchema).optional(),
});

const ubahSchema = z.object({
  nama: z.string().trim().min(1).optional(),
  kode: z.string().trim().nullable().optional(),
  kategoriId: z.number().int().positive().nullable().optional(),
  hargaModal: z.number().int().min(0).optional(),
  hargaJual: z.number().int().min(0).optional(),
  satuan: z.string().trim().min(1).optional(),
  stokMinimum: z.number().int().min(0).optional(),
  foto: z.string().trim().nullable().optional(),
  aktif: z.boolean().optional(),
  varian: z.array(varianSchema).optional(),
  hargaGrosir: z.array(grosirSchema).optional(),
});

const sertakanLengkap = {
  kategori: true,
  varian: { orderBy: { id: 'asc' } },
  hargaGrosir: { orderBy: { minQty: 'asc' } },
};

function parseId(param) {
  const id = Number(param);
  if (!Number.isInteger(id) || id <= 0) {
    throw new HttpError(400, 'ID tidak valid');
  }
  return id;
}

function kosongKeNull(val) {
  if (val === undefined) return undefined;
  if (val === null || val === '') return null;
  return val;
}

function cekDuplikatGrosir(daftar) {
  if (!daftar) return;
  const set = new Set();
  for (const g of daftar) {
    if (set.has(g.minQty)) {
      throw new HttpError(400, `Minimal qty grosir ${g.minQty} tidak boleh duplikat`);
    }
    set.add(g.minQty);
  }
}

// Daftar produk + filter pencarian, kategori, status aktif, & stok menipis
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const where = {};
    if (req.query.aktif === 'true') where.aktif = true;
    if (req.query.aktif === 'false') where.aktif = false;
    if (req.query.kategoriId) where.kategoriId = parseId(req.query.kategoriId);

    const q = typeof req.query.q === 'string' ? req.query.q.trim() : '';
    if (q) {
      where.OR = [
        { nama: { contains: q } },
        { kode: { contains: q } },
        { varian: { some: { kode: { contains: q } } } },
      ];
    }

    let daftar = await prisma.produk.findMany({
      where,
      include: sertakanLengkap,
      orderBy: { nama: 'asc' },
    });

    if (req.query.stokMenipis === 'true') {
      daftar = daftar.filter((p) => p.stok <= p.stokMinimum);
    }

    res.json(daftar);
  }),
);

// Endpoint peringatan stok menipis (untuk badge navigasi & halaman stok)
router.get(
  '/stok-menipis',
  asyncHandler(async (_req, res) => {
    const produkAktif = await prisma.produk.findMany({
      where: { aktif: true },
      include: { kategori: true },
      orderBy: { stok: 'asc' },
    });
    const menipis = produkAktif.filter((p) => p.stok <= p.stokMinimum);
    res.json({ jumlah: menipis.length, data: menipis });
  }),
);

// Upload foto produk -> mengembalikan URL path '/uploads/...'
router.post(
  '/upload-foto',
  izinkan('OWNER', 'ADMIN'),
  upload.single('foto'),
  asyncHandler(async (req, res) => {
    if (!req.file) throw new HttpError(400, 'File foto wajib diunggah');
    res.status(201).json({ foto: `/uploads/${req.file.filename}` });
  }),
);

// Detail 1 produk lengkap beserta 10 riwayat stok terakhir
router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const produk = await prisma.produk.findUnique({
      where: { id },
      include: {
        ...sertakanLengkap,
        promo: { where: { aktif: true } },
        pergerakanStok: {
          include: {
            supplier: { select: { id: true, nama: true } },
            user: { select: { id: true, nama: true } },
          },
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
      },
    });
    if (!produk) throw new HttpError(404, 'Produk tidak ditemukan');
    res.json(produk);
  }),
);

// Tambah produk baru (beserta varian, harga grosir, dan log stok awal jika stok > 0)
router.post(
  '/',
  izinkan('OWNER', 'ADMIN'),
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const { varian, hargaGrosir, ...isi } = req.body;
    const kode = kosongKeNull(isi.kode);
    const foto = kosongKeNull(isi.foto);

    cekDuplikatGrosir(hargaGrosir);

    if (kode) {
      const adaKode = await prisma.produk.findUnique({ where: { kode } });
      if (adaKode) throw new HttpError(409, 'Kode/barcode produk sudah dipakai');
    }

    if (isi.kategoriId) {
      const kat = await prisma.kategori.findUnique({ where: { id: isi.kategoriId } });
      if (!kat) throw new HttpError(404, 'Kategori tidak ditemukan');
    }

    const produk = await prisma.$transaction(async (tx) => {
      const baru = await tx.produk.create({
        data: {
          nama: isi.nama,
          kode,
          kategoriId: isi.kategoriId ?? null,
          hargaModal: isi.hargaModal,
          hargaJual: isi.hargaJual,
          satuan: isi.satuan,
          stok: isi.stok,
          stokMinimum: isi.stokMinimum,
          foto,
          varian: varian?.length
            ? {
                create: varian.map((v) => ({
                  nama: v.nama,
                  kode: kosongKeNull(v.kode) ?? null,
                  satuan: v.satuan,
                  konversi: v.konversi,
                  hargaModal: v.hargaModal,
                  hargaJual: v.hargaJual,
                  aktif: v.aktif ?? true,
                })),
              }
            : undefined,
          hargaGrosir: hargaGrosir?.length
            ? {
                create: hargaGrosir.map((g) => ({
                  minQty: g.minQty,
                  harga: g.harga,
                })),
              }
            : undefined,
        },
        include: sertakanLengkap,
      });

      if (baru.stok > 0) {
        await tx.pergerakanStok.create({
          data: {
            produkId: baru.id,
            tipe: 'MASUK',
            qty: baru.stok,
            stokSebelum: 0,
            stokSesudah: baru.stok,
            hargaBeli: baru.hargaModal,
            userId: req.user.id,
            catatan: 'Stok awal saat tambah produk',
          },
        });
      }

      return baru;
    });

    await catatLog(req.user.id, 'CREATE_PRODUK', 'Produk', produk.id, produk.nama);
    res.status(201).json(produk);
  }),
);

// Ubah data produk (stok diubah lewat menu/endpoint stok agar selalu tercatat)
router.put(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  validate(ubahSchema),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.produk.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Produk tidak ditemukan');

    const { varian, hargaGrosir, ...isi } = req.body;
    cekDuplikatGrosir(hargaGrosir);

    const data = { ...isi };
    if ('kode' in data) data.kode = kosongKeNull(data.kode);
    if ('foto' in data) data.foto = kosongKeNull(data.foto);

    if (data.kode) {
      const duplikat = await prisma.produk.findFirst({
        where: { kode: data.kode, NOT: { id } },
      });
      if (duplikat) throw new HttpError(409, 'Kode/barcode produk sudah dipakai');
    }

    if (data.kategoriId) {
      const kat = await prisma.kategori.findUnique({ where: { id: data.kategoriId } });
      if (!kat) throw new HttpError(404, 'Kategori tidak ditemukan');
    }

    const produk = await prisma.$transaction(async (tx) => {
      if (varian !== undefined) {
        await tx.produkVarian.deleteMany({ where: { produkId: id } });
        if (varian.length > 0) {
          await tx.produkVarian.createMany({
            data: varian.map((v) => ({
              produkId: id,
              nama: v.nama,
              kode: kosongKeNull(v.kode) ?? null,
              satuan: v.satuan,
              konversi: v.konversi,
              hargaModal: v.hargaModal,
              hargaJual: v.hargaJual,
              aktif: v.aktif ?? true,
            })),
          });
        }
      }

      if (hargaGrosir !== undefined) {
        await tx.hargaGrosir.deleteMany({ where: { produkId: id } });
        if (hargaGrosir.length > 0) {
          await tx.hargaGrosir.createMany({
            data: hargaGrosir.map((g) => ({
              produkId: id,
              minQty: g.minQty,
              harga: g.harga,
            })),
          });
        }
      }

      return tx.produk.update({
        where: { id },
        data,
        include: sertakanLengkap,
      });
    });

    await catatLog(req.user.id, 'UPDATE_PRODUK', 'Produk', id, produk.nama);
    res.json(produk);
  }),
);

// Soft delete produk agar riwayat transaksi dan stok tetap utuh
router.delete(
  '/:id',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const id = parseId(req.params.id);
    const target = await prisma.produk.findUnique({ where: { id } });
    if (!target) throw new HttpError(404, 'Produk tidak ditemukan');

    await prisma.produk.update({ where: { id }, data: { aktif: false } });
    await catatLog(req.user.id, 'DEACTIVATE_PRODUK', 'Produk', id, target.nama);
    res.json({ pesan: 'Produk dinonaktifkan' });
  }),
);

module.exports = router;