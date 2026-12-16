const HttpError = require('./httpError');

// Titik sambung untuk anggota 3 (Produk & Stok): isi fungsi ini untuk mencatat riwayat
// pergerakan stok. jenis: PENJUALAN | BATAL | RETUR, ref: no struk / no retur.
const hook = {
  async setelahUbah(_tx, _info) {},
};

// Pengurangan atomik: gagal bila stok tidak cukup (mencegah stok minus saat dua kasir menjual bersamaan)
async function kurangiStok(tx, { produkId, nama, qty, jenis, ref }) {
  const hasil = await tx.produk.updateMany({
    where: { id: produkId, stok: { gte: qty } },
    data: { stok: { decrement: qty } },
  });
  if (hasil.count === 0) throw new HttpError(409, `Stok ${nama} tidak cukup`);
  await hook.setelahUbah(tx, { produkId, delta: -qty, jenis, ref });
}

async function kembalikanStok(tx, { produkId, qty, jenis, ref }) {
  await tx.produk.update({ where: { id: produkId }, data: { stok: { increment: qty } } });
  await hook.setelahUbah(tx, { produkId, delta: qty, jenis, ref });
}

module.exports = { hook, kurangiStok, kembalikanStok };
