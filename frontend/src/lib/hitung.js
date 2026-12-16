// Pratinjau hitungan di layar kasir. Angka resmi tetap dihitung server (lihat backend/src/utils/hitung.js).
export function hitungKeranjang(keranjang, diskonTransaksi, setting) {
  const subtotal = keranjang.reduce((a, i) => a + i.harga * i.qty - i.diskon, 0);
  const diskon = Math.min(diskonTransaksi, subtotal);
  const dasar = subtotal - diskon;
  const serviceCharge = Math.round((dasar * (setting?.serviceCharge || 0)) / 100);
  const pajak = Math.round((dasar * (setting?.pajakPersen || 0)) / 100);
  return { subtotal, diskon, serviceCharge, pajak, total: dasar + serviceCharge + pajak };
}

// baris: [{ metode, jumlah }]
export function cekPembayaran(total, baris, adaPelanggan) {
  const jumlah = (m) =>
    baris.filter((b) => b.metode === m).reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
  const terisi = baris.reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
  const hutang = jumlah('HUTANG');
  const kurang = Math.max(total - terisi, 0);
  const kembalian = Math.max(terisi - total, 0);
  let pesan = '';
  if (hutang > 0 && !adaPelanggan) pesan = 'Pilih pelanggan untuk transaksi hutang';
  else if (kurang > 0) pesan = '';
  else if (kembalian > jumlah('TUNAI'))
    pesan = 'Kelebihan bayar hanya bisa dikembalikan dari tunai';
  return { terisi, kurang, kembalian, hutang, ok: kurang === 0 && !pesan && terisi > 0, pesan };
}
