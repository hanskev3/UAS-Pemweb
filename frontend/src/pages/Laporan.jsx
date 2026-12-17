import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { hariIni, rupiah } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { Tabel, Tombol } from '../components/ui.jsx';

function mundurHari(n) {
  return new Date(Date.now() + 7 * 3600 * 1000 - n * 86400000).toISOString().slice(0, 10);
}

export default function Laporan() {
  const toast = useToast();
  const [dari, setDari] = useState(() => mundurHari(29));
  const [sampai, setSampai] = useState(() => hariIni());
  const [grup, setGrup] = useState('harian');
  const [tab, setTab] = useState('labarugi');
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [unduh, setUnduh] = useState('');

  const muat = useCallback(() => {
    setMemuat(true);
    api
      .get(`/laporan/ringkasan?dari=${dari}&sampai=${sampai}&grup=${grup}`)
      .then(setData)
      .catch((e) => toast(e.message, 'galat'))
      .finally(() => setMemuat(false));
  }, [dari, sampai, grup, toast]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function exportFile(jenis) {
    setUnduh(jenis);
    try {
      const ext = jenis === 'excel' ? 'xlsx' : 'pdf';
      await api.download(
        `/laporan/export/${jenis}?dari=${dari}&sampai=${sampai}&grup=${grup}`,
        `laporan-${dari}_${sampai}.${ext}`,
      );
      toast(`Laporan ${jenis.toUpperCase()} berhasil diunduh`);
    } catch (e) {
      toast(e.message, 'galat');
    } finally {
      setUnduh('');
    }
  }

  const lr = data?.labaRugi;

  return (
    <>
      <div className="judul-baris">
        <h2>Laporan Penjualan & Keuangan</h2>
        <div className="aksi">
          <Tombol variant="garis" disabled={Boolean(unduh)} onClick={() => exportFile('excel')}>
            {unduh === 'excel' ? 'Mengunduh...' : 'Export Excel'}
          </Tombol>
          <Tombol disabled={Boolean(unduh)} onClick={() => exportFile('pdf')}>
            {unduh === 'pdf' ? 'Mengunduh...' : 'Export PDF'}
          </Tombol>
        </div>
      </div>

      <div className="filter-bar">
        <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
        <span>s/d</span>
        <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
        <select value={grup} onChange={(e) => setGrup(e.target.value)}>
          <option value="harian">Harian</option>
          <option value="mingguan">Mingguan</option>
          <option value="bulanan">Bulanan</option>
        </select>
        <Tombol onClick={muat}>Muat Ulang</Tombol>
      </div>

      <div className="tab-bar">
        {[
          ['labarugi', 'Laba Rugi'],
          ['omzet', 'Omzet Periode'],
          ['produk', 'Produk Terlaris'],
          ['kasir', 'Per Kasir'],
          ['jam', 'Jam Ramai'],
        ].map(([k, label]) => (
          <button
            key={k}
            className={`chip ${tab === k ? 'aktif' : ''}`}
            onClick={() => setTab(k)}
          >
            {label}
          </button>
        ))}
      </div>

      {memuat && <p className="redup">Memuat data laporan...</p>}

      {!memuat && data && tab === 'labarugi' && lr && (
        <div className="dua-kolom">
          <div className="panel">
            <h3>Laba Rugi Sederhana</h3>
            <div className="shift-rincian">
              <div>
                <span>Omzet Kotor</span>
                <strong>{rupiah(lr.omzetKotor)}</strong>
              </div>
              <div>
                <span>Total Retur</span>
                <strong className="teks-bahaya">- {rupiah(lr.totalRetur)}</strong>
              </div>
              <div>
                <span>Omzet Bersih</span>
                <strong>{rupiah(lr.omzetBersih)}</strong>
              </div>
              <div>
                <span>HPP (Harga Modal Terjual)</span>
                <strong className="teks-bahaya">- {rupiah(lr.hpp)}</strong>
              </div>
              <div>
                <span>Laba Kotor ({lr.marginKotorPersen}%)</span>
                <strong>{rupiah(lr.labaKotor)}</strong>
              </div>
              <div>
                <span>Beban Operasional (Kas Keluar)</span>
                <strong className="teks-bahaya">- {rupiah(lr.bebanOperasional)}</strong>
              </div>
              <div>
                <span>Kas Masuk Lain</span>
                <strong className="teks-masuk">+ {rupiah(lr.kasMasukLain)}</strong>
              </div>
              <div className="baris-total besar">
                <span>Laba Bersih</span>
                <strong className={lr.labaBersih < 0 ? 'teks-bahaya' : 'teks-masuk'}>
                  {rupiah(lr.labaBersih)}
                </strong>
              </div>
            </div>
          </div>

          <div className="panel">
            <h3>Metode Pembayaran</h3>
            {data.metodePembayaran.length === 0 ? (
              <p className="redup">Belum ada pembayaran.</p>
            ) : (
              <div className="shift-rincian">
                {data.metodePembayaran.map((m) => (
                  <div key={m.metode}>
                    <span>{m.metode}</span>
                    <strong>{rupiah(m.jumlah)}</strong>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {!memuat && data && tab === 'omzet' && (
        <Tabel
          data={data.omzetPeriode.map((r) => ({ ...r, id: r.periode }))}
          kolom={[
            { judul: 'Periode', render: (r) => r.periode },
            { judul: 'Transaksi', render: (r) => r.jumlahTransaksi },
            { judul: 'Omzet Kotor', render: (r) => rupiah(r.omzetKotor) },
            { judul: 'Retur', render: (r) => rupiah(r.retur) },
            { judul: 'Omzet Bersih', render: (r) => <strong>{rupiah(r.omzetBersih)}</strong> },
          ]}
        />
      )}

      {!memuat && data && tab === 'produk' && (
        <Tabel
          data={data.produkTerlaris.map((r) => ({ ...r, id: r.produkId }))}
          kolom={[
            { judul: 'Produk', render: (r) => r.nama },
            { judul: 'Kategori', render: (r) => r.kategori },
            { judul: 'Terjual', render: (r) => `${r.qtyTerjual} ${r.satuan}` },
            { judul: 'Omzet', render: (r) => rupiah(r.omzet) },
            { judul: 'HPP', render: (r) => rupiah(r.hpp) },
            { judul: 'Laba', render: (r) => <strong>{rupiah(r.laba)}</strong> },
          ]}
        />
      )}

      {!memuat && data && tab === 'kasir' && (
        <Tabel
          data={(data.laporanKasir || []).map((r) => ({ ...r, id: r.kasirId }))}
          kolom={[
            { judul: 'Kasir', render: (r) => r.nama },
            { judul: 'Transaksi', render: (r) => r.jumlahTransaksi },
            { judul: 'Total Item', render: (r) => r.totalItem },
            { judul: 'Omzet Kotor', render: (r) => rupiah(r.omzetKotor) },
            { judul: 'Retur', render: (r) => rupiah(r.retur) },
            { judul: 'Omzet Bersih', render: (r) => <strong>{rupiah(r.omzetBersih)}</strong> },
          ]}
        />
      )}

      {!memuat && data && tab === 'jam' && (
        <Tabel
          data={data.jamRamai
            .filter((j) => j.jumlahTransaksi > 0)
            .map((r) => ({ ...r, id: r.jam }))}
          kosong="Belum ada transaksi pada periode ini"
          kolom={[
            { judul: 'Jam', render: (r) => r.label },
            { judul: 'Jumlah Transaksi', render: (r) => r.jumlahTransaksi },
            { judul: 'Total Omzet', render: (r) => <strong>{rupiah(r.omzet)}</strong> },
          ]}
        />
      )}
    </>
  );
}