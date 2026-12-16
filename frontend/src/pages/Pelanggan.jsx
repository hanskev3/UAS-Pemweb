import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { rupiah, tanggalWaktu } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tombol } from '../components/ui.jsx';

const FORM_KOSONG = { nama: '', telepon: '', alamat: '', isMember: false };
const VOUCHER_KOSONG = { nama: '', nilai: '', berlakuSampai: '' };

export default function Pelanggan() {
  const toast = useToast();
  const [data, setData] = useState([]);
  const [cari, setCari] = useState('');
  const [dipilih, setDipilih] = useState(null);
  const [detail, setDetail] = useState(null);
  const [form, setForm] = useState(null);
  const [formVoucher, setFormVoucher] = useState(null);
  const [hapusTarget, setHapusTarget] = useState(null);
  const [hapusMemproses, setHapusMemproses] = useState(false);
  const [galat, setGalat] = useState('');

  const muat = useCallback(() => {
    api.get(`/pelanggan?q=${encodeURIComponent(cari)}&aktif=semua`)
      .then((res) => {
        setData(res);
        setDipilih((sebelumnya) => sebelumnya && !res.some((p) => p.id === sebelumnya) ? null : sebelumnya);
      })
      .catch((e) => toast(e.message, 'galat'));
  }, [cari, toast]);

  const muatDetail = useCallback((id) => {
    setDetail(null);
    api.get(`/pelanggan/${id}`).then(setDetail).catch((e) => toast(e.message, 'galat'));
  }, [toast]);

  useEffect(() => { muat(); }, [muat]);
  useEffect(() => {
    if (dipilih) muatDetail(dipilih);
    else setDetail(null);
  }, [dipilih, muatDetail]);

  function bukaForm(p = null) {
    setGalat('');
    setForm(p ? {
      id: p.id, nama: p.nama, telepon: p.telepon || '', alamat: p.alamat || '', isMember: p.isMember,
    } : { ...FORM_KOSONG });
  }

  async function simpan(e) {
    e.preventDefault();
    setGalat('');
    try {
      const payload = { nama: form.nama.trim(), telepon: form.telepon.trim() || null, alamat: form.alamat.trim() || null, isMember: form.isMember };
      const hasil = form.id ? await api.put(`/pelanggan/${form.id}`, payload) : await api.post('/pelanggan', payload);
      toast(form.id ? 'Data pelanggan diperbarui' : 'Pelanggan ditambahkan');
      setForm(null);
      await muat();
      setDipilih(hasil.id);
    } catch (e2) { setGalat(e2.message); }
  }

  async function ubahAktif(p) {
    try {
      if (p.aktif) await api.delete(`/pelanggan/${p.id}`);
      else await api.put(`/pelanggan/${p.id}`, { aktif: true });
      toast(p.aktif ? 'Pelanggan diarsipkan' : 'Pelanggan diaktifkan');
      muat();
      if (dipilih === p.id) muatDetail(p.id);
    } catch (e) { toast(e.message, 'galat'); }
  }

  async function hapusPermanen() {
    if (!hapusTarget) return;
    setHapusMemproses(true);
    setGalat('');
    try {
      await api.delete(`/pelanggan/${hapusTarget.id}/permanen`);
      const idTerhapus = hapusTarget.id;
      setHapusTarget(null);
      if (dipilih === idTerhapus) setDipilih(null);
      toast('Pelanggan berhasil dihapus permanen');
      await muat();
    } catch (e) {
      setGalat(e.message);
    } finally {
      setHapusMemproses(false);
    }
  }

  async function simpanVoucher(e) {
    e.preventDefault();
    setGalat('');
    try {
      await api.post(`/pelanggan/${detail.id}/voucher`, {
        nama: formVoucher.nama.trim(), nilai: Number(formVoucher.nilai) || 0,
        berlakuSampai: formVoucher.berlakuSampai ? new Date(`${formVoucher.berlakuSampai}T23:59:59+07:00`).toISOString() : null,
      });
      toast('Voucher berhasil dibuat');
      setFormVoucher(null);
      muatDetail(detail.id);
    } catch (e2) { setGalat(e2.message); }
  }

  async function ubahStatusVoucher(voucher, status) {
    try {
      await api.put(`/pelanggan/${detail.id}/voucher/${voucher.id}`, { status });
      toast('Status voucher diperbarui');
      muatDetail(detail.id);
    } catch (e) { toast(e.message, 'galat'); }
  }

  return (
    <>
      <div className="judul-baris">
        <div><h2>Pelanggan & Member</h2><p className="redup">Kelola pelanggan, riwayat belanja, poin, dan voucher.</p></div>
        <Tombol onClick={() => bukaForm()}>Tambah Pelanggan</Tombol>
      </div>
      <div className="filter-bar">
        <input value={cari} onChange={(e) => setCari(e.target.value)} placeholder="Cari nama, telepon, atau kode member..." />
        <span className="redup">{data.length} pelanggan</span>
      </div>

      <div className="pelanggan-layout">
        <section className="panel pelanggan-panel">
          <h3>Daftar Pelanggan</h3>
          <div className="pelanggan-list">
            {data.map((p) => (
              <button key={p.id} className={`pelanggan-baris ${dipilih === p.id ? 'terpilih' : ''}`} onClick={() => setDipilih(p.id)}>
                <span className="pelanggan-inisial">{p.nama.slice(0, 1).toUpperCase()}</span>
                <span className="pelanggan-identitas"><strong>{p.nama}</strong><small>{p.telepon || 'Tidak ada nomor telepon'} · {p._count?.transaksi || 0} transaksi</small></span>
                <span className="pelanggan-saldo"><strong>{rupiah(p.hutang)}</strong><small>{p.isMember ? `Member · ${p.poin} poin` : 'Non-member'}</small></span>
              </button>
            ))}
            {data.length === 0 && <p className="kosong">Belum ada data pelanggan.</p>}
          </div>
        </section>

        <section className="panel pelanggan-panel">
          {!detail ? <div className="kosong-detail"><strong>Pilih pelanggan</strong><span className="redup">Detail, riwayat transaksi, dan voucher akan tampil di sini.</span></div> : (
            <>
              <div className="detail-pelanggan-kepala">
                <div><h3>{detail.nama}</h3><p className="redup">{detail.telepon || 'Nomor telepon belum diisi'} · {detail.alamat || 'Alamat belum diisi'}</p></div>
                <div className="aksi">
                  <Tombol variant="garis" onClick={() => bukaForm(detail)}>Ubah</Tombol>
                  <Tombol variant="garis" onClick={() => ubahAktif(detail)}>{detail.aktif ? 'Arsipkan' : 'Aktifkan'}</Tombol>
                  {(detail._count?.transaksi || 0) === 0 && detail.hutang === 0 && (detail._count?.cicilan || 0) === 0 && (
                    <Tombol variant="bahaya" onClick={() => { setGalat(''); setHapusTarget(detail); }}>Hapus</Tombol>
                  )}
                </div>
              </div>
              {((detail._count?.transaksi || 0) > 0 || detail.hutang !== 0 || (detail._count?.cicilan || 0) > 0) && (
                <p className="catatan-info">Pelanggan ini memiliki riwayat transaksi, cicilan, atau saldo keuangan, sehingga hanya dapat diarsipkan. Penghapusan permanen tidak tersedia.</p>
              )}
              <div className="ringkas-kartu-grid">
                <div className="ringkas-kartu"><small>Saldo hutang</small><strong>{rupiah(detail.hutang)}</strong></div>
                <div className="ringkas-kartu"><small>Status member</small><strong>{detail.isMember ? 'Member' : 'Reguler'}</strong></div>
                <div className="ringkas-kartu"><small>Poin</small><strong>{detail.poin.toLocaleString('id-ID')}</strong></div>
              </div>
              {detail.isMember && <p className="catatan-info">Kode member: <strong>{detail.kodeMember}</strong> · Mendapat 1 poin setiap Rp10.000 transaksi selesai.</p>}
              <div className="subjudul-baris"><h3>Riwayat Belanja</h3><span className="redup">Maks. 50 transaksi terakhir</span></div>
              <div className="riwayat-pelanggan">
                {detail.transaksi.map((t) => (
                  <div className="riwayat-pelanggan-item" key={t.id}>
                    <div><strong>{t.noStruk}</strong><small>{tanggalWaktu(t.createdAt)} · {t.status}</small><small>{t.item.map((i) => `${i.nama} × ${i.qty}`).join(', ')}</small></div>
                    <div className="riwayat-pelanggan-total"><strong>{rupiah(t.total)}</strong>{t.hutang > 0 && <small className="teks-bahaya">Hutang awal {rupiah(t.hutang)}</small>}</div>
                  </div>
                ))}
                {detail.transaksi.length === 0 && <p className="redup">Belum ada riwayat belanja.</p>}
              </div>
              <div className="subjudul-baris jarak"><h3>Voucher</h3><Tombol variant="garis" onClick={() => { setGalat(''); setFormVoucher({ ...VOUCHER_KOSONG }); }}>Buat Voucher</Tombol></div>
              <div className="tabel-wadah">
                <table className="tabel"><thead><tr><th>Kode</th><th>Nama</th><th>Nilai</th><th>Status</th><th>Aksi</th></tr></thead><tbody>
                  {detail.voucher.map((v) => <tr key={v.id}><td>{v.kode}</td><td>{v.nama}<small className="blok">{v.berlakuSampai ? `Berlaku sampai ${new Date(v.berlakuSampai).toLocaleDateString('id-ID')}` : 'Tanpa batas tanggal'}</small></td><td>{rupiah(v.nilai)}</td><td>{v.status}</td><td>{v.status === 'AKTIF' && <Tombol variant="garis" onClick={() => ubahStatusVoucher(v, 'DIGUNAKAN')}>Tandai digunakan</Tombol>}</td></tr>)}
                  {detail.voucher.length === 0 && <tr><td colSpan="5" className="kosong">Belum ada voucher.</td></tr>}
                </tbody></table>
              </div>
              <div className="detail-catatan">Terdaftar sejak {tanggalWaktu(detail.createdAt)} · {detail.aktif ? 'Aktif' : 'Diarsipkan'}</div>
            </>
          )}
        </section>
      </div>

      {form && <Modal judul={form.id ? 'Ubah Pelanggan' : 'Tambah Pelanggan'} onTutup={() => setForm(null)}>
        <form className="form" onSubmit={simpan}>
          <Field label="Nama pelanggan"><input value={form.nama} onChange={(e) => setForm({ ...form, nama: e.target.value })} required maxLength="120" /></Field>
          <Field label="Nomor telepon / WhatsApp"><input value={form.telepon} onChange={(e) => setForm({ ...form, telepon: e.target.value })} /></Field>
          <Field label="Alamat"><textarea rows="2" value={form.alamat} onChange={(e) => setForm({ ...form, alamat: e.target.value })} /></Field>
          <label className="checkbox-baris"><input type="checkbox" checked={form.isMember} onChange={(e) => setForm({ ...form, isMember: e.target.checked })} /> Daftarkan sebagai member</label>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan"><Tombol type="button" variant="garis" onClick={() => setForm(null)}>Batal</Tombol><Tombol type="submit">Simpan</Tombol></div>
        </form>
      </Modal>}

      {hapusTarget && <Modal judul="Hapus pelanggan permanen?" onTutup={() => { if (!hapusMemproses) { setHapusTarget(null); setGalat(''); } }}>
        <div className="form">
          <p>Anda akan menghapus pelanggan <strong>{hapusTarget.nama}</strong> secara permanen.</p>
          <p className="teks-bahaya"><strong>Tindakan ini tidak dapat dibatalkan.</strong></p>
          <p className="redup">Voucher milik pelanggan ini juga akan ikut dihapus. Pelanggan yang memiliki transaksi, cicilan, atau saldo hutang tidak dapat dihapus permanen dan harus diarsipkan.</p>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan">
            <Tombol type="button" variant="garis" disabled={hapusMemproses} onClick={() => { setHapusTarget(null); setGalat(''); }}>Batal</Tombol>
            <Tombol type="button" variant="bahaya" disabled={hapusMemproses} onClick={hapusPermanen}>{hapusMemproses ? 'Menghapus...' : 'Ya, Hapus Permanen'}</Tombol>
          </div>
        </div>
      </Modal>}

      {formVoucher && <Modal judul="Buat Voucher Pelanggan" onTutup={() => setFormVoucher(null)}>
        <form className="form" onSubmit={simpanVoucher}>
          <Field label="Nama voucher"><input value={formVoucher.nama} onChange={(e) => setFormVoucher({ ...formVoucher, nama: e.target.value })} placeholder="Contoh: Potongan belanja" required /></Field>
          <Field label="Nilai voucher (Rp)"><input type="number" min="0" value={formVoucher.nilai} onChange={(e) => setFormVoucher({ ...formVoucher, nilai: e.target.value })} required /></Field>
          <Field label="Berlaku sampai (opsional)"><input type="date" value={formVoucher.berlakuSampai} onChange={(e) => setFormVoucher({ ...formVoucher, berlakuSampai: e.target.value })} /></Field>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan"><Tombol type="button" variant="garis" onClick={() => setFormVoucher(null)}>Batal</Tombol><Tombol type="submit">Buat Voucher</Tombol></div>
        </form>
      </Modal>}
    </>
  );
}
