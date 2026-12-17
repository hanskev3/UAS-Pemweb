const router = require('express').Router();
const ExcelJS = require('exceljs');
const PDFDocument = require('pdfkit');
const prisma = require('../config/prisma');
const asyncHandler = require('../utils/asyncHandler');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { rp } = require('../utils/hitung');
const { catatLog } = require('../utils/log');
const { hitungLaporan } = require('../utils/laporanData');

router.use(wajibLogin);

function parseGrup(raw) {
  return ['harian', 'mingguan', 'bulanan'].includes(raw) ? raw : 'harian';
}

// ---------- Dashboard (semua role, dibatasi sesuai hak akses) ----------
router.get(
  '/dashboard',
  asyncHandler(async (req, res) => {
    const { dari, sampai } = req.query;
    const grup = parseGrup(req.query.grup);
    const adalahStaf = req.user.role === 'OWNER' || req.user.role === 'ADMIN';

    const data = await hitungLaporan({
      dari,
      sampai,
      grup,
      kasirId: adalahStaf ? null : req.user.id,
      sertakanKeuangan: adalahStaf,
    });

    res.json({
      ...data,
      cakupan: adalahStaf ? 'TOKO' : 'KASIR_SENDIRI',
    });
  }),
);

// ---------- Laporan Lengkap (OWNER & ADMIN) ----------
router.get(
  '/ringkasan',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { dari, sampai } = req.query;
    const grup = parseGrup(req.query.grup);
    const data = await hitungLaporan({ dari, sampai, grup, sertakanKeuangan: true });
    res.json(data);
  }),
);

// ---------- Export Excel (.xlsx) ----------
router.get(
  '/export/excel',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { dari, sampai } = req.query;
    const grup = parseGrup(req.query.grup);
    const [data, setting] = await Promise.all([
      hitungLaporan({ dari, sampai, grup, sertakanKeuangan: true }),
      prisma.storeSetting.upsert({ where: { id: 1 }, update: {}, create: {} }),
    ]);

    const wb = new ExcelJS.Workbook();
    wb.creator = setting.namaToko;
    wb.created = new Date();

    // Sheet 1: Ringkasan & Laba Rugi
    const s1 = wb.addWorksheet('Ringkasan & Laba Rugi');
    s1.columns = [
      { header: 'Keterangan', key: 'k', width: 32 },
      { header: 'Nilai', key: 'v', width: 24 },
    ];
    s1.addRows([
      { k: 'Nama Toko', v: setting.namaToko },
      { k: 'Periode', v: `${data.periode.dari} s/d ${data.periode.sampai}` },
      { k: 'Pengelompokan', v: grup },
      { k: '', v: '' },
      { k: 'Jumlah Transaksi', v: data.ringkasan.jumlahTransaksi },
      { k: 'Total Item Terjual', v: data.ringkasan.totalItemTerjual },
      { k: 'Omzet Kotor', v: data.labaRugi.omzetKotor },
      { k: 'Total Retur', v: data.labaRugi.totalRetur },
      { k: 'Omzet Bersih', v: data.labaRugi.omzetBersih },
      { k: 'HPP (Harga Modal)', v: data.labaRugi.hpp },
      { k: 'Laba Kotor', v: data.labaRugi.labaKotor },
      { k: 'Margin Kotor (%)', v: data.labaRugi.marginKotorPersen },
      { k: 'Beban Operasional (Kas Keluar)', v: data.labaRugi.bebanOperasional },
      { k: 'Kas Masuk Lain', v: data.labaRugi.kasMasukLain },
      { k: 'Laba Bersih Sederhana', v: data.labaRugi.labaBersih },
      { k: 'Total Piutang Aktif Pelanggan', v: data.ringkasan.totalPiutangAktif },
    ]);
    s1.getRow(1).font = { bold: true };

    // Sheet 2: Omzet per Periode
    const s2 = wb.addWorksheet('Omzet Periode');
    s2.columns = [
      { header: 'Periode', key: 'periode', width: 18 },
      { header: 'Transaksi', key: 'jumlahTransaksi', width: 14 },
      { header: 'Omzet Kotor', key: 'omzetKotor', width: 18 },
      { header: 'Retur', key: 'retur', width: 16 },
      { header: 'Omzet Bersih', key: 'omzetBersih', width: 18 },
    ];
    s2.addRows(data.omzetPeriode);
    s2.getRow(1).font = { bold: true };

    // Sheet 3: Produk Terlaris
    const s3 = wb.addWorksheet('Produk Terlaris');
    s3.columns = [
      { header: 'Nama Produk', key: 'nama', width: 30 },
      { header: 'Kategori', key: 'kategori', width: 18 },
      { header: 'Qty Terjual', key: 'qtyTerjual', width: 14 },
      { header: 'Satuan', key: 'satuan', width: 10 },
      { header: 'Omzet', key: 'omzet', width: 18 },
      { header: 'HPP', key: 'hpp', width: 18 },
      { header: 'Laba', key: 'laba', width: 18 },
    ];
    s3.addRows(data.produkTerlaris);
    s3.getRow(1).font = { bold: true };

    // Sheet 4: Laporan per Kasir
    const s4 = wb.addWorksheet('Laporan Kasir');
    s4.columns = [
      { header: 'Nama Kasir', key: 'nama', width: 24 },
      { header: 'Transaksi', key: 'jumlahTransaksi', width: 14 },
      { header: 'Total Item', key: 'totalItem', width: 14 },
      { header: 'Omzet Kotor', key: 'omzetKotor', width: 18 },
      { header: 'Retur', key: 'retur', width: 16 },
      { header: 'Omzet Bersih', key: 'omzetBersih', width: 18 },
    ];
    s4.addRows(data.laporanKasir || []);
    s4.getRow(1).font = { bold: true };

    // Sheet 5: Jam Ramai
    const s5 = wb.addWorksheet('Jam Ramai');
    s5.columns = [
      { header: 'Jam', key: 'label', width: 12 },
      { header: 'Jumlah Transaksi', key: 'jumlahTransaksi', width: 18 },
      { header: 'Omzet', key: 'omzet', width: 18 },
    ];
    s5.addRows(data.jamRamai);
    s5.getRow(1).font = { bold: true };

    const namaFile = `laporan-${data.periode.dari}_${data.periode.sampai}.xlsx`;
    res.setHeader(
      'Content-Type',
      'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    );
    res.setHeader('Content-Disposition', `attachment; filename="${namaFile}"`);

    await catatLog(req.user.id, 'EXPORT_EXCEL', 'Laporan', null, namaFile);
    await wb.xlsx.write(res);
    res.end();
  }),
);

// ---------- Export PDF (.pdf) ----------
router.get(
  '/export/pdf',
  izinkan('OWNER', 'ADMIN'),
  asyncHandler(async (req, res) => {
    const { dari, sampai } = req.query;
    const grup = parseGrup(req.query.grup);
    const [data, setting] = await Promise.all([
      hitungLaporan({ dari, sampai, grup, sertakanKeuangan: true }),
      prisma.storeSetting.upsert({ where: { id: 1 }, update: {}, create: {} }),
    ]);

    const namaFile = `laporan-${data.periode.dari}_${data.periode.sampai}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${namaFile}"`);

    await catatLog(req.user.id, 'EXPORT_PDF', 'Laporan', null, namaFile);

    const doc = new PDFDocument({ margin: 45, size: 'A4' });
    doc.pipe(res);

    doc.fontSize(16).font('Helvetica-Bold').text(setting.namaToko);
    doc.fontSize(10).font('Helvetica').text(setting.alamat || '');
    doc.moveDown(0.5);
    doc
      .fontSize(13)
      .font('Helvetica-Bold')
      .text(`Laporan Penjualan & Laba Rugi (${data.periode.dari} s/d ${data.periode.sampai})`);
    doc.moveDown(0.8);

    // Bagian 1: Ringkasan & Laba Rugi
    doc.fontSize(11).font('Helvetica-Bold').text('1. Ringkasan Keuangan');
    doc.fontSize(10).font('Helvetica');
    const lr = data.labaRugi;
    const barisRingkasan = [
      ['Jumlah Transaksi', `${data.ringkasan.jumlahTransaksi} transaksi (${data.ringkasan.totalItemTerjual} item)`],
      ['Omzet Kotor', rp(lr.omzetKotor)],
      ['Total Retur', rp(lr.totalRetur)],
      ['Omzet Bersih', rp(lr.omzetBersih)],
      ['HPP (Modal Terjual)', rp(lr.hpp)],
      ['Laba Kotor', `${rp(lr.labaKotor)} (${lr.marginKotorPersen}%)`],
      ['Beban Operasional', rp(lr.bebanOperasional)],
      ['Kas Masuk Lain', rp(lr.kasMasukLain)],
      ['Laba Bersih Sederhana', rp(lr.labaBersih)],
    ];
    for (const [label, val] of barisRingkasan) {
      doc.text(`${label.padEnd(28, ' ')} : ${val}`);
    }
    doc.moveDown(0.8);

    // Bagian 2: Produk Terlaris (Top 10)
    doc.fontSize(11).font('Helvetica-Bold').text('2. Produk Terlaris (Top 10)');
    doc.fontSize(10).font('Helvetica');
    if (data.produkTerlaris.length === 0) {
      doc.text('Belum ada penjualan pada periode ini.');
    } else {
      data.produkTerlaris.slice(0, 10).forEach((p, idx) => {
        doc.text(`${idx + 1}. ${p.nama} — ${p.qtyTerjual} ${p.satuan} | Omzet ${rp(p.omzet)} | Laba ${rp(p.laba)}`);
      });
    }
    doc.moveDown(0.8);

    // Bagian 3: Laporan per Kasir
    doc.fontSize(11).font('Helvetica-Bold').text('3. Performa per Kasir');
    doc.fontSize(10).font('Helvetica');
    if (!data.laporanKasir || data.laporanKasir.length === 0) {
      doc.text('Belum ada data kasir.');
    } else {
      data.laporanKasir.forEach((k, idx) => {
        doc.text(
          `${idx + 1}. ${k.nama} — ${k.jumlahTransaksi} transaksi (${k.totalItem} item) | Omzet Bersih ${rp(k.omzetBersih)}`,
        );
      });
    }
    doc.moveDown(0.8);

    // Bagian 4: Jam Ramai (Top 5)
    doc.fontSize(11).font('Helvetica-Bold').text('4. Jam Paling Ramai (Top 5)');
    doc.fontSize(10).font('Helvetica');
    const topJam = [...data.jamRamai]
      .filter((j) => j.jumlahTransaksi > 0)
      .sort((a, b) => b.jumlahTransaksi - a.jumlahTransaksi)
      .slice(0, 5);
    if (topJam.length === 0) {
      doc.text('Belum ada transaksi pada periode ini.');
    } else {
      topJam.forEach((j) => {
        doc.text(`Pukul ${j.label} — ${j.jumlahTransaksi} transaksi | Omzet ${rp(j.omzet)}`);
      });
    }

    doc.end();
  }),
);

module.exports = router;