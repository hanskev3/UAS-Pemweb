import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { rupiah, tanggalWaktu } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tombol } from '../components/ui.jsx';

export default function Hutang() {
  const toast = useToast();
  const [ringkasan, setRingkasan] = useState({ data: [], totalHutang: 0, totalJatuhTempo: 0, jumlahJatuhTempo: 0 });
  const [cari, setCari] = useState('');
  const [filter, setFilter] = useState('SEMUA');
  const [tagihan, setTagihan] = useState(null);
  const [jumlah, setJumlah] = useState('');
  const [catatan, setCatatan] = useState('');
  const [metode, setMetode] = useState('TUNAI');
  const [galat, setGalat] = useState('');

  const muat = useCallback(() => {
    api.get(`/hutang?q=${encodeURIComponent(cari)}`).then(setRingkasan).catch((e) => toast(e.message, 'galat'));
  }, [cari, toast]);
  useEffect(() => { muat(); }, [muat]);

  const data = ringkasan.data.filter((t) => filter === 'SEMUA' || (filter === 'JATUH_TEMPO' ? (t.terlambat || t.segeraJatuhTempo) : !(t.terlambat || t.segeraJatuhTempo)));

  async function bayar(e) {
    e.preventDefault();
    setGalat('');
    try {
      await api.post(`/hutang/${tagihan.id}/cicilan`, { jumlah: Number(jumlah), metode, catatan: catatan.trim() || null });
      toast('Pembayaran cicilan berhasil dicatat');
      setTagihan(null); setJumlah(''); setCatatan(''); setMetode('TUNAI');
      muat();
    } catch (e2) { setGalat(e2.message); }
  }

  return (
    <>
      <div className="judul-baris"><div><h2>Hutang Pelanggan</h2><p className="redup">Pantau tagihan, pembayaran cicilan, dan jatuh tempo.</p></div></div>
      <div className="ringkas-kartu-grid tiga">
        <div className="ringkas-kartu"><small>Total sisa hutang</small><strong>{rupiah(ringkasan.totalHutang)}</strong></div>
        <div className="ringkas-kartu"><small>Sudah jatuh tempo</small><strong className="teks-bahaya">{rupiah(ringkasan.totalJatuhTempo)}</strong></div>
        <div className="ringkas-kartu"><small>Tagihan terlambat</small><strong>{ringkasan.jumlahJatuhTempo}</strong></div>
      </div>
      {ringkasan.jumlahJatuhTempo > 0 && <div className="peringatan-hutang"><strong>Pengingat:</strong> ada {ringkasan.jumlahJatuhTempo} tagihan yang sudah atau akan jatuh tempo dalam 3 hari. Hubungi pelanggan untuk konfirmasi pembayaran.</div>}
      <div className="filter-bar">
        <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama pelanggan atau telepon..." />
        <select value={filter} onChange={(e) => setFilter(e.target.value)}><option value="SEMUA">Semua tagihan</option><option value="JATUH_TEMPO">Jatuh tempo dekat / terlambat</option><option value="BELUM">Belum jatuh tempo</option></select>
      </div>
      <div className="tabel-wadah">
        <table className="tabel"><thead><tr><th>No. Transaksi</th><th>Pelanggan</th><th>Tanggal</th><th>Jatuh Tempo</th><th>Hutang Awal</th><th>Sudah Dibayar</th><th>Sisa</th><th>Aksi</th></tr></thead><tbody>
          {data.map((t) => <tr key={t.id} className={t.terlambat ? 'baris-terlambat' : ''}>
            <td><strong>{t.noStruk}</strong><small className="blok">{t.cicilan.length} pembayaran cicilan</small></td>
            <td>{t.pelanggan.nama}<small className="blok">{t.pelanggan.telepon || '-'}</small></td>
            <td>{tanggalWaktu(t.createdAt)}</td>
            <td>{t.jatuhTempo ? <span className={t.terlambat ? 'teks-bahaya' : ''}>{new Date(t.jatuhTempo).toLocaleDateString('id-ID')}</span> : 'Belum ditentukan'}{t.terlambat && <small className="blok teks-bahaya">Lewat jatuh tempo</small>}{t.segeraJatuhTempo && <small className="blok">Segera jatuh tempo</small>}</td>
            <td>{rupiah(t.hutang)}</td><td>{rupiah(t.totalCicilan + t.potongRetur)}</td><td><strong>{rupiah(t.sisa)}</strong></td>
            <td><Tombol onClick={() => { setTagihan(t); setJumlah(String(t.sisa)); setCatatan(''); setMetode('TUNAI'); setGalat(''); }}>Bayar Cicilan</Tombol></td>
          </tr>)}
          {data.length === 0 && <tr><td colSpan="8" className="kosong">Tidak ada tagihan untuk filter ini.</td></tr>}
        </tbody></table>
      </div>
      {tagihan && <Modal judul="Pembayaran Cicilan Hutang" onTutup={() => setTagihan(null)}>
        <form className="form" onSubmit={bayar}>
          <div className="info-tagihan"><strong>{tagihan.pelanggan.nama}</strong><span>{tagihan.noStruk}</span><strong>Sisa hutang: {rupiah(tagihan.sisa)}</strong></div>
          <Field label="Jumlah pembayaran (Rp)"><input type="number" min="1" max={tagihan.sisa} value={jumlah} onChange={(e) => setJumlah(e.target.value)} required /></Field>
          <Field label="Metode pembayaran"><select value={metode} onChange={(e) => setMetode(e.target.value)}><option value="TUNAI">Tunai</option><option value="QRIS">QRIS</option><option value="TRANSFER">Transfer</option><option value="KARTU">Kartu</option></select></Field>
          <Field label="Catatan (opsional)"><textarea rows="2" value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Contoh: Pembayaran cicilan pertama" /></Field>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan"><Tombol type="button" variant="garis" onClick={() => setTagihan(null)}>Batal</Tombol><Tombol type="submit">Simpan Pembayaran</Tombol></div>
        </form>
      </Modal>}
    </>
  );
}
