import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { rupiah, tanggalWaktu } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { Field, Modal, Tombol } from '../components/ui.jsx';

export default function Shift() {
  const toast = useToast();
  const { punyaRole } = useAuth();
  const bolehHapusShift = punyaRole('OWNER', 'ADMIN');
  const [aktif, setAktif] = useState(null);
  const [riwayat, setRiwayat] = useState([]);
  const [kasAwal, setKasAwal] = useState('');
  const [kasAktual, setKasAktual] = useState('');
  const [catatan, setCatatan] = useState('');
  const [modalTutup, setModalTutup] = useState(false);
  const [galat, setGalat] = useState('');
  const [hapusTarget, setHapusTarget] = useState(null);
  const [hapusMemproses, setHapusMemproses] = useState(false);
  const [galatHapus, setGalatHapus] = useState('');

  const muat = useCallback(async () => {
    try {
      const [sekarang, lama] = await Promise.all([api.get('/shift/aktif'), api.get('/shift')]);
      setAktif(sekarang); setRiwayat(lama);
    } catch (e) { toast(e.message, 'galat'); }
  }, [toast]);
  useEffect(() => { muat(); }, [muat]);

  async function buka(e) {
    e.preventDefault(); setGalat('');
    try {
      await api.post('/shift/buka', { kasAwal: Number(kasAwal) || 0 });
      setKasAwal(''); toast('Shift berhasil dibuka'); muat();
    } catch (e2) { setGalat(e2.message); }
  }

  async function tutup(e) {
    e.preventDefault(); setGalat('');
    try {
      await api.post(`/shift/${aktif.id}/tutup`, { kasAktual: Number(kasAktual), catatan: catatan.trim() || null });
      toast('Shift berhasil ditutup dan direkonsiliasi'); setModalTutup(false); setKasAktual(''); setCatatan(''); muat();
    } catch (e2) { setGalat(e2.message); }
  }

  async function hapusShift() {
    if (!hapusTarget) return;
    setHapusMemproses(true);
    setGalatHapus('');
    try {
      await api.delete(`/shift/${hapusTarget.id}`);
      toast(`Riwayat shift #${hapusTarget.id} berhasil dihapus`);
      setHapusTarget(null);
      await muat();
    } catch (e) {
      setGalatHapus(e.message);
    } finally {
      setHapusMemproses(false);
    }
  }

  const hitung = aktif?.perhitungan;
  return (
    <>
      <div className="judul-baris"><div><h2>Shift Kas</h2><p className="redup">Buka kas, rekonsiliasi uang fisik, dan lihat riwayat shift.</p></div><Tombol variant="garis" onClick={muat}>Segarkan</Tombol></div>
      {aktif ? <section className="panel shift-aktif">
        <div className="subjudul-baris"><div><span className="status-aktif">SHIFT SEDANG BERJALAN</span><h3>Shift #{aktif.id}</h3><p className="redup">Dibuka {tanggalWaktu(aktif.dibukaAt)}</p></div><Tombol onClick={() => { setGalat(''); setKasAktual(String(hitung.kasSeharusnya)); setModalTutup(true); }}>Tutup Shift</Tombol></div>
        <div className="ringkas-kartu-grid tiga">
          <div className="ringkas-kartu"><small>Kas awal</small><strong>{rupiah(hitung.kasAwal)}</strong></div>
          <div className="ringkas-kartu"><small>Penjualan tunai + cicilan</small><strong>{rupiah(hitung.penjualanTunai + hitung.cicilanTunai - hitung.returTunai)}</strong></div>
          <div className="ringkas-kartu"><small>Kas seharusnya</small><strong>{rupiah(hitung.kasSeharusnya)}</strong></div>
        </div>
        <div className="shift-rincian">
          <div><span>Penerimaan cicilan tunai</span><strong>{rupiah(hitung.cicilanTunai)}</strong></div>
          <div><span>Kas masuk di luar penjualan</span><strong>{rupiah(hitung.kasMasuk)}</strong></div>
          <div><span>Kas keluar di luar penjualan</span><strong>{rupiah(hitung.kasKeluar)}</strong></div>
          <div><span>Retur / pengembalian uang</span><strong>{rupiah(hitung.returTunai)}</strong></div>
        </div>
        <p className="catatan-info">Kas seharusnya = kas awal + penjualan tunai + cicilan tunai − retur tunai + kas masuk − kas keluar. Pembayaran QRIS/transfer/kartu tidak dihitung sebagai uang fisik di laci.</p>
      </section> : <section className="panel buka-shift">
        <h3>Belum ada shift yang dibuka</h3><p className="redup">Masukkan jumlah uang fisik pada laci kas sebelum mulai menerima pembayaran tunai.</p>
        <form className="form shift-form" onSubmit={buka}><Field label="Kas awal (Rp)"><input type="number" min="0" value={kasAwal} onChange={(e) => setKasAwal(e.target.value)} required placeholder="Contoh: 200000" /></Field>{galat && <div className="galat">{galat}</div>}<Tombol type="submit">Buka Shift</Tombol></form>
      </section>}

      <div className="subjudul-baris jarak"><h3>Riwayat Shift</h3><span className="redup">100 shift terakhir</span></div>
      <div className="tabel-wadah"><table className="tabel"><thead><tr><th>Shift</th><th>Dibuka</th><th>Ditutup</th><th>Kas Awal</th><th>Seharusnya</th><th>Aktual</th><th>Selisih</th><th>Status</th>{bolehHapusShift && <th>Aksi</th>}</tr></thead><tbody>
        {riwayat.map((s) => {
          const jumlah = s._count;
          const bolehHapus = s.status === 'TUTUP' && jumlah && jumlah.transaksi === 0 && jumlah.mutasi === 0 && jumlah.cicilan === 0;
          return (
            <tr key={s.id}>
              <td>#{s.id}<small className="blok">{s.user.nama}</small></td>
              <td>{tanggalWaktu(s.dibukaAt)}</td>
              <td>{s.ditutupAt ? tanggalWaktu(s.ditutupAt) : '-'}</td>
              <td>{rupiah(s.kasAwal)}</td>
              <td>{rupiah(s.kasSeharusnya || s.perhitungan.kasSeharusnya)}</td>
              <td>{s.kasAktual == null ? '-' : rupiah(s.kasAktual)}</td>
              <td>{s.selisih == null ? '-' : <strong className={s.selisih === 0 ? '' : 'teks-bahaya'}>{rupiah(s.selisih)}</strong>}</td>
              <td><span className={s.status === 'BUKA' ? 'status-aktif' : 'status-tutup'}>{s.status}</span></td>
              {bolehHapusShift && (
                <td>
                  {bolehHapus ? (
                    <Tombol variant="bahaya" onClick={() => { setGalatHapus(''); setHapusTarget(s); }}>Hapus</Tombol>
                  ) : (
                    <small className="redup">{s.status === 'BUKA' ? 'Sedang berjalan' : 'Memiliki riwayat'}</small>
                  )}
                </td>
              )}
            </tr>
          );
        })}
        {riwayat.length === 0 && <tr><td colSpan={bolehHapusShift ? 9 : 8} className="kosong">Belum ada riwayat shift.</td></tr>}
      </tbody></table></div>


      {hapusTarget && <Modal judul={`Hapus Riwayat Shift #${hapusTarget.id}?`} onTutup={() => { if (!hapusMemproses) { setHapusTarget(null); setGalatHapus(''); } }}>
        <div className="form">
          <p>Anda akan menghapus riwayat shift yang sudah ditutup.</p>
          <p className="teks-bahaya"><strong>Tindakan ini tidak dapat dibatalkan.</strong></p>
          <p className="redup">Penghapusan hanya diizinkan untuk shift kosong yang tidak memiliki transaksi, cicilan, atau mutasi kas. Shift yang memiliki catatan keuangan harus tetap disimpan untuk menjaga riwayat dan rekonsiliasi.</p>
          {galatHapus && <div className="galat">{galatHapus}</div>}
          <div className="aksi kanan">
            <Tombol type="button" variant="garis" disabled={hapusMemproses} onClick={() => { setHapusTarget(null); setGalatHapus(''); }}>Batal</Tombol>
            <Tombol type="button" variant="bahaya" disabled={hapusMemproses} onClick={hapusShift}>{hapusMemproses ? 'Menghapus...' : 'Ya, Hapus Shift'}</Tombol>
          </div>
        </div>
      </Modal>}

      {modalTutup && <Modal judul="Tutup Shift & Rekonsiliasi" onTutup={() => setModalTutup(false)}>
        <form className="form" onSubmit={tutup}>
          <div className="info-tagihan"><span>Kas seharusnya</span><strong>{rupiah(hitung.kasSeharusnya)}</strong><small>Hitung seluruh uang tunai yang seharusnya ada pada laci kas.</small></div>
          <Field label="Kas fisik aktual (Rp)"><input type="number" min="0" value={kasAktual} onChange={(e) => setKasAktual(e.target.value)} required /></Field>
          {kasAktual !== '' && <div className="selisih-pratinjau"><span>Selisih kas</span><strong className={Number(kasAktual) - hitung.kasSeharusnya === 0 ? '' : 'teks-bahaya'}>{rupiah(Number(kasAktual) - hitung.kasSeharusnya)}</strong></div>}
          <Field label="Catatan penutupan (opsional)"><textarea rows="2" value={catatan} onChange={(e) => setCatatan(e.target.value)} /></Field>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan"><Tombol type="button" variant="garis" onClick={() => setModalTutup(false)}>Batal</Tombol><Tombol type="submit">Konfirmasi Tutup Shift</Tombol></div>
        </form>
      </Modal>}
    </>
  );
}
