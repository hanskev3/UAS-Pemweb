const HttpError = require('./httpError');

// Titik sambung untuk anggota 3 (Produk & Stok): otomatis mencatat riwayat
// pergerakan stok saat PENJUALAN | BATAL | RETUR dari kasir.
const hook = {
  async setelahUbah(tx, { produkId, delta, jenis, ref }) {
    if (!tx?.pergerakanStok) return;
    const produk = await tx.produk.findUnique({
      where: { id: produkId },
      select: { stok: true },
    });
    if (!produk) return;

    const stokSesudah = produk.stok;
    const stokSebelum = stokSesudah - delta;

    await tx.pergerakanStok.create({
      data: {
        produkId,
        tipe: jenis,
        qty: delta,
        stokSebelum,
        stokSesudah,
        noFaktur: ref || null,
        catatan: ref ? `${jenis} (${ref})` : jenis,
      },
    });
  },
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