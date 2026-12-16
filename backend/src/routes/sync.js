const router = require('express').Router();
const { z } = require('zod');
const prisma = require('../config/prisma');
const HttpError = require('../utils/httpError');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin } = require('../middleware/auth');
const { catatLog } = require('../utils/log');
const { kurangiStok } = require('../utils/stok');
const { hargaSatuan } = require('../utils/harga');
const {
  METODE,
  rp,
  formatNomor,
  kunciTanggal,
  hitungTransaksi,
  validasiPembayaran,
} = require('../utils/hitung');

router.use(wajibLogin);

const detail = {
  item: { orderBy: { id: 'asc' } },
  pembayaran: true,
  kasir: { select: { id: true, nama: true } },
  pelanggan: { select: { id: true, nama: true, telepon: true, hutang: true } },
};

const itemSyncSchema = z.object({
  clientId: z.string().trim().min(8).max(64),
  createdAtOffline: z.string().optional(),
  totalLokal: z.number().int().min(0).optional(),
  pelangganId: z.number().int().positive().nullable().optional(),
  items: z
    .array(
      z.object({
        produkId: z.number().int().positive(),
        qty: z.number().int().positive().max(100000),
        diskon: z.number().int().min(0).default(0),
      }),
    )
    .min(1)
    .max(200),
  diskon: z.number().int().min(0).default(0),
  pembayaran: z
    .array(z.object({ metode: z.enum(METODE), jumlah: z.number().int().positive() }))
    .min(1),
  jatuhTempo: z
    .string()
    .refine((s) => !Number.isNaN(Date.parse(s)), 'tanggal tidak valid')
    .nullable()
    .optional(),
  catatan: z.string().trim().max(200).nullable().optional(),
});

const batchSyncSchema = z.object({
  transaksi: z.array(itemSyncSchema).min(1, 'Tidak ada transaksi untuk disinkronkan').max(100),
});

// ---------- Snapshot katalog untuk cache IndexedDB ----------
router.get(
  '/katalog',
  asyncHandler(async (_req, res) => {
    const [produk, kategori, pelanggan, setting] = await Promise.all([
      prisma.produk.findMany({
        where: { aktif: true },
        include: {
          kategori: { select: { id: true, nama: true } },
          hargaGrosir: { orderBy: { minQty: 'asc' } },
        },
        orderBy: { nama: 'asc' },
      }),
      prisma.kategori.findMany({ orderBy: { nama: 'asc' } }),
      prisma.pelanggan.findMany({
        where: { aktif: true },
        select: { id: true, nama: true, telepon: true, hutang: true, isMember: true, poin: true },
        orderBy: { nama: 'asc' },
      }),
      prisma.storeSetting.upsert({ where: { id: 1 }, update: {}, create: {} }),
    ]);

    res.json({
      disinkronAt: new Date().toISOString(),
      produk,
      kategori,
      pelanggan,
      setting,
    });
  }),
);

// ---------- Sinkronisasi batch transaksi offline ----------
router.post(
  '/transaksi',
  validate(batchSyncSchema),
  asyncHandler(async (req, res) => {
    const hasil = [];

    for (const b of req.body.transaksi) {
      // 1. Cek idempotensi (mencegah transaksi ganda)
      const sudahAda = await prisma.transaksi.findUnique({
        where: { clientId: b.clientId },
        include: detail,
      });
      if (sudahAda) {
        hasil.push({
          clientId: b.clientId,
          status: 'DUPLIKAT',
          transaksi: sudahAda,
          alasan: 'Transaksi sudah pernah tersimpan sebelumnya',
        });
        continue;
      }

      try {
        let peringatan = null;

        const trx = await prisma.$transaction(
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
              if (!p) throw new HttpError(409, `Produk #${id} tidak ditemukan di server`);
              if (!p.aktif) throw new HttpError(409, `${p.nama} sudah dinonaktifkan di server`);
            }

            let pelanggan = null;
            if (b.pelangganId) {
              pelanggan = await tx.pelanggan.findUnique({ where: { id: b.pelangganId } });
              if (!pelanggan) throw new HttpError(409, 'Pelanggan tidak ditemukan di server');
            }

            // Penyelesaian konflik harga: harga server selalu menjadi sumber kebenaran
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

            if (typeof b.totalLokal === 'number' && b.totalLokal !== hit.total) {
              peringatan = `Harga disesuaikan ke server (lokal ${rp(b.totalLokal)}, server ${rp(hit.total)})`;
            }

            const bayar = validasiPembayaran({
              total: hit.total,
              pembayaran: b.pembayaran,
              adaPelanggan: Boolean(pelanggan),
            });

            const shiftAktif = await tx.shiftKas.findFirst({
              where: { userId: req.user.id, status: 'BUKA' },
            });
            if (bayar.rincian.some((p) => p.metode === 'TUNAI') && !shiftAktif) {
              throw new HttpError(
                409,
                'Buka shift kas terlebih dahulu sebelum menyinkronkan transaksi tunai',
              );
            }

            const poinDidapat = pelanggan?.isMember ? Math.floor(hit.total / 10000) : 0;
            const waktuBuat =
              b.createdAtOffline && !Number.isNaN(Date.parse(b.createdAtOffline))
                ? new Date(b.createdAtOffline)
                : new Date();

            const awalan = `INV-${kunciTanggal(waktuBuat)}-`;
            const urutan = await tx.transaksi.count({ where: { noStruk: { startsWith: awalan } } });
            const noStruk = formatNomor('INV', waktuBuat, urutan + 1);

            const catatanGabung = [b.catatan, '[SYNC OFFLINE]', peringatan]
              .filter(Boolean)
              .join(' ')
              .slice(0, 200);

            const dibuat = await tx.transaksi.create({
              data: {
                noStruk,
                clientId: b.clientId,
                kasirId: req.user.id,
                pelangganId: pelanggan?.id ?? null,
                shiftKasId: shiftAktif?.id ?? null,
                poinDidapat,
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
                catatan: catatanGabung,
                createdAt: waktuBuat,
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

            if (pelanggan && (bayar.hutang > 0 || poinDidapat > 0)) {
              const perubahan = {};
              if (bayar.hutang > 0) perubahan.hutang = { increment: bayar.hutang };
              if (poinDidapat > 0) perubahan.poin = { increment: poinDidapat };
              await tx.pelanggan.update({ where: { id: pelanggan.id }, data: perubahan });
            }

            return dibuat;
          },
          { timeout: 15000 },
        );

        await catatLog(
          req.user.id,
          'SYNC_TRANSAKSI',
          'Transaksi',
          trx.id,
          `${trx.noStruk} (${b.clientId}) ${rp(trx.total)}`,
        );

        hasil.push({
          clientId: b.clientId,
          status: 'BERHASIL',
          transaksi: trx,
          peringatan,
        });
      } catch (err) {
        if (err.code === 'P2002') {
          const ada = await prisma.transaksi.findUnique({
            where: { clientId: b.clientId },
            include: detail,
          });
          if (ada) {
            hasil.push({
              clientId: b.clientId,
              status: 'DUPLIKAT',
              transaksi: ada,
              alasan: 'Transaksi sudah tersimpan secara bersamaan',
            });
            continue;
          }
        }
        hasil.push({
          clientId: b.clientId,
          status: 'KONFLIK',
          alasan: err.message || 'Gagal menyinkronkan transaksi',
        });
      }
    }

    res.json({
      ringkasan: {
        total: hasil.length,
        berhasil: hasil.filter((h) => h.status === 'BERHASIL').length,
        duplikat: hasil.filter((h) => h.status === 'DUPLIKAT').length,
        konflik: hasil.filter((h) => h.status === 'KONFLIK').length,
      },
      hasil,
    });
  }),
);

module.exports = router;