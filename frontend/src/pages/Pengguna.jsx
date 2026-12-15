import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tabel, Tombol } from '../components/ui.jsx';

const KOSONG = { nama: '', username: '', password: '', role: 'KASIR' };

export default function Pengguna() {
  const { user: saya, punyaRole } = useAuth();
  const toast = useToast();
  const [data, setData] = useState([]);
  const [form, setForm] = useState(null); // null = tertutup; {id?} = buka
  const [galat, setGalat] = useState('');

  const muat = useCallback(
    () =>
      api
        .get('/users')
        .then(setData)
        .catch((e) => toast(e.message, 'galat')),
    [toast],
  );
  useEffect(() => {
    muat();
  }, [muat]);

  const roleBoleh = punyaRole('OWNER') ? ['OWNER', 'ADMIN', 'KASIR'] : ['ADMIN', 'KASIR'];

  async function simpan(e) {
    e.preventDefault();
    setGalat('');
    try {
      if (form.id) {
        const { id, username: _u, ...sisa } = form;
        if (!sisa.password) delete sisa.password;
        await api.put(`/users/${id}`, sisa);
      } else {
        await api.post('/users', form);
      }
      toast('Data pengguna disimpan');
      setForm(null);
      muat();
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function ubahAktif(u) {
    try {
      await api.put(`/users/${u.id}`, { aktif: !u.aktif });
      toast(u.aktif ? 'Pengguna dinonaktifkan' : 'Pengguna diaktifkan');
      muat();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const dikelola = (u) => u.role !== 'OWNER' || punyaRole('OWNER');

  return (
    <>
      <div className="judul-baris">
        <h2>Pengguna</h2>
        <Tombol onClick={() => (setGalat(''), setForm(KOSONG))}>Tambah Pengguna</Tombol>
      </div>
      <Tabel
        data={data}
        kolom={[
          { judul: 'Nama', render: (u) => u.nama },
          { judul: 'Username', render: (u) => u.username },
          {
            judul: 'Role',
            render: (u) => <span className={`lencana role-${u.role}`}>{u.role}</span>,
          },
          { judul: 'Status', render: (u) => (u.aktif ? 'Aktif' : 'Nonaktif') },
          {
            judul: 'Aksi',
            render: (u) =>
              dikelola(u) && (
                <div className="aksi">
                  <Tombol
                    variant="garis"
                    onClick={() => (
                      setGalat(''),
                      setForm({
                        id: u.id,
                        nama: u.nama,
                        username: u.username,
                        role: u.role,
                        password: '',
                      })
                    )}
                  >
                    Ubah
                  </Tombol>
                  {u.id !== saya.id && (
                    <Tombol variant={u.aktif ? 'bahaya' : 'garis'} onClick={() => ubahAktif(u)}>
                      {u.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                    </Tombol>
                  )}
                </div>
              ),
          },
        ]}
      />
      {form && (
        <Modal judul={form.id ? 'Ubah Pengguna' : 'Tambah Pengguna'} onTutup={() => setForm(null)}>
          <form onSubmit={simpan} className="form">
            <Field label="Nama">
              <input value={form.nama} onChange={set('nama')} required />
            </Field>
            <Field label="Username">
              <input
                value={form.username}
                onChange={set('username')}
                disabled={Boolean(form.id)}
                required
                minLength={3}
              />
            </Field>
            <Field label={form.id ? 'Password baru (kosongkan jika tidak diubah)' : 'Password'}>
              <input
                type="password"
                value={form.password}
                onChange={set('password')}
                required={!form.id}
                minLength={6}
              />
            </Field>
            <Field label="Role">
              <select value={form.role} onChange={set('role')} disabled={form.id === saya.id}>
                {roleBoleh.map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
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
