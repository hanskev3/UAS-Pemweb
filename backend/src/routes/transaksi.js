const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { catatLog } = require('../utils/log');
const { kurangiStok, kembalikanStok } = require('../utils/stok');
const { hargaSatuan } = require('../utils/harga');
const {
  METODE,
  rp,
  formatNomor,
  kunciTanggal,
  hitungTransaksi,
  validasiPembayaran,
  hitungRetur,
  pisahRefund,
} = require('../utils/hitung');

router.use(wajibLogin);

const detail = {
  item: { orderBy: { id: 'asc' } },
  pembayaran: true,
  kasir: { select: { id: true, nama: true } },
  pelanggan: { select: { id: true, nama: true, telepon: true, hutang: true } },
  retur: { include: { item: true }, orderBy: { id: 'asc' } },
};

const buatSchema = z.object({
  clientId: z.string().trim().min(8).max(64).optional(),
  pelangganId: z.number().int().positive().nullable().optional(),
  parkirId: z.number().int().positive().optional(),
  items: z
    .array(
      z.object({
        produkId: z.number().int().positive(),
        qty: z.number().int().positive().max(100000),
        diskon: z.number().int().min(0).default(0),
      }),
    )
    .min(1, 'Keranjang kosong')
    .max(200),
  diskon: z.number().int().min(0).default(0),
  pembayaran: z
    .array(z.object({ metode: z.enum(METODE), jumlah: z.number().int().positive() }))
    .min(1, 'Belum ada pembayaran'),
  jatuhTempo: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), 'tanggal tidak valid')
    .nullable()
    .optional(),
  catatan: z.string().trim().max(200).nullable().optional(),
});

const batalSchema = z.object({ alasan: z.string().trim().min(3, 'Alasan minimal 3 karakter') });

const returSchema = z.object({
  items: z
    .array(
      z.object({ transaksiItemId: z.number().int().positive(), qty: z.number().int().positive() }),
    )
    .min(1, 'Pilih barang yang diretur'),
  alasan: z.string().trim().max(200).nullable().optional(),
});

const idDari = (req) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) throw new HttpError(404, 'Transaksi tidak ditemukan');
  return id;
};

// Kasir hanya boleh mengakses transaksinya sendiri
function cekAkses(req, trx) {
  if (req.user.role === 'KASIR' && trx.kasirId !== req.user.id) {
    throw new HttpError(403, 'Transaksi ini dibuat oleh kasir lain');
  }
}

// ---------- Buat transaksi ----------
router.post(
  '/',
  validate(buatSchema),
  asyncHandler(async (req, res) => {
    const b = req.body;

    // Pengiriman ulang dari perangkat (offline sync / klik ganda) mengembalikan transaksi yang sama
    if (b.clientId) {
      const ada = await prisma.transaksi.findUnique({
        where: { clientId: b.clientId },
        include: detail,
      });
      if (ada) return res.json(ada);
    }

    let trx;
    try {
      trx = await prisma.$transaction(
        async (tx) => {
          const setting = await tx.storeSetting.upsert({
            where: { id: 1 },
            update: {},
            create: {},
          });

          const ids = [...new Set(b.items.map((i) => i.produkId))];
          const peta = new Map(
            (await tx.produk.findMany({ where: { id: { in: ids } } })).map((p) => [p.id, p]),
          );
          for (const id of ids) {
            const p = peta.get(id);
            if (!p) throw new HttpError(400, `Produk #${id} tidak ditemukan`);
            if (!p.aktif) throw new HttpError(400, `${p.nama} sudah tidak dijual`);
          }

          let pelanggan = null;
          if (b.pelangganId) {
            pelanggan = await tx.pelanggan.findUnique({ where: { id: b.pelangganId } });
            if (!pelanggan) throw new HttpError(400, 'Pelanggan tidak ditemukan');
          }

          // Harga selalu dari database, bukan dari klien
          const hit = hitungTransaksi({
            items: b.items.map((i) => {
              const p = peta.get(i.produkId);
              return {
                produkId: p.id,
                nama: p.nama,
                harga: hargaSatuan(p, i.qty),
                qty: i.qty,
                diskon: i.diskon,
              };
            }),
            diskon: b.diskon,
            pajakPersen: setting.pajakPersen,
            serviceChargePersen: setting.serviceCharge,
          });
          const bayar = validasiPembayaran({
            total: hit.total,
            pembayaran: b.pembayaran,
            adaPelanggan: Boolean(pelanggan),
          });

          const awalan = `INV-${kunciTanggal()}-`;
          const urutan = await tx.transaksi.count({ where: { noStruk: { startsWith: awalan } } });
          const noStruk = formatNomor('INV', new Date(), urutan + 1);

          const dibuat = await tx.transaksi.create({
            data: {
              noStruk,
              clientId: b.clientId ?? null,
              kasirId: req.user.id,
              pelangganId: pelanggan?.id ?? null,
              subtotal: hit.subtotal,
              diskon: hit.diskon,
              serviceCharge: hit.serviceCharge,
              pajak: hit.pajak,
              total: hit.total,
              metode: bayar.metode,
              dibayar: bayar.dibayar,
              kembalian: bayar.kembalian,
              hutang: bayar.hutang,
              jatuhTempo: bayar.hutang > 0 && b.jatuhTempo ? new Date(b.jatuhTempo) : null,
              catatan: b.catatan ?? null,
              item: {
                create: hit.baris.map((r) => ({
                  produkId: r.produkId,
                  nama: r.nama,
                  harga: r.harga,
                  qty: r.qty,
                  diskon: r.diskon,
                  subtotal: r.subtotal,
                })),
              },
              pembayaran: { create: bayar.rincian },
            },
            include: detail,
          });

          for (const r of hit.baris) {
            await kurangiStok(tx, {
              produkId: r.produkId,
              nama: r.nama,
              qty: r.qty,
              jenis: 'PENJUALAN',
              ref: noStruk,
            });
          }
          if (bayar.hutang > 0) {
            await tx.pelanggan.update({
              where: { id: pelanggan.id },
              data: { hutang: { increment: bayar.hutang } },
            });
          }
          if (b.parkirId) {
            await tx.parkir.deleteMany({ where: { id: b.parkirId, kasirId: req.user.id } });
          }
          return dibuat;
        },
        { timeout: 15000 },
      );
    } catch (err) {
      // Dua permintaan dengan clientId sama bersamaan: kembalikan yang sudah tersimpan
      if (err.code === 'P2002' && b.clientId) {
        const ada = await prisma.transaksi.findUnique({
          where: { clientId: b.clientId },
          include: detail,
        });
        if (ada) return res.json(ada);
      }
      throw err;
    }

    await catatLog(
      req.user.id,
      'CREATE_TRANSAKSI',
      'Transaksi',
      trx.id,
      `${trx.noStruk} ${rp(trx.total)}`,
    );
    res.status(201).json(trx);
  }),
);

// ---------- Riwayat ----------
router.get(
  '/',
  asyncHandler(async (req, res) => {
    const { status, dari, sampai, q } = req.query;
    const tgl = /^\d{4}-\d{2}-\d{2}$/;
    const where = {};
    if (req.user.role === 'KASIR') where.kasirId = req.user.id;
    if (status === 'SELESAI' || status === 'BATAL') where.status = status;
    if (tgl.test(dari || '') || tgl.test(sampai || '')) {
      where.createdAt = {};
      if (tgl.test(dari || '')) where.createdAt.gte = new Date(`${dari}T00:00:00+07:00`);
      if (tgl.test(sampai || '')) where.createdAt.lte = new Date(`${sampai}T23:59:59.999+07:00`);
    }
    const cari = String(q || '').trim();
    if (cari) {
      where.OR = [{ noStruk: { contains: cari } }, { pelanggan: { nama: { contains: cari } } }];
    }
    const limit = Math.min(Math.max(Number(req.query.limit) || 50, 1), 200);
    const halaman = Math.max(Number(req.query.halaman) || 1, 1);

    const [data, total] = await Promise.all([
      prisma.transaksi.findMany({
        where,
        include: {
          kasir: { select: { id: true, nama: true } },
          pelanggan: { select: { id: true, nama: true } },
          retur: { select: { total: true } },
        },
        orderBy: { id: 'desc' },
        take: limit,
        skip: (halaman - 1) * limit,
      }),
      prisma.transaksi.count({ where }),
    ]);
    res.json({ data, total });
  }),
);

router.get(
  '/:id',
  asyncHandler(async (req, res) => {
    const trx = await prisma.transaksi.findUnique({ where: { id: idDari(req) }, include: detail });
    if (!trx) throw new HttpError(404, 'Transaksi tidak ditemukan');
    cekAkses(req, trx);
    res.json(trx);
  }),
);

// ---------- Batalkan (void) ----------
router.post(
  '/:id/batal',
  izinkan('OWNER', 'ADMIN'),
  validate(batalSchema),
  asyncHandler(async (req, res) => {
    const id = idDari(req);
    const hasil = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({ where: { id }, include: { item: true } });
      if (!trx) throw new HttpError(404, 'Transaksi tidak ditemukan');
      if (trx.status === 'BATAL') throw new HttpError(400, 'Transaksi sudah dibatalkan');
      const adaRetur = await tx.retur.count({ where: { transaksiId: id } });
      if (adaRetur > 0) {
        throw new HttpError(400, 'Transaksi sudah pernah diretur dan tidak bisa dibatalkan');
      }

      for (const it of trx.item) {
        await kembalikanStok(tx, {
          produkId: it.produkId,
          qty: it.qty,
          jenis: 'BATAL',
          ref: trx.noStruk,
        });
      }
      if (trx.hutang > 0 && trx.pelangganId) {
        const p = await tx.pelanggan.findUnique({ where: { id: trx.pelangganId } });
        const kurang = Math.min(trx.hutang, p ? p.hutang : 0);
        if (kurang > 0) {
          await tx.pelanggan.update({
            where: { id: p.id },
            data: { hutang: { decrement: kurang } },
          });
        }
      }
      return tx.transaksi.update({
        where: { id },
        data: {
          status: 'BATAL',
          alasanBatal: req.body.alasan,
          dibatalkanAt: new Date(),
          dibatalkanOleh: req.user.id,
        },
        include: detail,
      });
    });
    await catatLog(
      req.user.id,
      'BATAL_TRANSAKSI',
      'Transaksi',
      id,
      `${hasil.noStruk}: ${req.body.alasan}`,
    );
    res.json(hasil);
  }),
);

// ---------- Retur / refund ----------
router.post(
  '/:id/retur',
  validate(returSchema),
  asyncHandler(async (req, res) => {
    const id = idDari(req);
    const hasil = await prisma.$transaction(async (tx) => {
      const trx = await tx.transaksi.findUnique({
        where: { id },
        include: { item: true, retur: { include: { item: true } } },
      });
      if (!trx) throw new HttpError(404, 'Transaksi tidak ditemukan');
      cekAkses(req, trx);
      if (trx.status !== 'SELESAI') throw new HttpError(400, 'Transaksi sudah dibatalkan');

      const sudah = {};
      for (const r of trx.retur) {
        for (const i of r.item) {
          const s = (sudah[i.transaksiItemId] ||= { qty: 0, nilai: 0 });
          s.qty += i.qty;
          s.nilai += i.nilai;
        }
      }
      const totalSudahRetur = trx.retur.reduce((a, r) => a + r.total, 0);
      const { baris, total } = hitungRetur({
        transaksi: trx,
        itemRetur: req.body.items,
        sudah,
        totalSudahRetur,
      });

      const sisaHutangTransaksi = trx.hutang - trx.retur.reduce((a, r) => a + r.potongHutang, 0);
      const pelanggan = trx.pelangganId
        ? await tx.pelanggan.findUnique({ where: { id: trx.pelangganId } })
        : null;
      const { potongHutang, refund } = pisahRefund({
        total,
        sisaHutangTransaksi,
        hutangPelanggan: pelanggan ? pelanggan.hutang : 0,
      });

      const awalan = `RTR-${kunciTanggal()}-`;
      const urutan = await tx.retur.count({ where: { noRetur: { startsWith: awalan } } });
      const noRetur = formatNomor('RTR', new Date(), urutan + 1);

      const retur = await tx.retur.create({
        data: {
          noRetur,
          transaksiId: id,
          kasirId: req.user.id,
          total,
          potongHutang,
          refund,
          alasan: req.body.alasan ?? null,
          item: {
            create: baris.map((r) => ({
              transaksiItemId: r.item.id,
              produkId: r.item.produkId,
              nama: r.item.nama,
              qty: r.qty,
              nilai: r.nilai,
            })),
          },
        },
        include: { item: true },
      });

      for (const r of baris) {
        await kembalikanStok(tx, {
          produkId: r.item.produkId,
          qty: r.qty,
          jenis: 'RETUR',
          ref: noRetur,
        });
      }
      if (potongHutang > 0) {
        await tx.pelanggan.update({
          where: { id: pelanggan.id },
          data: { hutang: { decrement: potongHutang } },
        });
      }
      return retur;
    });
    await catatLog(
      req.user.id,
      'RETUR_TRANSAKSI',
      'Retur',
      hasil.id,
      `${hasil.noRetur} ${rp(hasil.total)}`,
    );
    res.status(201).json(hasil);
  }),
);

module.exports = router;
