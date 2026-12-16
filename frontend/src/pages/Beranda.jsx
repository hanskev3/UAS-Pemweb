import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { hariIni, rupiah } from '../lib/format.js';
import { Tombol } from '../components/ui.jsx';

function mundurHari(n) {
  return new Date(Date.now() + 7 * 3600 * 1000 - n * 86400000).toISOString().slice(0, 10);
}

export default function Beranda() {
  const { user, punyaRole } = useAuth();
  const adalahStaf = punyaRole('OWNER', 'ADMIN');

  const [dari, setDari] = useState(() => mundurHari(6));
  const [sampai, setSampai] = useState(() => hariIni());
  const [grup, setGrup] = useState('harian');
  const [data, setData] = useState(null);
  const [memuat, setMemuat] = useState(true);
  const [galat, setGalat] = useState('');

  const muat = useCallback(() => {
    setMemuat(true);
    setGalat('');
    api
      .get(`/laporan/dashboard?dari=${dari}&sampai=${sampai}&grup=${grup}`)
      .then(setData)
      .catch((e) => setGalat(e.message))
      .finally(() => setMemuat(false));
  }, [dari, sampai, grup]);

  useEffect(() => {
    muat();
  }, [muat]);

  function pilihPreset(hari) {
    setSampai(hariIni());
    setDari(mundurHari(hari));
    setGrup(hari > 45 ? 'bulanan' : 'harian');
  }

  const r = data?.ringkasan;
  const lr = data?.labaRugi;
  const maksOmzet = Math.max(...(data?.omzetPeriode || []).map((x) => x.omzetBersih), 1);
  const jamAktif = (data?.jamRamai || []).filter((j) => j.jam >= 6 && j.jam <= 22);
  const maksJam = Math.max(...jamAktif.map((x) => x.jumlahTransaksi), 1);

  return (
    <>
      <div className="judul-baris">
        <div>
          <h2>Dashboard {adalahStaf ? 'Toko' : 'Kasir'}</h2>
          <p className="redup" style={{ margin: 0 }}>
            Halo, {user.nama} ({user.role})
          </p>
        </div>
        <div className="aksi">
          <Tombol variant="garis" onClick={() => pilihPreset(0)}>
            Hari Ini
          </Tombol>
          <Tombol variant="garis" onClick={() => pilihPreset(6)}>
            7 Hari
          </Tombol>
          <Tombol variant="garis" onClick={() => pilihPreset(29)}>
            30 Hari
          </Tombol>
        </div>
      </div>

      <div className="filter-bar">
        <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
        <span>s/d</span>
        <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
        <select value={grup} onChange={(e) => setGrup(e.target.value)}>
          <option value="harian">Per Hari</option>
          <option value="mingguan">Per Minggu</option>
          <option value="bulanan">Per Bulan</option>
        </select>
        <Tombol onClick={muat}>Terapkan</Tombol>
        {adalahStaf && (
          <Link to="/laporan" className="btn btn-garis" style={{ textDecoration: 'none' }}>
            Buka Laporan Lengkap
          </Link>
        )}
      </div>

      {galat && <div className="galat">{galat}</div>}
      {memuat && <p className="redup">Memuat ringkasan dashboard...</p>}

      {!memuat && r && (
        <>
          <div className="dash-kartu-grid">
            <div className="ringkas-kartu">
              <small>Omzet Bersih</small>
              <strong>{rupiah(r.omzetBersih)}</strong>
              <small>Retur: {rupiah(r.totalRetur)}</small>
            </div>
            <div className="ringkas-kartu">
              <small>Jumlah Transaksi</small>
              <strong>{r.jumlahTransaksi}</strong>
              <small>{r.totalItemTerjual} item terjual</small>
            </div>
            <div className="ringkas-kartu">
              <small>Rata-rata Transaksi</small>
              <strong>{rupiah(r.rataRataTransaksi)}</strong>
              <small>
                Jam ramai: {r.jamPalingRamai ? r.jamPalingRamai.label : '-'}
              </small>
            </div>
            {adalahStaf && lr && (
              <div className="ringkas-kartu">
                <small>Laba Bersih Sederhana</small>
                <strong className={lr.labaBersih < 0 ? 'teks-bahaya' : 'teks-masuk'}>
                  {rupiah(lr.labaBersih)}
                </strong>
                <small>Margin kotor: {lr.marginKotorPersen}%</small>
              </div>
            )}
            <div className="ringkas-kartu">
              <small>Stok Menipis</small>
              <strong className={r.jumlahStokMenipis > 0 ? 'teks-bahaya' : ''}>
                {r.jumlahStokMenipis} produk
              </strong>
              <small>
                <Link to="/stok">Cek halaman stok</Link>
              </small>
            </div>
            {adalahStaf && (
              <div className="ringkas-kartu">
                <small>Piutang Aktif</small>
                <strong>{rupiah(r.totalPiutangAktif)}</strong>
                <small>
                  <Link to="/hutang">Kelola hutang</Link>
                </small>
              </div>
            )}
          </div>

          <div className="dua-kolom jarak">
            <div className="panel">
              <h3>Tren Omzet ({grup})</h3>
              {data.omzetPeriode.length === 0 ? (
                <p className="redup">Belum ada transaksi pada periode ini.</p>
              ) : (
                <div className="grafik-batang">
                  {data.omzetPeriode.map((row) => {
                    const persen = Math.max(4, Math.round((row.omzetBersih / maksOmzet) * 100));
                    return (
                      <div key={row.periode} className="grafik-kolom" title={`${row.periode}: ${rupiah(row.omzetBersih)}`}>
                        <div className="grafik-bar-wadah">
                          <div className="grafik-bar" style={{ height: `${persen}%` }} />
                        </div>
                        <small>{row.periode.slice(-5)}</small>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="panel">
              <h3>Distribusi Jam Ramai (06:00 - 22:00)</h3>
              <div className="grafik-batang">
                {jamAktif.map((j) => {
                  const persen = j.jumlahTransaksi > 0 ? Math.max(8, Math.round((j.jumlahTransaksi / maksJam) * 100)) : 2;
                  return (
                    <div key={j.jam} className="grafik-kolom" title={`${j.label}: ${j.jumlahTransaksi} transaksi (${rupiah(j.omzet)})`}>
                      <div className="grafik-bar-wadah">
                        <div
                          className={`grafik-bar ${j.jumlahTransaksi === 0 ? 'kosong-bar' : ''}`}
                          style={{ height: `${persen}%` }}
                        />
                      </div>
                      <small>{String(j.jam).padStart(2, '0')}</small>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          <div className="dua-kolom jarak">
            <div className="panel">
              <h3>Produk Terlaris (Top 5)</h3>
              {data.produkTerlaris.length === 0 ? (
                <p className="redup">Belum ada penjualan.</p>
              ) : (
                data.produkTerlaris.slice(0, 5).map((p, idx) => (
                  <div key={p.produkId} className="riwayat-pelanggan-item">
                    <div>
                      <strong>
                        {idx + 1}. {p.nama}
                      </strong>
                      <small>{p.kategori}</small>
                    </div>
                    <div className="riwayat-pelanggan-total">
                      <strong>
                        {p.qtyTerjual} {p.satuan}
                      </strong>
                      <small>{rupiah(p.omzet)}</small>
                    </div>
                  </div>
                ))
              )}
            </div>

            <div className="panel">
              <div className="subjudul-baris">
                <h3>Peringatan Stok Menipis</h3>
                {adalahStaf && (
                  <Link to="/ai" className="tautan">
                    Rekomendasi Restock →
                  </Link>
                )}
              </div>
              {data.stokMenipis.length === 0 ? (
                <p className="redup">Semua stok dalam kondisi aman.</p>
              ) : (
                data.stokMenipis.slice(0, 5).map((p) => (
                  <div key={p.id} className="riwayat-pelanggan-item">
                    <div>
                      <strong>{p.nama}</strong>
                      <small>Minimum: {p.stokMinimum} {p.satuan}</small>
                    </div>
                    <span className={p.stok <= 0 ? 'stok-habis' : 'stok-menipis'}>
                      Sisa {p.stok} {p.satuan}
                    </span>
                  </div>
                ))
              )}
            </div>
          </div>
        </>
      )}
    </>
  );
}