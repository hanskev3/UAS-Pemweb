const express = require("express");
const { PrismaClient } = require("@prisma/client");

const router = express.Router();
const prisma = new PrismaClient();

router.post("/", async (req, res) => {
  try {
    const { message } = req.body || {};
    if (!message || !String(message).trim()) {
      return res.status(400).json({ error: "Pesan tidak boleh kosong." });
    }

    const apiKey = process.env.OPENROUTER_API_KEY;
    if (!apiKey) {
      return res.status(500).json({ error: "OPENROUTER_API_KEY belum diatur di backend/.env." });
    }

    // Ambil awal hari ini (00:00:00) untuk filter transaksi harian
    const awalHari = new Date();
    awalHari.setHours(0, 0, 0, 0);

    // Ambil ringkasan data real-time dari database
    const [toko, produkList, transaksiHariIni, pelangganHutang, promoAktif] =
      await Promise.all([
        prisma.storeSetting.findFirst(),
        prisma.produk.findMany({
          where: { aktif: true },
          select: {
            nama: true,
            hargaModal: true,
            hargaJual: true,
            stok: true,
            stokMinimum: true,
            satuan: true,
          },
          orderBy: { stok: "asc" },
          take: 100,
        }),
        prisma.transaksi.findMany({
          where: {
            status: "SELESAI",
            createdAt: { gte: awalHari },
          },
          select: { total: true, metode: true, hutang: true },
        }),
        prisma.pelanggan.findMany({
          where: { aktif: true, hutang: { gt: 0 } },
          select: { nama: true, hutang: true },
          orderBy: { hutang: "desc" },
          take: 20,
        }),
        prisma.promo.findMany({
          where: { aktif: true },
          select: {
            nama: true,
            tipe: true,
            diskonPersen: true,
            minBeli: true,
            gratisQty: true,
          },
        }),
      ]);

    const stokMenipis = produkList.filter((p) => p.stok <= p.stokMinimum);
    const totalOmzetHariIni = transaksiHariIni.reduce((sum, t) => sum + t.total, 0);
    const totalPiutang = pelangganHutang.reduce((sum, p) => sum + p.hutang, 0);

    const dataToko = {
      namaToko: toko?.namaToko || "Pangkalan Rafael",
      pajakPersen: toko?.pajakPersen || 0,
      ringkasanHariIni: {
        jumlahTransaksi: transaksiHariIni.length,
        totalOmzet: totalOmzetHariIni,
      },
      totalProdukAktif: produkList.length,
      stokMenipis: stokMenipis.map((p) => ({
        nama: p.nama,
        stok: p.stok,
        stokMinimum: p.stokMinimum,
        satuan: p.satuan,
      })),
      daftarProduk: produkList.map((p) => ({
        nama: p.nama,
        hargaJual: p.hargaJual,
        stok: p.stok,
        satuan: p.satuan,
      })),
      piutang: {
        totalPiutang,
        daftarPelanggan: pelangganHutang,
      },
      promoAktif,
    };

    const systemPrompt =
      `Kamu adalah asisten kasir & manajemen toko untuk "${dataToko.namaToko}". ` +
      `Jawab dalam bahasa Indonesia yang ringkas, jelas, dan akurat berdasarkan data database berikut. ` +
      `Jika data kosong atau tidak ada di daftar, katakan apa adanya (jangan mengarang angka).\n\n` +
      `DATA TOKO SAAT INI (JSON):\n${JSON.stringify(dataToko)}`;

    const response = await fetch("https://openrouter.ai/api/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "openrouter/free",
        messages: [
          { role: "system", content: systemPrompt },
          { role: "user", content: String(message).trim() },
        ],
      }),
    });

    const data = await response.json();
    if (!response.ok) {
      return res.status(response.status).json({
        error: data?.error?.message || "Gagal memanggil OpenRouter API.",
      });
    }

    const reply = data?.choices?.[0]?.message?.content?.trim() || "Tidak ada balasan.";
    return res.json({ reply });
  } catch (err) {
    console.error("Error /api/chat:", err);
    return res.status(500).json({ error: "Terjadi kesalahan pada server." });
  }
});

module.exports = router;