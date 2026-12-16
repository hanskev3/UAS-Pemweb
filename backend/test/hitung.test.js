const test = require('node:test');
const assert = require('node:assert/strict');
const {
  hitungTransaksi,
  validasiPembayaran,
  hitungRetur,
  pisahRefund,
  formatNomor,
} = require('../src/utils/hitung');

const item = (o) => ({ nama: 'Teh', harga: 5000, qty: 1, diskon: 0, ...o });

test('total: diskon item, diskon transaksi, service, pajak', () => {
  const r = hitungTransaksi({
    items: [item({ qty: 3, diskon: 1000 }), item({ nama: 'Roti', harga: 12000 })],
    diskon: 2000,
    pajakPersen: 10,
    serviceChargePersen: 5,
  });
  // 15000-1000=14000 ; +12000 = 26000 ; -2000 = 24000
  assert.equal(r.subtotal, 26000);
  assert.equal(r.serviceCharge, 1200);
  assert.equal(r.pajak, 2400);
  assert.equal(r.total, 27600);
});

test('diskon melebihi harga ditolak', () => {
  assert.throws(() => hitungTransaksi({ items: [item({ diskon: 6000 })] }), /melebihi/);
  assert.throws(() => hitungTransaksi({ items: [item()], diskon: 9999 }), /melebihi/);
});

test('tunai dengan kembalian', () => {
  const r = validasiPembayaran({ total: 27600, pembayaran: [{ metode: 'TUNAI', jumlah: 30000 }] });
  assert.equal(r.kembalian, 2400);
  assert.equal(r.metode, 'TUNAI');
  assert.deepEqual(r.rincian, [{ metode: 'TUNAI', jumlah: 27600 }]);
});

test('split payment tunai + QRIS', () => {
  const r = validasiPembayaran({
    total: 50000,
    pembayaran: [
      { metode: 'QRIS', jumlah: 30000 },
      { metode: 'TUNAI', jumlah: 20000 },
    ],
  });
  assert.equal(r.metode, 'SPLIT');
  assert.equal(r.kembalian, 0);
  assert.equal(r.dibayar, 50000);
});

test('kelebihan non-tunai ditolak, kurang bayar ditolak', () => {
  assert.throws(
    () => validasiPembayaran({ total: 10000, pembayaran: [{ metode: 'QRIS', jumlah: 12000 }] }),
    /tunai/,
  );
  assert.throws(
    () => validasiPembayaran({ total: 10000, pembayaran: [{ metode: 'TUNAI', jumlah: 9000 }] }),
    /kurang Rp 1\.000/,
  );
});

test('hutang butuh pelanggan; bayar sebagian + hutang', () => {
  const p = [
    { metode: 'TUNAI', jumlah: 20000 },
    { metode: 'HUTANG', jumlah: 30000 },
  ];
  assert.throws(() => validasiPembayaran({ total: 50000, pembayaran: p }), /pelanggan/);
  const r = validasiPembayaran({ total: 50000, pembayaran: p, adaPelanggan: true });
  assert.equal(r.hutang, 30000);
  assert.equal(r.metode, 'SPLIT');
  assert.deepEqual(r.rincian, [{ metode: 'TUNAI', jumlah: 20000 }]);
});

test('hutang penuh bermetode HUTANG tanpa rincian pembayaran', () => {
  const r = validasiPembayaran({
    total: 8000,
    pembayaran: [{ metode: 'HUTANG', jumlah: 8000 }],
    adaPelanggan: true,
  });
  assert.equal(r.metode, 'HUTANG');
  assert.deepEqual(r.rincian, []);
});

const trx = {
  subtotal: 30000,
  total: 33000, // ada pajak 10%
  item: [
    { id: 1, nama: 'A', qty: 3, subtotal: 15000 },
    { id: 2, nama: 'B', qty: 1, subtotal: 15000 },
  ],
};

test('retur sebagian lalu sisanya: total persis sama dengan transaksi', () => {
  const r1 = hitungRetur({ transaksi: trx, itemRetur: [{ transaksiItemId: 1, qty: 1 }] });
  assert.equal(r1.total, 5500);
  const r2 = hitungRetur({
    transaksi: trx,
    itemRetur: [{ transaksiItemId: 1, qty: 2 }],
    sudah: { 1: { qty: 1, nilai: 5500 } },
    totalSudahRetur: 5500,
  });
  assert.equal(r2.total, 11000);
  assert.equal(5500 + 11000, 16500); // = bagian item 1
});

test('retur melebihi sisa atau item asing ditolak', () => {
  assert.throws(
    () => hitungRetur({ transaksi: trx, itemRetur: [{ transaksiItemId: 2, qty: 2 }] }),
    /melebihi sisa/,
  );
  assert.throws(
    () => hitungRetur({ transaksi: trx, itemRetur: [{ transaksiItemId: 9, qty: 1 }] }),
    /tidak ada/,
  );
});

test('refund: hutang dipotong dulu, dibatasi sisa hutang transaksi dan hutang pelanggan', () => {
  assert.deepEqual(
    pisahRefund({ total: 10000, sisaHutangTransaksi: 4000, hutangPelanggan: 9000 }),
    {
      potongHutang: 4000,
      refund: 6000,
    },
  );
  assert.deepEqual(
    pisahRefund({ total: 10000, sisaHutangTransaksi: 4000, hutangPelanggan: 1000 }),
    {
      potongHutang: 1000,
      refund: 9000,
    },
  );
});

test('format nomor struk memakai tanggal WIB', () => {
  // 16 Des 2026 18:00 UTC = 17 Des 01:00 WIB
  assert.equal(formatNomor('INV', new Date('2026-12-16T18:00:00Z'), 7), 'INV-261217-0007');
});
