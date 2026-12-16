import { rupiah, tanggalWaktu } from './format.js';

// 08xx / +62xx / 62xx -> 62xx (format wa.me)
export function nomorWA(telepon) {
  const d = String(telepon || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('62')) return d;
  if (d.startsWith('0')) return `62${d.slice(1)}`;
  return `62${d}`;
}

export function teksStruk(trx, setting) {
  const g = '--------------------------------';
  const baris = [
    `*${setting?.namaToko || 'Toko'}*`,
    setting?.alamat || '',
    setting?.telepon ? `Telp: ${setting.telepon}` : '',
    g,
    `No: ${trx.noStruk}`,
    tanggalWaktu(trx.createdAt),
    trx.kasir ? `Kasir: ${trx.kasir.nama}` : '',
    trx.pelanggan ? `Pelanggan: ${trx.pelanggan.nama}` : '',
    g,
  ];
  for (const i of trx.item) {
    baris.push(i.nama);
    baris.push(`  ${i.qty} x ${rupiah(i.harga)} = ${rupiah(i.harga * i.qty)}`);
    if (i.diskon > 0) baris.push(`  Diskon -${rupiah(i.diskon)}`);
  }
  baris.push(g, `Subtotal: ${rupiah(trx.subtotal)}`);
  if (trx.diskon > 0) baris.push(`Diskon: -${rupiah(trx.diskon)}`);
  if (trx.serviceCharge > 0) baris.push(`Service: ${rupiah(trx.serviceCharge)}`);
  if (trx.pajak > 0) baris.push(`Pajak: ${rupiah(trx.pajak)}`);
  baris.push(`*TOTAL: ${rupiah(trx.total)}*`);
  for (const p of trx.pembayaran) baris.push(`${p.metode}: ${rupiah(p.jumlah)}`);
  if (trx.hutang > 0) baris.push(`HUTANG: ${rupiah(trx.hutang)}`);
  if (trx.kembalian > 0) baris.push(`Kembalian: ${rupiah(trx.kembalian)}`);
  baris.push(g, setting?.footerStruk || '');
  return baris.filter((b) => b !== '').join('\n');
}
