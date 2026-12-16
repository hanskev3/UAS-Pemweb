// Titik sambung untuk anggota 3: harga grosir bertingkat, varian satuan, promo/bundling.
// Server selalu memakai fungsi ini, bukan harga kiriman klien.
function hargaSatuan(produk, qty = 1) {
  let harga = produk.hargaJual;

  if (Array.isArray(produk.hargaGrosir) && produk.hargaGrosir.length > 0) {
    const tingkat = produk.hargaGrosir
      .filter((g) => qty >= g.minQty)
      .sort((a, b) => b.minQty - a.minQty)[0];
    if (tingkat) harga = tingkat.harga;
  }

  return harga;
}

module.exports = { hargaSatuan };