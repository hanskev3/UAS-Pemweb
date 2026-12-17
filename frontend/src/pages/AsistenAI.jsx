import { useCallback, useEffect, useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { hariIni, rupiah } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { Tabel, Tombol } from '../components/ui.jsx';

function mundurHari(n) {
  return new Date(Date.now() + 7 * 3600 * 1000 - n * 86400000).toISOString().slice(0, 10);
}

const CONTOH_STAF = [
  'Ringkasan omzet dan laba rugi periode ini',
  'Apa 5 produk paling laris?',
  'Jam berapa toko paling ramai?',
  'Bagaimana performa masing-masing kasir?',
  'Produk apa saja yang stoknya menipis?',
];

const CONTOH_KASIR = [
  'Ringkasan transaksi saya periode ini',
  'Produk apa yang paling laris?',
  'Jam berapa paling ramai?',
  'Produk apa saja yang stoknya menipis?',
];

export default function AsistenAI() {
  const { user, punyaRole } = useAuth();
  const toast = useToast();
  const adalahStaf = punyaRole('OWNER', 'ADMIN');

  const [tab, setTab] = useState('chat');

  // State Chat Asisten
  const [dari, setDari] = useState(() => mundurHari(29));
  const [sampai, setSampai] = useState(() => hariIni());
  const [input, setInput] = useState('');
  const [mengirim, setMengirim] = useState(false);
  const [pesan, setPesan] = useState([
    {
      pengirim: 'ai',
      teks: `Halo ${user.nama}! Tanyakan apa saja tentang laporan periode terpilih dengan bahasa sehari-hari. Hak akses Anda: ${user.role}.`,
      sumber: 'SISTEM',
    },
  ]);

  // State Restock
  const [hariAnalisis, setHariAnalisis] = useState(30);
  const [targetHariStok, setTargetHariStok] = useState(14);
  const [restock, setRestock] = useState(null);
  const [memuatRestock, setMemuatRestock] = useState(false);

  const muatRestock = useCallback(() => {
    if (!adalahStaf) return;
    setMemuatRestock(true);
    api
      .get(`/ai/restock?hariAnalisis=${hariAnalisis}&targetHariStok=${targetHariStok}`)
      .then(setRestock)
      .catch((e) => toast(e.message, 'galat'))
      .finally(() => setMemuatRestock(false));
  }, [adalahStaf, hariAnalisis, targetHariStok, toast]);

  useEffect(() => {
    if (tab === 'restock' && !restock && adalahStaf) {
      muatRestock();
    }
  }, [tab, restock, adalahStaf, muatRestock]);

  async function kirim(pertanyaanLangsung) {
    const teks = (pertanyaanLangsung ?? input).trim();
    if (!teks || mengirim) return;
    setInput('');
    setPesan((prev) => [...prev, { pengirim: 'user', teks }]);
    setMengirim(true);
    try {
      const res = await api.post('/ai/tanya', { pertanyaan: teks, dari, sampai });
      setPesan((prev) => [
        ...prev,
        {
          pengirim: 'ai',
          teks: res.jawaban,
          sumber: res.sumber,
          dariCache: res.dariCache,
        },
      ]);
    } catch (e) {
      setPesan((prev) => [
        ...prev,
        { pengirim: 'ai', teks: `Gagal memproses: ${e.message}`, sumber: 'GALAT' },
      ]);
    } finally {
      setMengirim(false);
    }
  }

  const contoh = adalahStaf ? CONTOH_STAF : CONTOH_KASIR;

  return (
    <>
      <div className="judul-baris">
        <h2>Asisten AI & Rekomendasi Restock</h2>
      </div>

      <div className="tab-bar">
        <button className={`chip ${tab === 'chat' ? 'aktif' : ''}`} onClick={() => setTab('chat')}>
          Asisten Laporan
        </button>
        {adalahStaf && (
          <button
            className={`chip ${tab === 'restock' ? 'aktif' : ''}`}
            onClick={() => setTab('restock')}
          >
            Rekomendasi Restock
          </button>
        )}
      </div>

      {tab === 'chat' && (
        <div className="panel">
          <div className="filter-bar" style={{ marginTop: 0 }}>
            <small className="redup">Konteks periode:</small>
            <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
            <span>s/d</span>
            <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
          </div>

          <div className="chip-baris">
            {contoh.map((c) => (
              <button key={c} className="chip" disabled={mengirim} onClick={() => kirim(c)}>
                {c}
              </button>
            ))}
          </div>

          <div className="ai-chat-daftar">
            {pesan.map((m, idx) => (
              <div key={idx} className={`ai-bubble ${m.pengirim === 'user' ? 'ai-user' : 'ai-bot'}`}>
                <div style={{ whiteSpace: 'pre-wrap' }}>{m.teks}</div>
                {m.sumber && m.sumber !== 'SISTEM' && (
                  <small className="ai-meta">
                    Sumber: {m.sumber}
                    {m.dariCache ? ' (Cache)' : ''}
                  </small>
                )}
              </div>
            ))}
            {mengirim && <div className="ai-bubble ai-bot redup">Sedang menganalisis data...</div>}
          </div>

          <form
            className="ai-chat-form"
            onSubmit={(e) => {
              e.preventDefault();
              kirim();
            }}
          >
            <input
              placeholder="Tulis pertanyaan tentang laporan toko..."
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={mengirim}
            />
            <Tombol type="submit" disabled={mengirim || input.trim().length < 3}>
              Kirim
            </Tombol>
          </form>
        </div>
      )}

      {tab === 'restock' && adalahStaf && (
        <>
          <div className="filter-bar">
            <label className="aksi">
              <small>Analisis penjualan (hari):</small>
              <input
                type="number"
                min={7}
                max={90}
                style={{ width: 80 }}
                value={hariAnalisis}
                onChange={(e) => setHariAnalisis(Number(e.target.value))}
              />
            </label>
            <label className="aksi">
              <small>Target stok aman (hari):</small>
              <input
                type="number"
                min={3}
                max={60}
                style={{ width: 80 }}
                value={targetHariStok}
                onChange={(e) => setTargetHariStok(Number(e.target.value))}
              />
            </label>
            <Tombol onClick={muatRestock} disabled={memuatRestock}>
              {memuatRestock ? 'Menghitung...' : 'Hitung Ulang'}
            </Tombol>
          </div>

          {restock && (
            <>
              <div className="ringkas-kartu-grid">
                <div className="ringkas-kartu">
                  <small>Prioritas Kritis</small>
                  <strong className="teks-bahaya">{restock.ringkasan.kritis} produk</strong>
                </div>
                <div className="ringkas-kartu">
                  <small>Perlu Restock</small>
                  <strong>{restock.ringkasan.perluRestock} produk</strong>
                </div>
                <div className="ringkas-kartu">
                  <small>Estimasi Biaya Belanja</small>
                  <strong>{rupiah(restock.ringkasan.totalEstimasiBiaya)}</strong>
                </div>
              </div>

              <div className="catatan-info" style={{ whiteSpace: 'pre-wrap' }}>
                <strong>
                  Ringkasan ({restock.sumberPenjelasan}
                  {restock.dariCache ? ' · Cache' : ''}):
                </strong>
                {'\n'}
                {restock.penjelasan}
              </div>

              <Tabel
                data={restock.daftar.map((d) => ({ ...d, id: d.produkId }))}
                kolom={[
                  {
                    judul: 'Prioritas',
                    render: (d) => (
                      <span className={`lencana prioritas-${d.prioritas}`}>{d.prioritas}</span>
                    ),
                  },
                  {
                    judul: 'Produk',
                    render: (d) => (
                      <div>
                        <strong>{d.nama}</strong>
                        <div className="teks-redup">{d.alasan}</div>
                      </div>
                    ),
                  },
                  { judul: 'Stok / Min', render: (d) => `${d.stok} / ${d.stokMinimum} ${d.satuan}` },
                  { judul: 'Rata/Hari', render: (d) => `${d.rataPerHari}` },
                  {
                    judul: 'Est. Habis',
                    render: (d) => (d.estimasiHabisHari !== null ? `${d.estimasiHabisHari} hari` : '-'),
                  },
                  {
                    judul: 'Saran Beli',
                    render: (d) => <strong>{d.saranBeli > 0 ? `${d.saranBeli} ${d.satuan}` : '-'}</strong>,
                  },
                  { judul: 'Est. Biaya', render: (d) => rupiah(d.estimasiBiaya) },
                ]}
              />
            </>
          )}
        </>
      )}
    </>
  );
}