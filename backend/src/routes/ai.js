const router = require('express').Router();
const rateLimit = require('express-rate-limit');
const { z } = require('zod');
const env = require('../config/env');
const asyncHandler = require('../utils/asyncHandler');
const validate = require('../middleware/validate');
const { wajibLogin, izinkan } = require('../middleware/auth');
const { rp } = require('../utils/hitung');
const { hitungLaporan, hitungRekomendasiRestock } = require('../utils/laporanData');

router.use(wajibLogin);

const batasAI = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 25,
  standardHeaders: true,
  legacyHeaders: false,
  message: { message: 'Terlalu banyak permintaan ke asisten AI. Coba lagi beberapa menit lagi.' },
});

// Cache sederhana di memori dengan TTL untuk menghemat biaya API
const CACHE_TTL_MS = 5 * 60 * 1000;
const CACHE_MAX = 100;
const aiCache = new Map();

function ambilCache(kunci) {
  const item = aiCache.get(kunci);
  if (!item) return null;
  if (Date.now() > item.kedaluwarsa) {
    aiCache.delete(kunci);
    return null;
  }
  return item.nilai;
}

function simpanCache(kunci, nilai, ttl = CACHE_TTL_MS) {
  if (aiCache.size >= CACHE_MAX) {
    const kunciPertama = aiCache.keys().next().value;
    aiCache.delete(kunciPertama);
  }
  aiCache.set(kunci, { nilai, kedaluwarsa: Date.now() + ttl });
}

// Panggil LLM (mendukung Gemini API & OpenAI/Groq-compatible) tanpa SDK tambahan
async function panggilLLM(systemPrompt, userPrompt) {
  if (!env.aiApiKey) return null;

  const isOpenAI =
    env.aiProvider === 'openai' ||
    env.aiProvider === 'groq' ||
    Boolean(env.aiBaseUrl);

  if (isOpenAI) {
    const baseUrl = (env.aiBaseUrl || 'https://api.openai.com/v1').replace(/\/$/, '');
    const model = env.aiModel || 'gpt-4o-mini';
    const resp = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env.aiApiKey}`,
      },
      body: JSON.stringify({
        model,
        temperature: 0.3,
        messages: [
          { role: 'system', content: systemPrompt },
          { role: 'user', content: userPrompt },
        ],
      }),
    });
    if (!resp.ok) throw new Error(`AI provider error (${resp.status})`);
    const json = await resp.json();
    return json.choices?.[0]?.message?.content?.trim() || null;
  }

  // Default: Google Gemini REST API
  const model = env.aiModel || 'gemini-2.5-flash';
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent?key=${encodeURIComponent(env.aiApiKey)}`;
  const resp = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      systemInstruction: { parts: [{ text: systemPrompt }] },
      contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
      generationConfig: { temperature: 0.3, maxOutputTokens: 600 },
    }),
  });
  if (!resp.ok) throw new Error(`Gemini API error (${resp.status})`);
  const json = await resp.json();
  return json.candidates?.[0]?.content?.parts?.[0]?.text?.trim() || null;
}

// Fallback lokal jika AI_API_KEY kosong atau kuota habis
function jawabLokalLaporan(pertanyaan, data, adalahStaf) {
  const q = pertanyaan.toLowerCase();
  const r = data.ringkasan;
  const periodeTeks = `${data.periode.dari} s/d ${data.periode.sampai}`;

  if (q.includes('laba') || q.includes('untung') || q.includes('rugi') || q.includes('modal')) {
    if (!adalahStaf) {
      return 'Maaf, informasi laba rugi dan harga modal hanya dapat diakses oleh OWNER atau ADMIN.';
    }
    const lr = data.labaRugi;
    return `Pada periode ${periodeTeks}, omzet bersih tercatat ${rp(lr.omzetBersih)} dengan HPP ${rp(lr.hpp)}, sehingga laba kotor sebesar ${rp(lr.labaKotor)} (margin ${lr.marginKotorPersen}%). Setelah dikurangi beban operasional ${rp(lr.bebanOperasional)} dan ditambah kas masuk lain ${rp(lr.kasMasukLain)}, laba bersih sederhana adalah ${rp(lr.labaBersih)}.`;
  }

  if (q.includes('laris') || q.includes('laku') || q.includes('produk')) {
    const top = data.produkTerlaris.slice(0, 5);
    if (top.length === 0) return `Belum ada data penjualan produk pada periode ${periodeTeks}.`;
    const list = top.map((p, i) => `${i + 1}. ${p.nama} (${p.qtyTerjual} ${p.satuan}, omzet ${rp(p.omzet)})`).join('\n');
    return `Produk terlaris periode ${periodeTeks}:\n${list}`;
  }

  if (q.includes('jam') || q.includes('ramai') || q.includes('sibuk')) {
    if (!r.jamPalingRamai) return `Belum ada transaksi pada periode ${periodeTeks}.`;
    return `Jam paling ramai pada periode ${periodeTeks} adalah pukul ${r.jamPalingRamai.label} dengan ${r.jamPalingRamai.jumlahTransaksi} transaksi dan omzet ${rp(r.jamPalingRamai.omzet)}.`;
  }

  if (q.includes('kasir')) {
    if (!adalahStaf) {
      return `Pada periode ${periodeTeks}, Anda mencatat ${r.jumlahTransaksi} transaksi dengan omzet bersih ${rp(r.omzetBersih)}.`;
    }
    const list = (data.laporanKasir || [])
      .map((k, i) => `${i + 1}. ${k.nama}: ${k.jumlahTransaksi} transaksi (${rp(k.omzetBersih)})`)
      .join('\n');
    return list
      ? `Ringkasan performa kasir (${periodeTeks}):\n${list}`
      : `Belum ada transaksi kasir pada periode ${periodeTeks}.`;
  }

  if (q.includes('stok') || q.includes('habis') || q.includes('menipis')) {
    if (data.stokMenipis.length === 0) return 'Saat ini tidak ada produk dengan stok menipis.';
    const list = data.stokMenipis.slice(0, 5).map((p) => `- ${p.nama}: sisa ${p.stok} ${p.satuan} (min ${p.stokMinimum})`).join('\n');
    return `Terdapat ${r.jumlahStokMenipis} produk dengan stok menipis:\n${list}`;
  }

  return `Ringkasan ${adalahStaf ? 'toko' : 'transaksi Anda'} (${periodeTeks}): ${r.jumlahTransaksi} transaksi (${r.totalItemTerjual} item), omzet bersih ${rp(r.omzetBersih)}, rata-rata ${rp(r.rataRataTransaksi)}/transaksi.${
    r.jamPalingRamai ? ` Jam paling ramai pukul ${r.jamPalingRamai.label}.` : ''
  }${data.produkTerlaris[0] ? ` Produk terlaris: ${data.produkTerlaris[0].nama} (${data.produkTerlaris[0].qtyTerjual} ${data.produkTerlaris[0].satuan}).` : ''}`;
}

function penjelasanLokalRestock(hasil) {
  const { ringkasan, daftar, parameter } = hasil;
  if (ringkasan.kritis === 0 && ringkasan.perluRestock === 0) {
    return `Berdasarkan penjualan ${parameter.hariAnalisis} hari terakhir, seluruh ${ringkasan.totalProdukAktif} produk aktif masih dalam kondisi stok aman.`;
  }
  const top = daftar.filter((d) => d.prioritas === 'KRITIS' || d.prioritas === 'PERLU_RESTOCK').slice(0, 5);
  const baris = top
    .map((d) => `- ${d.nama} (${d.prioritas}): sisa ${d.stok} ${d.satuan}, saran beli ${d.saranBeli} ${d.satuan} (${rp(d.estimasiBiaya)})`)
    .join('\n');
  return `Berdasarkan analisis ${parameter.hariAnalisis} hari terakhir (target stok ${parameter.targetHariStok} hari), ada ${ringkasan.kritis} produk KRITIS dan ${ringkasan.perluRestock} produk PERLU RESTOCK dengan estimasi total belanja ${rp(ringkasan.totalEstimasiBiaya)}. Prioritas utama:\n${baris}`;
}

const tanyaSchema = z.object({
  pertanyaan: z.string().trim().min(3, 'Pertanyaan terlalu pendek').max(500),
  dari: z.string().optional(),
  sampai: z.string().optional(),
});

// ---------- Rekomendasi Restock (hitungan kode biasa, AI hanya menjelaskan) ----------
router.get(
  '/restock',
  izinkan('OWNER', 'ADMIN'),
  batasAI,
  asyncHandler(async (req, res) => {
    const hariAnalisis = req.query.hariAnalisis || 30;
    const targetHariStok = req.query.targetHariStok || 14;
    const hasil = await hitungRekomendasiRestock({ hariAnalisis, targetHariStok });

    const topPrioritas = hasil.daftar
      .filter((d) => d.prioritas === 'KRITIS' || d.prioritas === 'PERLU_RESTOCK')
      .slice(0, 10);

    const kunciCache = `restock:${hasil.parameter.hariAnalisis}:${hasil.parameter.targetHariStok}:${topPrioritas
      .map((d) => `${d.produkId}-${d.stok}-${d.saranBeli}`)
      .join(',')}`;

    const cached = ambilCache(kunciCache);
    if (cached) {
      return res.json({ ...hasil, penjelasan: cached.teks, sumberPenjelasan: cached.sumber, dariCache: true });
    }

    let teks = null;
    let sumber = 'LOKAL';
    try {
      const systemPrompt =
        'Anda adalah asisten toko sembako/ritel. Tugas Anda HANYA menjelaskan ringkasan rekomendasi restock dari data JSON yang sudah dihitung sistem. Dilarang mengubah angka atau mengarang produk di luar data. Jawab singkat, jelas, praktis dalam bahasa Indonesia (maksimal 2 paragraf + poin prioritas).';
      const userPrompt = `Data hasil perhitungan restock:\n${JSON.stringify({
        parameter: hasil.parameter,
        ringkasan: hasil.ringkasan,
        prioritasUtama: topPrioritas,
      })}`;
      teks = await panggilLLM(systemPrompt, userPrompt);
      if (teks) sumber = 'AI';
    } catch {
      teks = null;
    }

    if (!teks) teks = penjelasanLokalRestock(hasil);
    simpanCache(kunciCache, { teks, sumber }, 10 * 60 * 1000);

    res.json({ ...hasil, penjelasan: teks, sumberPenjelasan: sumber, dariCache: false });
  }),
);

// ---------- Asisten Laporan (Chat bahasa biasa, dibatasi role & cache) ----------
router.post(
  '/tanya',
  batasAI,
  validate(tanyaSchema),
  asyncHandler(async (req, res) => {
    const { pertanyaan, dari, sampai } = req.body;
    const adalahStaf = req.user.role === 'OWNER' || req.user.role === 'ADMIN';

    const data = await hitungLaporan({
      dari,
      sampai,
      grup: 'harian',
      kasirId: adalahStaf ? null : req.user.id,
      sertakanKeuangan: adalahStaf,
    });

    const normTanya = pertanyaan.toLowerCase().replace(/\s+/g, ' ');
    const kunciCache = `tanya:${req.user.role}:${adalahStaf ? 'ALL' : req.user.id}:${data.periode.dari}:${data.periode.sampai}:${normTanya}`;

    const cached = ambilCache(kunciCache);
    if (cached) {
      return res.json({
        jawaban: cached.jawaban,
        sumber: cached.sumber,
        dariCache: true,
        periode: data.periode,
        role: req.user.role,
      });
    }

    // Ringkas konteks agar hemat token & biaya API
    const konteks = {
      rolePengguna: req.user.role,
      periode: data.periode,
      ringkasan: data.ringkasan,
      ...(adalahStaf ? { labaRugi: data.labaRugi, laporanKasir: data.laporanKasir } : {}),
      produkTerlarisTop10: data.produkTerlaris.slice(0, 10),
      metodePembayaran: data.metodePembayaran,
      stokMenipisTop10: data.stokMenipis,
    };

    let jawaban = null;
    let sumber = 'LOKAL';
    try {
      const aturanRole = adalahStaf
        ? 'Pengguna adalah OWNER/ADMIN dan boleh melihat seluruh data termasuk omzet, laba rugi, dan performa kasir.'
        : 'Pengguna adalah KASIR. HANYA boleh membahas data transaksinya sendiri dan stok produk. Jika bertanya soal laba rugi, harga modal, atau performa kasir lain, tolak dengan sopan.';
      const systemPrompt = `Anda adalah asisten laporan POS toko berbahasa Indonesia. ${aturanRole} Jawab HANYA berdasarkan angka di data JSON berikut, jangan mengarang angka. Gunakan format Rupiah (Rp) dan jawaban ringkas.`;
      jawaban = await panggilLLM(
        systemPrompt,
        `Data:\n${JSON.stringify(konteks)}\n\nPertanyaan: ${pertanyaan}`,
      );
      if (jawaban) sumber = 'AI';
    } catch {
      jawaban = null;
    }

    if (!jawaban) jawaban = jawabLokalLaporan(pertanyaan, data, adalahStaf);
    simpanCache(kunciCache, { jawaban, sumber });

    res.json({
      jawaban,
      sumber,
      dariCache: false,
      periode: data.periode,
      role: req.user.role,
    });
  }),
);

module.exports = router;