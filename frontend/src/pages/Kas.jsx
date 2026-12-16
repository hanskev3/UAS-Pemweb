import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { rupiah, tanggalWaktu } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tombol } from '../components/ui.jsx';

const KATEGORI = ['Beli es', 'Bayar listrik', 'Transportasi', 'Perlengkapan toko', 'Setoran kas', 'Pemasukan lain', 'Pengeluaran lain'];

export default function Kas() {
  const toast = useToast();
  const [data, setData] = useState([]);
  const [shiftId, setShiftId] = useState(null);
  const [tipe, setTipe] = useState('KELUAR');
  const [jumlah, setJumlah] = useState('');
  const [kategori, setKategori] = useState('Beli es');
  const [keterangan, setKeterangan] = useState('');
  const [galat, setGalat] = useState('');
  const [hapusTarget, setHapusTarget] = useState(null);
  const [hapusMemproses, setHapusMemproses] = useState(false);

  const muat = useCallback(() => {
    api.get('/kas').then((res) => { setData(res.data || []); setShiftId(res.shiftAktifId); }).catch((e) => toast(e.message, 'galat'));
  }, [toast]);
  useEffect(() => { muat(); }, [muat]);

  async function simpan(e) {
    e.preventDefault(); setGalat('');
    try {
      await api.post('/kas', { tipe, jumlah: Number(jumlah), kategori: kategori.trim(), keterangan: keterangan.trim() || null });
      toast(tipe === 'MASUK' ? 'Kas masuk berhasil dicatat' : 'Kas keluar berhasil dicatat');
      setJumlah(''); setKeterangan(''); muat();
    } catch (e2) { setGalat(e2.message); }
  }

  async function hapusMutasi() {
    if (!hapusTarget) return;
    setHapusMemproses(true);
    try {
      await api.delete(`/kas/${hapusTarget.id}`);
      toast('Mutasi kas berhasil dihapus');
      setHapusTarget(null);
      muat();
    } catch (e) {
      toast(e.message, 'galat');
    } finally {
      setHapusMemproses(false);
    }
  }

  const totalMasuk = data.filter((m) => m.tipe === 'MASUK').reduce((n, m) => n + m.jumlah, 0);
  const totalKeluar = data.filter((m) => m.tipe === 'KELUAR').reduce((n, m) => n + m.jumlah, 0);

  return (
    <>
      <div className="judul-baris"><div><h2>Kas Masuk & Keluar</h2><p className="redup">Catat pemasukan dan pengeluaran di luar transaksi penjualan.</p></div><Tombol variant="garis" onClick={muat}>Segarkan</Tombol></div>
      {!shiftId && <div className="peringatan-hutang">Belum ada shift aktif. Buka shift terlebih dahulu pada menu Shift Kas sebelum mencatat kas masuk atau keluar.</div>}
      <div className="ringkas-kartu-grid tiga"><div className="ringkas-kartu"><small>{shiftId ? 'Kas masuk shift aktif' : 'Kas masuk riwayat terakhir'}</small><strong>{rupiah(totalMasuk)}</strong></div><div className="ringkas-kartu"><small>{shiftId ? 'Kas keluar shift aktif' : 'Kas keluar riwayat terakhir'}</small><strong>{rupiah(totalKeluar)}</strong></div><div className="ringkas-kartu"><small>{shiftId ? 'Selisih mutasi shift' : 'Selisih mutasi riwayat'}</small><strong>{rupiah(totalMasuk - totalKeluar)}</strong></div></div>
      <section className="panel kas-form-panel">
        <h3>Tambah Pencatatan Kas</h3>
        <div className="chip-baris"><button type="button" className={`chip ${tipe === 'MASUK' ? 'aktif' : ''}`} onClick={() => { setTipe('MASUK'); setKategori('Pemasukan lain'); }}>Kas Masuk</button><button type="button" className={`chip ${tipe === 'KELUAR' ? 'aktif' : ''}`} onClick={() => { setTipe('KELUAR'); setKategori('Beli es'); }}>Kas Keluar</button></div>
        <form className="form kas-form" onSubmit={simpan}>
          <Field label="Jumlah (Rp)"><input type="number" min="1" value={jumlah} onChange={(e) => setJumlah(e.target.value)} required placeholder="Masukkan jumlah" /></Field>
          <Field label="Kategori"><input list="kategori-kas" value={kategori} onChange={(e) => setKategori(e.target.value)} required /><datalist id="kategori-kas">{KATEGORI.map((k) => <option key={k} value={k} />)}</datalist></Field>
          <Field label="Keterangan"><input value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder={tipe === 'KELUAR' ? 'Contoh: Pembelian es batu untuk hari ini' : 'Keterangan sumber uang'} /></Field>
          {galat && <div className="galat">{galat}</div>}
          <div><Tombol type="submit" disabled={!shiftId}>{tipe === 'MASUK' ? 'Simpan Kas Masuk' : 'Simpan Kas Keluar'}</Tombol></div>
        </form>
      </section>
      <div className="subjudul-baris jarak"><h3>Riwayat Mutasi Kas</h3><span className="redup">{shiftId ? `${data.length} catatan pada shift aktif` : `${data.length} catatan terakhir · shift sudah ditutup`}</span></div>
      <div className="tabel-wadah"><table className="tabel"><thead><tr><th>Waktu</th><th>Shift</th><th>Jenis</th><th>Kategori</th><th>Keterangan</th><th>Petugas</th><th>Jumlah</th><th>Aksi</th></tr></thead><tbody>
        {data.map((m) => <tr key={m.id}>
          <td>{tanggalWaktu(m.createdAt)}</td>
          <td>#{m.shift?.id || shiftId || '-'}</td>
          <td><span className={m.tipe === 'MASUK' ? 'lencana-masuk' : 'lencana-keluar'}>{m.tipe}</span></td>
          <td>{m.kategori}</td>
          <td>{m.keterangan || '-'}</td>
          <td>{m.user?.nama || '-'}</td>
          <td><strong className={m.tipe === 'MASUK' ? 'teks-masuk' : 'teks-bahaya'}>{m.tipe === 'MASUK' ? '+' : '-'}{rupiah(m.jumlah)}</strong></td>
          <td>{m.shift?.status === 'BUKA' ? <Tombol variant="bahaya" onClick={() => setHapusTarget(m)}>Hapus</Tombol> : <small className="redup">Terkunci</small>}</td>
        </tr>)}
        {data.length === 0 && <tr><td colSpan="8" className="kosong">Belum ada pencatatan kas masuk atau keluar.</td></tr>}
      </tbody></table></div>

      {hapusTarget && <Modal judul="Hapus Mutasi Kas?" onTutup={() => { if (!hapusMemproses) setHapusTarget(null); }}>
        <div className="form">
          <p>Hapus pencatatan <strong>{hapusTarget.tipe}</strong> sebesar <strong>{rupiah(hapusTarget.jumlah)}</strong> untuk kategori <strong>{hapusTarget.kategori}</strong>?</p>
          <p className="teks-bahaya"><strong>Tindakan ini tidak dapat dibatalkan.</strong></p>
          <p className="redup">Mutasi hanya dapat dihapus selama shift masih terbuka. Setelah shift ditutup dan direkonsiliasi, catatan dikunci agar laporan kas tidak berubah.</p>
          <div className="aksi kanan">
            <Tombol type="button" variant="garis" disabled={hapusMemproses} onClick={() => setHapusTarget(null)}>Batal</Tombol>
            <Tombol type="button" variant="bahaya" disabled={hapusMemproses} onClick={hapusMutasi}>{hapusMemproses ? 'Menghapus...' : 'Ya, Hapus Mutasi'}</Tombol>
          </div>
        </div>
      </Modal>}
    </>
  );
}
