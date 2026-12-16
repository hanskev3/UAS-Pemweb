const prisma = require('../config/prisma');

const OFFSET_WIB_MS = 7 * 60 * 60 * 1000;
const REGEX_TGL = /^\d{4}-\d{2}-\d{2}$/;

// Ubah Date ke komponen tanggal WIB secara konsisten di semua OS
function keWib(date) {
  const d = new Date(date.getTime() + OFFSET_WIB_MS);
  const tahun = d.getUTCFullYear();
  const bulan = String(d.getUTCMonth() + 1).padStart(2, '0');
  const hari = String(d.getUTCDate()).padStart(2, '0');
  const jam = d.getUTCHours();
  const hariMinggu = d.getUTCDay(); // 0 = Minggu ... 6 = Sabtu
  return {
    tanggal: `${tahun}-${bulan}-${hari}`,
    bulanKey: `${tahun}-${bulan}`,
    jam,
    hariMinggu,
    utcDate: d,
  };
}

function tanggalHariIniWib() {
  return keWib(new Date()).tanggal;
}

function mundurHariWib(jumlahHari) {
  const d = new Date(Date.now() - jumlahHari * 24 * 60 * 60 * 1000);
  return keWib(d).tanggal;
}

// Kunci minggu (Senin sebagai awal minggu, format YYYY-MM-DD)
function kunciMingguWib(date) {
  const { utcDate } = keWib(date);
  const day = utcDate.getUTCDay();
  const selisihKeSenin = day === 0 ? -6 : 1 - day;
  const senin = new Date(utcDate.getTime() + selisihKeSenin * 24 * 60 * 60 * 1000);
  const y = senin.getUTCFullYear();
  const m = String(senin.getUTCMonth() + 1).padStart(2, '0');
  const d = String(senin.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function parseRentangTanggal(dari, sampai, defaultHari = 30) {
  const akhir = REGEX_TGL.test(sampai || '') ? sampai : tanggalHariIniWib();
  const awal = REGEX_TGL.test(dari || '') ? dari : mundurHariWib(defaultHari - 1);
  const gte = new Date(`${awal}T00:00:00+07:00`);
  const lte = new Date(`${akhir}T23:59:59.999+07:00`);
  return { dari: awal, sampai: akhir, gte, lte };
}

// Ambil seluruh data laporan & agregasi untuk periode tertentu
async function hitungLaporan({ dari, sampai, grup = 'harian', kasirId = null, sertakanKeuangan = true }) {
  const rentang = parseRentangTanggal(dari, sampai, 30);
  const whereTrx = {
    status: 'SELESAI',
    createdAt: { gte: rentang.gte, lte: rentang.lte },
  };
  if (kasirId) whereTrx.kasirId = kasirId;

  const whereRetur = {
    createdAt: { gte: rentang.gte, lte: rentang.lte },
    ...(kasirId ? { kasirId } : {}),
  };

  const [transaksiList, returList, mutasiList, produkStokMenipis, totalHutangAgg] =
    await Promise.all([
      prisma.transaksi.findMany({
        where: whereTrx,
        select: {
          id: true,
          total: true,
          subtotal: true,
          diskon: true,
          pajak: true,
          serviceCharge: true,
          hutang: true,
          metode: true,
          kasirId: true,
          createdAt: true,
          kasir: { select: { id: true, nama: true } },
          item: {
            select: {
              id: true,
              produkId: true,
              nama: true,
              qty: true,
              subtotal: true,
              produk: { select: { hargaModal: true, satuan: true, kategori: { select: { nama: true } } } },
            },
          },
          pembayaran: { select: { metode: true, jumlah: true } },
        },
        orderBy: { createdAt: 'asc' },
      }),
      prisma.retur.findMany({
        where: whereRetur,
        select: {
          id: true,
          total: true,
          refund: true,
          potongHutang: true,
          kasirId: true,
          createdAt: true,
          item: {
            select: {
              produkId: true,
              qty: true,
              nilai: true,
            },
          },
        },
      }),
      sertakanKeuangan
        ? prisma.mutasiKas.findMany({
            where: { createdAt: { gte: rentang.gte, lte: rentang.lte } },
            select: { tipe: true, jumlah: true, kategori: true },
          })
        : Promise.resolve([]),
      prisma.produk.findMany({
        where: { aktif: true },
        select: { id: true, nama: true, stok: true, stokMinimum: true, satuan: true },
      }),
      sertakanKeuangan
        ? prisma.pelanggan.aggregate({
            where: { aktif: true },
            _sum: { hutang: true },
          })
        : Promise.resolve({ _sum: { hutang: 0 } }),
    ]);

  // Peta produk hargaModal untuk mengurangi HPP jika ada retur
  const modalProdukMap = new Map();
  for (const t of transaksiList) {
    for (const it of t.item) {
      if (!modalProdukMap.has(it.produkId)) {
        modalProdukMap.set(it.produkId, it.produk?.hargaModal || 0);
      }
    }
  }

  let omzetKotor = 0;
  let totalDiskon = 0;
  let totalPajak = 0;
  let totalServiceCharge = 0;
  let totalHutangBaru = 0;
  let totalItemTerjual = 0;
  let hppKotor = 0;

  const perPeriodeMap = new Map();
  const perProdukMap = new Map();
  const perKasirMap = new Map();
  const perMetodeMap = new Map();
  const perJam = Array.from({ length: 24 }, (_, jam) => ({
    jam,
    label: `${String(jam).padStart(2, '0')}:00`,
    jumlahTransaksi: 0,
    omzet: 0,
  }));

  for (const t of transaksiList) {
    omzetKotor += t.total;
    totalDiskon += t.diskon;
    totalPajak += t.pajak;
    totalServiceCharge += t.serviceCharge;
    totalHutangBaru += t.hutang;

    const wib = keWib(t.createdAt);
    const keyPeriode =
      grup === 'bulanan'
        ? wib.bulanKey
        : grup === 'mingguan'
          ? kunciMingguWib(t.createdAt)
          : wib.tanggal;

    const pRow = perPeriodeMap.get(keyPeriode) || {
      periode: keyPeriode,
      jumlahTransaksi: 0,
      omzetKotor: 0,
      retur: 0,
      omzetBersih: 0,
    };
    pRow.jumlahTransaksi += 1;
    pRow.omzetKotor += t.total;
    pRow.omzetBersih += t.total;
    perPeriodeMap.set(keyPeriode, pRow);

    // Jam ramai
    perJam[wib.jam].jumlahTransaksi += 1;
    perJam[wib.jam].omzet += t.total;

    // Per metode bayar
    for (const pb of t.pembayaran) {
      perMetodeMap.set(pb.metode, (perMetodeMap.get(pb.metode) || 0) + pb.jumlah);
    }
    if (t.hutang > 0) {
      perMetodeMap.set('HUTANG', (perMetodeMap.get('HUTANG') || 0) + t.hutang);
    }

    // Per kasir
    const kRow = perKasirMap.get(t.kasirId) || {
      kasirId: t.kasirId,
      nama: t.kasir?.nama || `User #${t.kasirId}`,
      jumlahTransaksi: 0,
      totalItem: 0,
      omzetKotor: 0,
      retur: 0,
      omzetBersih: 0,
    };
    kRow.jumlahTransaksi += 1;
    kRow.omzetKotor += t.total;
    kRow.omzetBersih += t.total;

    // Per item / produk terlaris & HPP
    for (const it of t.item) {
      totalItemTerjual += it.qty;
      kRow.totalItem += it.qty;
      const modal = it.produk?.hargaModal || 0;
      hppKotor += modal * it.qty;

      const prodRow = perProdukMap.get(it.produkId) || {
        produkId: it.produkId,
        nama: it.nama,
        kategori: it.produk?.kategori?.nama || 'Tanpa Kategori',
        satuan: it.produk?.satuan || 'pcs',
        qtyTerjual: 0,
        omzet: 0,
        hpp: 0,
      };
      prodRow.qtyTerjual += it.qty;
      prodRow.omzet += it.subtotal;
      prodRow.hpp += modal * it.qty;
      perProdukMap.set(it.produkId, prodRow);
    }

    perKasirMap.set(t.kasirId, kRow);
  }

  // Kurangkan retur dari omzet, produk, kasir, dan HPP
  let totalRetur = 0;
  let hppRetur = 0;
  for (const r of returList) {
    totalRetur += r.total;
    const wib = keWib(r.createdAt);
    const keyPeriode =
      grup === 'bulanan'
        ? wib.bulanKey
        : grup === 'mingguan'
          ? kunciMingguWib(r.createdAt)
          : wib.tanggal;
    const pRow = perPeriodeMap.get(keyPeriode);
    if (pRow) {
      pRow.retur += r.total;
      pRow.omzetBersih -= r.total;
    }
    const kRow = perKasirMap.get(r.kasirId);
    if (kRow) {
      kRow.retur += r.total;
      kRow.omzetBersih -= r.total;
    }
    for (const ri of r.item) {
      const modal = modalProdukMap.get(ri.produkId) || 0;
      hppRetur += modal * ri.qty;
      const prodRow = perProdukMap.get(ri.produkId);
      if (prodRow) {
        prodRow.qtyTerjual = Math.max(0, prodRow.qtyTerjual - ri.qty);
        prodRow.omzet = Math.max(0, prodRow.omzet - ri.nilai);
        prodRow.hpp = Math.max(0, prodRow.hpp - modal * ri.qty);
      }
    }
  }

  const omzetBersih = omzetKotor - totalRetur;
  const jumlahTransaksi = transaksiList.length;
  const rataRataTransaksi = jumlahTransaksi > 0 ? Math.round(omzetBersih / jumlahTransaksi) : 0;

  // Mutasi kas di luar penjualan
  let kasMasukLain = 0;
  let bebanOperasional = 0;
  const rincianBebanMap = new Map();
  for (const m of mutasiList) {
    if (m.tipe === 'MASUK') {
      kasMasukLain += m.jumlah;
    } else if (m.tipe === 'KELUAR') {
      bebanOperasional += m.jumlah;
      rincianBebanMap.set(m.kategori, (rincianBebanMap.get(m.kategori) || 0) + m.jumlah);
    }
  }

  const hppBersih = Math.max(0, hppKotor - hppRetur);
  const labaKotor = omzetBersih - hppBersih;
  const labaBersih = labaKotor - bebanOperasional + kasMasukLain;

  const produkTerlaris = Array.from(perProdukMap.values())
    .sort((a, b) => b.qtyTerjual - a.qtyTerjual || b.omzet - a.omzet)
    .map((p) => {
      const base = {
        produkId: p.produkId,
        nama: p.nama,
        kategori: p.kategori,
        satuan: p.satuan,
        qtyTerjual: p.qtyTerjual,
        omzet: p.omzet,
      };
      if (sertakanKeuangan) {
        base.hpp = p.hpp;
        base.laba = p.omzet - p.hpp;
      }
      return base;
    });

  const omzetPeriode = Array.from(perPeriodeMap.values()).sort((a, b) =>
    a.periode.localeCompare(b.periode),
  );

  const laporanKasir = Array.from(perKasirMap.values()).sort(
    (a, b) => b.omzetBersih - a.omzetBersih,
  );

  const metodePembayaran = Array.from(perMetodeMap.entries()).map(([metode, jumlah]) => ({
    metode,
    jumlah,
  }));

  const stokMenipis = produkStokMenipis
    .filter((p) => p.stok <= p.stokMinimum)
    .sort((a, b) => a.stok - b.stok);

  const jamPalingRamai = [...perJam]
    .filter((j) => j.jumlahTransaksi > 0)
    .sort((a, b) => b.jumlahTransaksi - a.jumlahTransaksi || b.omzet - a.omzet)[0] || null;

  const hasil = {
    periode: { dari: rentang.dari, sampai: rentang.sampai, grup },
    ringkasan: {
      jumlahTransaksi,
      totalItemTerjual,
      omzetKotor,
      totalRetur,
      omzetBersih,
      rataRataTransaksi,
      totalDiskon,
      totalPajak,
      totalServiceCharge,
      totalHutangBaru,
      jumlahStokMenipis: stokMenipis.length,
      jamPalingRamai,
    },
    omzetPeriode,
    produkTerlaris,
    jamRamai: perJam,
    metodePembayaran,
    stokMenipis: stokMenipis.slice(0, 10),
  };

  if (sertakanKeuangan) {
    hasil.ringkasan.totalPiutangAktif = totalHutangAgg._sum.hutang || 0;
    hasil.labaRugi = {
      omzetKotor,
      totalRetur,
      omzetBersih,
      hpp: hppBersih,
      labaKotor,
      marginKotorPersen: omzetBersih > 0 ? Number(((labaKotor / omzetBersih) * 100).toFixed(1)) : 0,
      bebanOperasional,
      kasMasukLain,
      labaBersih,
      rincianBeban: Array.from(rincianBebanMap.entries()).map(([kategori, jumlah]) => ({
        kategori,
        jumlah,
      })),
    };
    hasil.laporanKasir = laporanKasir;
  }

  return hasil;
}

// Perhitungan rekomendasi restock 100% berbasis kode (bukan dihitung AI)
async function hitungRekomendasiRestock({ hariAnalisis = 30, targetHariStok = 14 } = {}) {
  const hari = Math.min(Math.max(Number(hariAnalisis) || 30, 7), 90);
  const targetHari = Math.min(Math.max(Number(targetHariStok) || 14, 3), 60);
  const sejak = new Date(Date.now() - hari * 24 * 60 * 60 * 1000);

  const [produkList, itemTerjual, itemRetur] = await Promise.all([
    prisma.produk.findMany({
      where: { aktif: true },
      select: {
        id: true,
        nama: true,
        kode: true,
        satuan: true,
        stok: true,
        stokMinimum: true,
        hargaModal: true,
        hargaJual: true,
        kategori: { select: { nama: true } },
      },
    }),
    prisma.transaksiItem.findMany({
      where: {
        transaksi: {
          status: 'SELESAI',
          createdAt: { gte: sejak },
        },
      },
      select: { produkId: true, qty: true },
    }),
    prisma.returItem.findMany({
      where: {
        retur: { createdAt: { gte: sejak } },
      },
      select: { produkId: true, qty: true },
    }),
  ]);

  const terjualMap = new Map();
  for (const it of itemTerjual) {
    terjualMap.set(it.produkId, (terjualMap.get(it.produkId) || 0) + it.qty);
  }
  for (const rt of itemRetur) {
    terjualMap.set(rt.produkId, Math.max(0, (terjualMap.get(rt.produkId) || 0) - rt.qty));
  }

  const urutanPrioritas = { KRITIS: 0, PERLU_RESTOCK: 1, PANTAU: 2, AMAN: 3 };

  const daftar = produkList.map((p) => {
    const terjual = terjualMap.get(p.id) || 0;
    const rataPerHari = Number((terjual / hari).toFixed(2));
    const estimasiHabisHari =
      rataPerHari > 0 ? Number((p.stok / rataPerHari).toFixed(1)) : null;

    const kebutuhanTarget = Math.ceil(rataPerHari * targetHari);
    const targetStok = Math.max(p.stokMinimum * 2, kebutuhanTarget, p.stokMinimum);
    const saranBeli = Math.max(0, targetStok - p.stok);
    const estimasiBiaya = saranBeli * p.hargaModal;

    let prioritas = 'AMAN';
    let alasan = 'Stok masih mencukupi';

    if (p.stok <= 0) {
      prioritas = 'KRITIS';
      alasan = 'Stok habis';
    } else if (p.stok <= p.stokMinimum) {
      prioritas = 'KRITIS';
      alasan = `Stok (${p.stok}) di bawah/sama dengan batas minimum (${p.stokMinimum})`;
    } else if (estimasiHabisHari !== null && estimasiHabisHari <= 3) {
      prioritas = 'KRITIS';
      alasan = `Diperkirakan habis dalam ${estimasiHabisHari} hari`;
    } else if (estimasiHabisHari !== null && estimasiHabisHari <= 7) {
      prioritas = 'PERLU_RESTOCK';
      alasan = `Diperkirakan habis dalam ${estimasiHabisHari} hari`;
    } else if (saranBeli > 0 && terjual > 0) {
      prioritas = 'PANTAU';
      alasan = `Stok di bawah target kebutuhan ${targetHari} hari`;
    }

    return {
      produkId: p.id,
      kode: p.kode,
      nama: p.nama,
      kategori: p.kategori?.nama || 'Tanpa Kategori',
      satuan: p.satuan,
      stok: p.stok,
      stokMinimum: p.stokMinimum,
      hargaModal: p.hargaModal,
      terjualPeriode: terjual,
      rataPerHari,
      estimasiHabisHari,
      saranBeli,
      estimasiBiaya,
      prioritas,
      alasan,
    };
  });

  daftar.sort((a, b) => {
    const pDiff = urutanPrioritas[a.prioritas] - urutanPrioritas[b.prioritas];
    if (pDiff !== 0) return pDiff;
    const hA = a.estimasiHabisHari ?? 9999;
    const hB = b.estimasiHabisHari ?? 9999;
    if (hA !== hB) return hA - hB;
    return b.terjualPeriode - a.terjualPeriode;
  });

  const perluTindakan = daftar.filter((d) => d.prioritas === 'KRITIS' || d.prioritas === 'PERLU_RESTOCK');
  const totalEstimasiBiaya = perluTindakan.reduce((acc, d) => acc + d.estimasiBiaya, 0);

  return {
    parameter: { hariAnalisis: hari, targetHariStok: targetHari },
    ringkasan: {
      totalProdukAktif: daftar.length,
      kritis: daftar.filter((d) => d.prioritas === 'KRITIS').length,
      perluRestock: daftar.filter((d) => d.prioritas === 'PERLU_RESTOCK').length,
      pantau: daftar.filter((d) => d.prioritas === 'PANTAU').length,
      aman: daftar.filter((d) => d.prioritas === 'AMAN').length,
      totalEstimasiBiaya,
    },
    daftar,
  };
}

module.exports = {
  keWib,
  tanggalHariIniWib,
  mundurHariWib,
  parseRentangTanggal,
  hitungLaporan,
  hitungRekomendasiRestock,
};