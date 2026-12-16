// Titik sambung untuk anggota 3: harga grosir bertingkat, varian satuan, promo/bundling.
// Saat ini harga satuan = hargaJual. Server selalu memakai fungsi ini, bukan harga kiriman klien.
function hargaSatuan(produk, _qty) {
  return produk.hargaJual;
}

module.exports = { hargaSatuan };
