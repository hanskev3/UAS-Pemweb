import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';
import { Field, Tombol } from '../components/ui.jsx';

export default function Pengaturan() {
  const toast = useToast();
  const [f, setF] = useState(null);

  useEffect(() => {
    api
      .get('/settings')
      .then(setF)
      .catch((e) => toast(e.message, 'galat'));
  }, [toast]);

  if (!f) return <p className="memuat">Memuat...</p>;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  async function simpan(e) {
    e.preventDefault();
    try {
      const { id: _id, updatedAt: _u, ...isi } = f;
      const hasil = await api.put('/settings', {
        ...isi,
        telepon: isi.telepon || null,
        pajakPersen: Number(isi.pajakPersen),
        serviceCharge: Number(isi.serviceCharge),
        ukuranPrinter: Number(isi.ukuranPrinter),
      });
      setF(hasil);
      toast('Pengaturan toko disimpan');
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  return (
    <>
      <h2>Pengaturan Toko</h2>
      <form onSubmit={simpan} className="form lebar">
        <Field label="Nama toko">
          <input value={f.namaToko} onChange={set('namaToko')} required />
        </Field>
        <Field label="Alamat">
          <input value={f.alamat} onChange={set('alamat')} />
        </Field>
        <Field label="Telepon">
          <input value={f.telepon || ''} onChange={set('telepon')} />
        </Field>
        <div className="dua-kolom">
          <Field label="Pajak (%)">
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={f.pajakPersen}
              onChange={set('pajakPersen')}
            />
          </Field>
          <Field label="Service charge (%)">
            <input
              type="number"
              min="0"
              max="100"
              step="0.1"
              value={f.serviceCharge}
              onChange={set('serviceCharge')}
            />
          </Field>
        </div>
        <Field label="Ukuran printer struk">
          <select value={f.ukuranPrinter} onChange={set('ukuranPrinter')}>
            <option value={58}>58 mm</option>
            <option value={80}>80 mm</option>
          </select>
        </Field>
        <Field label="Footer struk">
          <textarea rows={2} value={f.footerStruk} onChange={set('footerStruk')} />
        </Field>
        <Tombol type="submit">Simpan</Tombol>
      </form>
    </>
  );
}
