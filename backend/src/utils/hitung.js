// Logika hitung kasir yang murni (tanpa database) supaya mudah diuji.
// Semua angka rupiah berupa bilangan bulat.
const HttpError = require('./httpError');

const METODE = ['TUNAI', 'QRIS', 'TRANSFER', 'KARTU', 'HUTANG'];
const rp = (n) => `Rp ${n.toLocaleString('id-ID')}`;

// yymmdd menurut waktu Indonesia Barat (UTC+7), dipakai untuk nomor struk/retur
function kunciTanggal(tanggal = new Date()) {
  const wib = new Date(tanggal.getTime() + 7 * 3600 * 1000);
  return wib.toISOString().slice(2, 10).replace(/-/g, '');
}

function formatNomor(awalan, tanggal, urutan) {
  return `${awalan}-${kunciTanggal(tanggal)}-${String(urutan).padStart(4, '0')}`;
}

// items: [{ nama, harga, qty, diskon }]  diskon = potongan total untuk baris itu (Rp)
// diskon = potongan tingkat transaksi (Rp), dihitung setelah diskon item
function hitungTransaksi({ items, diskon = 0, pajakPersen = 0, serviceChargePersen = 0 }) {
  const baris = items.map((it) => {
    const kotor = it.harga * it.qty;
    const potongan = it.diskon || 0;
    if (potongan > kotor) throw new HttpError(400, `Diskon ${it.nama} melebihi harganya`);
    return { ...it, diskon: potongan, subtotal: kotor - potongan };
  });
  const subtotal = baris.reduce((a, b) => a + b.subtotal, 0);
  if (diskon > subtotal) throw new HttpError(400, 'Diskon transaksi melebihi subtotal');
  const dasar = subtotal - diskon;
  const serviceCharge = Math.round((dasar * serviceChargePersen) / 100);
  const pajak = Math.round((dasar * pajakPersen) / 100);
  const total = dasar + serviceCharge + pajak;
  if (total <= 0) throw new HttpError(400, 'Total transaksi harus lebih dari Rp 0');
  return { baris, subtotal, diskon, serviceCharge, pajak, total };
}

// pembayaran: [{ metode, jumlah }]. Mendukung split payment dan hutang.
// Kelebihan bayar hanya boleh dikembalikan dari uang tunai.
function validasiPembayaran({ total, pembayaran, adaPelanggan }) {
  const per = {};
  for (const p of pembayaran) per[p.metode] = (per[p.metode] || 0) + p.jumlah;

  const hutang = per.HUTANG || 0;
  if (hutang > 0 && !adaPelanggan) {
    throw new HttpError(400, 'Pilih pelanggan terlebih dahulu untuk transaksi hutang');
  }
  const tunai = per.TUNAI || 0;
  const dibayar = Object.entries(per)
    .filter(([m]) => m !== 'HUTANG')
    .reduce((a, [, j]) => a + j, 0);
  const jumlahSemua = dibayar + hutang;

  if (jumlahSemua < total) throw new HttpError(400, `Pembayaran kurang ${rp(total - jumlahSemua)}`);
  const kembalian = jumlahSemua - total;
  if (kembalian > tunai) {
    throw new HttpError(400, 'Kelebihan bayar hanya bisa dikembalikan dari pembayaran tunai');
  }

  const bersih = { ...per };
  delete bersih.HUTANG;
  if (kembalian > 0) bersih.TUNAI = tunai - kembalian;
  const rincian = Object.entries(bersih)
    .filter(([, j]) => j > 0)
    .map(([metode, jumlah]) => ({ metode, jumlah }));

  const metodeAda = Object.keys(per);
  const metode = metodeAda.length > 1 ? 'SPLIT' : metodeAda[0];
  return { rincian, dibayar, hutang, kembalian, metode };
}

// Hitung nilai retur per baris. Nilai dasar = bagian baris itu dari total transaksi
// (sudah ikut diskon transaksi, service, pajak), dibagi rata per qty.
// Saat baris diretur habis, nilainya dilunasi supaya tidak ada selisih pembulatan.
// itemRetur: [{ transaksiItemId, qty }]
// sudah: { [transaksiItemId]: { qty, nilai } } dari retur sebelumnya
function hitungRetur({ transaksi, itemRetur, sudah = {}, totalSudahRetur = 0 }) {
  const dipakai = new Set();
  const baris = itemRetur.map((r) => {
    if (dipakai.has(r.transaksiItemId)) throw new HttpError(400, 'Item retur terduplikasi');
    dipakai.add(r.transaksiItemId);
    const item = transaksi.item.find((i) => i.id === r.transaksiItemId);
    if (!item) throw new HttpError(400, 'Item tidak ada pada transaksi ini');
    const s = sudah[item.id] || { qty: 0, nilai: 0 };
    const sisa = item.qty - s.qty;
    if (r.qty > sisa) {
      throw new HttpError(400, `Retur ${item.nama} melebihi sisa yang bisa diretur (${sisa})`);
    }
    const bagian = (item.subtotal * transaksi.total) / transaksi.subtotal;
    const nilai =
      r.qty === sisa ? Math.round(bagian) - s.nilai : Math.round((bagian * r.qty) / item.qty);
    return { item, qty: r.qty, nilai: Math.max(nilai, 0) };
  });
  const jumlah = baris.reduce((a, b) => a + b.nilai, 0);
  const total = Math.min(jumlah, transaksi.total - totalSudahRetur);
  return { baris, total };
}

// Bagian retur yang memotong hutang vs yang dikembalikan ke pembeli
function pisahRefund({ total, sisaHutangTransaksi, hutangPelanggan }) {
  const potongHutang = Math.max(0, Math.min(total, sisaHutangTransaksi, hutangPelanggan));
  return { potongHutang, refund: total - potongHutang };
}

module.exports = {
  METODE,
  rp,
  kunciTanggal,
  formatNomor,
  hitungTransaksi,
  validasiPembayaran,
  hitungRetur,
  pisahRefund,
};
