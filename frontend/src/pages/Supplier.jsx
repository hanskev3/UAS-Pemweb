import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tabel, Tombol } from '../components/ui.jsx';

const KOSONG = { nama: '', kontak: '', telepon: '', alamat: '', catatan: '' };

export default function Supplier() {
  const toast = useToast();
  const [data, setData] = useState([]);
  const [cari, setCari] = useState('');
  const [form, setForm] = useState(null);
  const [galat, setGalat] = useState('');

  const muat = useCallback(() => {
    const qs = cari.trim() ? `?q=${encodeURIComponent(cari.trim())}` : '';
    api
      .get(`/supplier${qs}`)
      .then(setData)
      .catch((e) => toast(e.message, 'galat'));
  }, [cari, toast]);

  useEffect(() => {
    muat();
  }, [muat]);

  async function simpan(e) {
    e.preventDefault();
    setGalat('');
    try {
      const payload = {
        nama: form.nama.trim(),
        kontak: form.kontak.trim() || null,
        telepon: form.telepon.trim() || null,
        alamat: form.alamat.trim() || null,
        catatan: form.catatan.trim() || null,
      };
      if (form.id) {
        await api.put(`/supplier/${form.id}`, payload);
        toast('Supplier diperbarui');
      } else {
        await api.post('/supplier', payload);
        toast('Supplier ditambahkan');
      }
      setForm(null);
      muat();
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function ubahAktif(s) {
    try {
      await api.put(`/supplier/${s.id}`, { aktif: !s.aktif });
      toast(s.aktif ? 'Supplier dinonaktifkan' : 'Supplier diaktifkan');
      muat();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  return (
    <>
      <div className="judul-baris">
        <h2>Daftar Supplier</h2>
        <Tombol onClick={() => (setGalat(''), setForm(KOSONG))}>Tambah Supplier</Tombol>
      </div>

      <div className="filter-bar">
        <input
          placeholder="Cari nama supplier / sales / telepon..."
          value={cari}
          onChange={(e) => setCari(e.target.value)}
        />
      </div>

      <Tabel
        data={data}
        kosong="Belum ada data supplier"
        kolom={[
          { judul: 'Nama Supplier', render: (s) => <strong>{s.nama}</strong> },
          { judul: 'Kontak / Sales', render: (s) => s.kontak || '-' },
          { judul: 'Telepon', render: (s) => s.telepon || '-' },
          { judul: 'Alamat', render: (s) => s.alamat || '-' },
          { judul: 'Catatan', render: (s) => s.catatan || '-' },
          { judul: 'Status', render: (s) => (s.aktif ? 'Aktif' : 'Nonaktif') },
          {
            judul: 'Aksi',
            render: (s) => (
              <div className="aksi">
                <Tombol
                  variant="garis"
                  onClick={() => (
                    setGalat(''),
                    setForm({
                      id: s.id,
                      nama: s.nama,
                      kontak: s.kontak || '',
                      telepon: s.telepon || '',
                      alamat: s.alamat || '',
                      catatan: s.catatan || '',
                    })
                  )}
                >
                  Ubah
                </Tombol>
                <Tombol variant={s.aktif ? 'bahaya' : 'garis'} onClick={() => ubahAktif(s)}>
                  {s.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                </Tombol>
              </div>
            ),
          },
        ]}
      />

      {form && (
        <Modal judul={form.id ? 'Ubah Supplier' : 'Tambah Supplier'} onTutup={() => setForm(null)}>
          <form onSubmit={simpan} className="form">
            <Field label="Nama Supplier / Agen">
              <input
                value={form.nama}
                onChange={set('nama')}
                placeholder="Contoh: Agen Beras Makmur"
                required
              />
            </Field>
            <Field label="Nama Kontak / Sales (opsional)">
              <input value={form.kontak} onChange={set('kontak')} placeholder="Contoh: Pak Budi" />
            </Field>
            <Field label="Telepon / WhatsApp (opsional)">
              <input value={form.telepon} onChange={set('telepon')} placeholder="08..." />
            </Field>
            <Field label="Alamat (opsional)">
              <input value={form.alamat} onChange={set('alamat')} />
            </Field>
            <Field label="Catatan (opsional)">
              <input
                value={form.catatan}
                onChange={set('catatan')}
                placeholder="Contoh: Kirim tiap hari Selasa & Jumat"
              />
            </Field>
            {galat && <div className="galat">{galat}</div>}
            <div className="aksi kanan">
              <Tombol type="button" variant="garis" onClick={() => setForm(null)}>
                Batal
              </Tombol>
              <Tombol type="submit">Simpan</Tombol>
            </div>
          </form>
        </Modal>
      )}
    </>
  );
}