import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { rupiah } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tabel, Tombol } from '../components/ui.jsx';

const SATUAN_UMUM = ['pcs', 'kg', 'ons', 'gram', 'liter', 'botol', 'sachet', 'lusin', 'dus', 'karung'];

const KOSONG = {
  nama: '',
  kode: '',
  kategoriId: '',
  hargaModal: '0',
  hargaJual: '',
  satuan: 'pcs',
  stok: '0',
  stokMinimum: '5',
  foto: '',
  varian: [],
  hargaGrosir: [],
};

export default function Produk() {
  const { punyaRole } = useAuth();
  const toast = useToast();
  const bolehEdit = punyaRole('OWNER', 'ADMIN');

  const [data, setData] = useState([]);
  const [kategori, setKategori] = useState([]);
  const [cari, setCari] = useState('');
  const [filterKategori, setFilterKategori] = useState('');
  const [hanyaMenipis, setHanyaMenipis] = useState(false);

  const [form, setForm] = useState(null);
  const [unggah, setUnggah] = useState(false);
  const [galat, setGalat] = useState('');

  const [modalKat, setModalKat] = useState(false);
  const [namaKat, setNamaKat] = useState('');
  const [editKatId, setEditKatId] = useState(null);

  const muatKategori = useCallback(() => {
    api
      .get('/kategori')
      .then(setKategori)
      .catch((e) => toast(e.message, 'galat'));
  }, [toast]);

  const muatProduk = useCallback(() => {
    const params = new URLSearchParams();
    if (cari.trim()) params.set('q', cari.trim());
    if (filterKategori) params.set('kategoriId', filterKategori);
    if (hanyaMenipis) params.set('stokMenipis', 'true');
    const qs = params.toString() ? `?${params.toString()}` : '';

    api
      .get(`/produk${qs}`)
      .then(setData)
      .catch((e) => toast(e.message, 'galat'));
  }, [cari, filterKategori, hanyaMenipis, toast]);

  useEffect(() => {
    muatKategori();
  }, [muatKategori]);

  useEffect(() => {
    muatProduk();
  }, [muatProduk]);

  function bukaTambah() {
    setGalat('');
    setForm({ ...KOSONG, varian: [], hargaGrosir: [] });
  }

  function bukaUbah(p) {
    setGalat('');
    setForm({
      id: p.id,
      nama: p.nama,
      kode: p.kode || '',
      kategoriId: p.kategoriId ? String(p.kategoriId) : '',
      hargaModal: String(p.hargaModal),
      hargaJual: String(p.hargaJual),
      satuan: p.satuan,
      stok: String(p.stok),
      stokMinimum: String(p.stokMinimum),
      foto: p.foto || '',
      varian: (p.varian || []).map((v) => ({
        nama: v.nama,
        kode: v.kode || '',
        satuan: v.satuan,
        konversi: String(v.konversi),
        hargaModal: String(v.hargaModal),
        hargaJual: String(v.hargaJual),
      })),
      hargaGrosir: (p.hargaGrosir || []).map((g) => ({
        minQty: String(g.minQty),
        harga: String(g.harga),
      })),
    });
  }

  async function unggahFoto(e) {
    const file = e.target.files?.[0];
    if (!file) return;
    setUnggah(true);
    setGalat('');
    try {
      const fd = new FormData();
      fd.append('foto', file);
      const res = await api.upload('/produk/upload-foto', fd);
      setForm((prev) => ({ ...prev, foto: res.foto }));
      toast('Foto berhasil diunggah');
    } catch (err) {
      setGalat(err.message);
    } finally {
      setUnggah(false);
    }
  }

  async function simpanProduk(e) {
    e.preventDefault();
    setGalat('');
    try {
      const payload = {
        nama: form.nama.trim(),
        kode: form.kode.trim() || null,
        kategoriId: form.kategoriId ? Number(form.kategoriId) : null,
        hargaModal: Number(form.hargaModal) || 0,
        hargaJual: Number(form.hargaJual) || 0,
        satuan: form.satuan.trim() || 'pcs',
        stokMinimum: Number(form.stokMinimum) || 0,
        foto: form.foto || null,
        varian: form.varian
          .filter((v) => v.nama.trim())
          .map((v) => ({
            nama: v.nama.trim(),
            kode: v.kode.trim() || null,
            satuan: v.satuan.trim() || 'pcs',
            konversi: Number(v.konversi) || 1,
            hargaModal: Number(v.hargaModal) || 0,
            hargaJual: Number(v.hargaJual) || 0,
          })),
        hargaGrosir: form.hargaGrosir
          .filter((g) => Number(g.minQty) >= 2)
          .map((g) => ({
            minQty: Number(g.minQty),
            harga: Number(g.harga) || 0,
          })),
      };

      if (form.id) {
        await api.put(`/produk/${form.id}`, payload);
        toast('Produk diperbarui');
      } else {
        payload.stok = Number(form.stok) || 0;
        await api.post('/produk', payload);
        toast('Produk ditambahkan');
      }

      setForm(null);
      muatProduk();
      muatKategori();
      window.dispatchEvent(new Event('stok-berubah'));
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function ubahAktif(p) {
    try {
      await api.put(`/produk/${p.id}`, { aktif: !p.aktif });
      toast(p.aktif ? 'Produk dinonaktifkan' : 'Produk diaktifkan');
      muatProduk();
      window.dispatchEvent(new Event('stok-berubah'));
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  // Kelola kategori
  async function simpanKategori(e) {
    e.preventDefault();
    if (!namaKat.trim()) return;
    try {
      if (editKatId) {
        await api.put(`/kategori/${editKatId}`, { nama: namaKat.trim() });
        toast('Kategori diperbarui');
      } else {
        await api.post('/kategori', { nama: namaKat.trim() });
        toast('Kategori ditambahkan');
      }
      setNamaKat('');
      setEditKatId(null);
      muatKategori();
      muatProduk();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  async function hapusKategori(k) {
    try {
      await api.delete(`/kategori/${k.id}`);
      toast('Kategori dihapus');
      muatKategori();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value });

  function ubahVarian(idx, key, val) {
    const salin = [...form.varian];
    salin[idx] = { ...salin[idx], [key]: val };
    setForm({ ...form, varian: salin });
  }

  function ubahGrosir(idx, key, val) {
    const salin = [...form.hargaGrosir];
    salin[idx] = { ...salin[idx], [key]: val };
    setForm({ ...form, hargaGrosir: salin });
  }

  return (
    <>
      <div className="judul-baris">
        <h2>Produk & Katalog</h2>
        {bolehEdit && (
          <div className="aksi">
            <Tombol variant="garis" onClick={() => setModalKat(true)}>
              Kelola Kategori
            </Tombol>
            <Tombol onClick={bukaTambah}>Tambah Produk</Tombol>
          </div>
        )}
      </div>

      <div className="filter-bar">
        <input
          placeholder="Cari nama / barcode..."
          value={cari}
          onChange={(e) => setCari(e.target.value)}
        />
        <select value={filterKategori} onChange={(e) => setFilterKategori(e.target.value)}>
          <option value="">Semua Kategori</option>
          {kategori.map((k) => (
            <option key={k.id} value={k.id}>
              {k.nama}
            </option>
          ))}
        </select>
        <Tombol
          variant={hanyaMenipis ? 'bahaya' : 'garis'}
          onClick={() => setHanyaMenipis((v) => !v)}
        >
          {hanyaMenipis ? 'Menampilkan: Stok Menipis' : 'Filter Stok Menipis'}
        </Tombol>
      </div>

      <Tabel
        data={data}
        kosong="Belum ada produk"
        kolom={[
          {
            judul: 'Foto',
            render: (p) =>
              p.foto ? (
                <img src={p.foto} alt={p.nama} className="foto-thumb" />
              ) : (
                <div className="foto-kosong">-</div>
              ),
          },
          {
            judul: 'Produk',
            render: (p) => (
              <div>
                <strong>{p.nama}</strong>
                <div className="teks-redup">
                  {p.kode ? `Kode: ${p.kode}` : 'Tanpa kode'}
                  {p.varian?.length > 0 && ` • ${p.varian.length} varian`}
                  {p.hargaGrosir?.length > 0 && ` • ${p.hargaGrosir.length} tingkat grosir`}
                </div>
              </div>
            ),
          },
          { judul: 'Kategori', render: (p) => p.kategori?.nama || '-' },
          {
            judul: 'Harga',
            render: (p) => (
              <div>
                <div>
                  <strong>{rupiah(p.hargaJual)}</strong> / {p.satuan}
                </div>
                <div className="teks-redup">Modal: {rupiah(p.hargaModal)}</div>
              </div>
            ),
          },
          {
            judul: 'Stok',
            render: (p) => {
              const habis = p.stok <= 0;
              const menipis = p.stok > 0 && p.stok <= p.stokMinimum;
              return (
                <div>
                  <span className={habis ? 'stok-habis' : menipis ? 'stok-menipis' : 'stok-aman'}>
                    {p.stok} {p.satuan}
                    {habis ? ' (Habis)' : menipis ? ' (Menipis)' : ''}
                  </span>
                  <div className="teks-redup">Min: {p.stokMinimum}</div>
                </div>
              );
            },
          },
          { judul: 'Status', render: (p) => (p.aktif ? 'Aktif' : 'Nonaktif') },
          {
            judul: 'Aksi',
            render: (p) =>
              bolehEdit && (
                <div className="aksi">
                  <Tombol variant="garis" onClick={() => bukaUbah(p)}>
                    Ubah
                  </Tombol>
                  <Tombol variant={p.aktif ? 'bahaya' : 'garis'} onClick={() => ubahAktif(p)}>
                    {p.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </Tombol>
                </div>
              ),
          },
        ]}
      />

      {form && (
        <div className="modal-lebar">
          <Modal judul={form.id ? 'Ubah Produk' : 'Tambah Produk'} onTutup={() => setForm(null)}>
            <form onSubmit={simpanProduk} className="form">
              <div className="form-grid-2">
                <Field label="Nama Produk">
                  <input value={form.nama} onChange={set('nama')} required />
                </Field>
                <Field label="Kode / Barcode (opsional)">
                  <input value={form.kode} onChange={set('kode')} placeholder="Contoh: BR-001" />
                </Field>
                <Field label="Kategori">
                  <select value={form.kategoriId} onChange={set('kategoriId')}>
                    <option value="">-- Tanpa Kategori --</option>
                    {kategori.map((k) => (
                      <option key={k.id} value={k.id}>
                        {k.nama}
                      </option>
                    ))}
                  </select>
                </Field>
                <Field label="Satuan Dasar">
                  <input
                    list="daftar-satuan"
                    value={form.satuan}
                    onChange={set('satuan')}
                    required
                  />
                  <datalist id="daftar-satuan">
                    {SATUAN_UMUM.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </Field>
                <Field label="Harga Modal (Rp)">
                  <input
                    type="number"
                    min="0"
                    value={form.hargaModal}
                    onChange={set('hargaModal')}
                    required
                  />
                </Field>
                <Field label="Harga Jual (Rp)">
                  <input
                    type="number"
                    min="0"
                    value={form.hargaJual}
                    onChange={set('hargaJual')}
                    required
                  />
                </Field>
                {!form.id && (
                  <Field label="Stok Awal">
                    <input
                      type="number"
                      min="0"
                      value={form.stok}
                      onChange={set('stok')}
                      required
                    />
                  </Field>
                )}
                <Field label="Stok Minimum (batas peringatan)">
                  <input
                    type="number"
                    min="0"
                    value={form.stokMinimum}
                    onChange={set('stokMinimum')}
                    required
                  />
                </Field>
              </div>

              <Field label="Foto Produk (JPG/PNG/WEBP, maks 2MB)">
                <div className="aksi">
                  {form.foto && <img src={form.foto} alt="Preview" className="foto-thumb" />}
                  <input
                    type="file"
                    accept="image/jpeg,image/png,image/webp"
                    onChange={unggahFoto}
                    disabled={unggah}
                  />
                  {form.foto && (
                    <Tombol
                      type="button"
                      variant="garis"
                      onClick={() => setForm({ ...form, foto: '' })}
                    >
                      Hapus Foto
                    </Tombol>
                  )}
                </div>
              </Field>

              <div className="sub-bagian">
                <div className="sub-bagian-kepala">
                  <strong>Varian & Multi-Satuan (misal: Dus, Karung, Ons)</strong>
                  <Tombol
                    type="button"
                    variant="garis"
                    onClick={() =>
                      setForm({
                        ...form,
                        varian: [
                          ...form.varian,
                          {
                            nama: '',
                            kode: '',
                            satuan: 'dus',
                            konversi: '1',
                            hargaModal: '0',
                            hargaJual: '0',
                          },
                        ],
                      })
                    }
                  >
                    + Varian
                  </Tombol>
                </div>
                {form.varian.length === 0 && (
                  <p className="teks-redup">Belum ada varian (opsional).</p>
                )}
                               {form.varian.map((v, idx) => (
                  <div key={idx} className="kartu-varian">
                    <label className="field-mini">
                      <span>Nama Varian</span>
                      <input
                        placeholder="cth: 1 Dus / 1/2 Kg"
                        value={v.nama}
                        onChange={(e) => ubahVarian(idx, 'nama', e.target.value)}
                        required
                      />
                    </label>
                    <label className="field-mini">
                      <span>Satuan</span>
                      <input
                        placeholder="dus / ons / kg"
                        value={v.satuan}
                        onChange={(e) => ubahVarian(idx, 'satuan', e.target.value)}
                        required
                      />
                    </label>
                    <label className="field-mini">
                      <span>Konversi (isi)</span>
                      <input
                        type="number"
                        step="any"
                        min="0.01"
                        placeholder="cth: 12"
                        value={v.konversi}
                        onChange={(e) => ubahVarian(idx, 'konversi', e.target.value)}
                        required
                      />
                    </label>
                    <label className="field-mini">
                      <span>Harga Modal (Rp)</span>
                      <input
                        type="number"
                        min="0"
                        value={v.hargaModal}
                        onChange={(e) => ubahVarian(idx, 'hargaModal', e.target.value)}
                      />
                    </label>
                    <label className="field-mini">
                      <span>Harga Jual (Rp)</span>
                      <input
                        type="number"
                        min="0"
                        value={v.hargaJual}
                        onChange={(e) => ubahVarian(idx, 'hargaJual', e.target.value)}
                        required
                      />
                    </label>
                    <Tombol
                      type="button"
                      variant="bahaya"
                      onClick={() =>
                        setForm({ ...form, varian: form.varian.filter((_, i) => i !== idx) })
                      }
                    >
                      Hapus
                    </Tombol>
                  </div>
                ))}
              </div>

              <div className="sub-bagian">
                <div className="sub-bagian-kepala">
                  <strong>Harga Grosir Bertingkat</strong>
                  <Tombol
                    type="button"
                    variant="garis"
                    onClick={() =>
                      setForm({
                        ...form,
                        hargaGrosir: [...form.hargaGrosir, { minQty: '5', harga: '' }],
                      })
                    }
                  >
                    + Tingkat Grosir
                  </Tombol>
                </div>
                {form.hargaGrosir.length === 0 && (
                  <p className="teks-redup">Belum ada harga grosir bertingkat (opsional).</p>
                )}
                {form.hargaGrosir.map((g, idx) => (
                  <div
                    key={idx}
                    className="baris-dinamis"
                    style={{ gridTemplateColumns: '1fr 1fr auto' }}
                  >
                    <input
                      type="number"
                      min="2"
                      placeholder="Min Beli (qty)"
                      value={g.minQty}
                      onChange={(e) => ubahGrosir(idx, 'minQty', e.target.value)}
                      required
                    />
                    <input
                      type="number"
                      min="0"
                      placeholder="Harga Satuan (Rp)"
                      value={g.harga}
                      onChange={(e) => ubahGrosir(idx, 'harga', e.target.value)}
                      required
                    />
                    <Tombol
                      type="button"
                      variant="bahaya"
                      onClick={() =>
                        setForm({
                          ...form,
                          hargaGrosir: form.hargaGrosir.filter((_, i) => i !== idx),
                        })
                      }
                    >
                      ×
                    </Tombol>
                  </div>
                ))}
              </div>

              {galat && <div className="galat">{galat}</div>}
              <div className="aksi kanan">
                <Tombol type="button" variant="garis" onClick={() => setForm(null)}>
                  Batal
                </Tombol>
                <Tombol type="submit" disabled={unggah}>
                  {unggah ? 'Mengunggah...' : 'Simpan'}
                </Tombol>
              </div>
            </form>
          </Modal>
        </div>
      )}

      {modalKat && (
        <Modal
          judul="Kelola Kategori"
          onTutup={() => (setModalKat(false), setEditKatId(null), setNamaKat(''))}
        >
          <form onSubmit={simpanKategori} className="filter-bar">
            <input
              style={{ flex: 1 }}
              placeholder="Nama kategori (cth: Beras, Minyak, Mie Instan)"
              value={namaKat}
              onChange={(e) => setNamaKat(e.target.value)}
              required
            />
            <Tombol type="submit">{editKatId ? 'Simpan' : 'Tambah'}</Tombol>
            {editKatId && (
              <Tombol
                type="button"
                variant="garis"
                onClick={() => (setEditKatId(null), setNamaKat(''))}
              >
                Batal
              </Tombol>
            )}
          </form>
          <Tabel
            data={kategori}
            kosong="Belum ada kategori"
            kolom={[
              { judul: 'Nama', render: (k) => k.nama },
              { judul: 'Jumlah Produk', render: (k) => k._count?.produk ?? 0 },
              {
                judul: 'Aksi',
                render: (k) => (
                  <div className="aksi">
                    <Tombol
                      variant="garis"
                      onClick={() => (setEditKatId(k.id), setNamaKat(k.nama))}
                    >
                      Ubah
                    </Tombol>
                    <Tombol variant="bahaya" onClick={() => hapusKategori(k)}>
                      Hapus
                    </Tombol>
                  </div>
                ),
              },
            ]}
          />
        </Modal>
      )}
    </>
  );
}