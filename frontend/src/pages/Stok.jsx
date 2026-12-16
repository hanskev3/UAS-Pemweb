import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { tanggalWaktu } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Field, Tabel, Tombol } from '../components/ui.jsx';

const WARNA_TIPE = {
  MASUK: 'lencana-masuk',
  RETUR: 'lencana-masuk',
  BATAL: 'lencana-masuk',
  KELUAR: 'lencana-keluar',
  PENJUALAN: 'lencana-keluar',
  OPNAME: 'lencana-opname',
};

export default function Stok() {
  const { punyaRole } = useAuth();
  const toast = useToast();
  const bolehEdit = punyaRole('OWNER', 'ADMIN');

  const [tab, setTab] = useState('menipis');
  const [produk, setProduk] = useState([]);
  const [supplier, setSupplier] = useState([]);
  const [menipis, setMenipis] = useState([]);
  const [riwayat, setRiwayat] = useState([]);
  const [galat, setGalat] = useState('');

  // Form Stok Masuk
  const [masuk, setMasuk] = useState({
    produkId: '',
    qty: '',
    supplierId: '',
    hargaBeli: '',
    updateHargaModal: false,
    noFaktur: '',
    catatan: '',
  });

  // Form Stok Keluar
  const [keluar, setKeluar] = useState({ produkId: '', qty: '', catatan: '' });

  // Form Stok Opname
  const [opname, setOpname] = useState({ produkId: '', stokFisik: '', catatan: '' });

  // Filter Riwayat
  const [filterRiwayat, setFilterRiwayat] = useState({
    produkId: '',
    tipe: '',
    dari: '',
    sampai: '',
  });

  const muatMaster = useCallback(() => {
    api
      .get('/produk?aktif=true')
      .then(setProduk)
      .catch((e) => toast(e.message, 'galat'));
    api
      .get('/supplier?aktif=true')
      .then(setSupplier)
      .catch(() => {});
    api
      .get('/produk/stok-menipis')
      .then((res) => setMenipis(res.data || []))
      .catch((e) => toast(e.message, 'galat'));
  }, [toast]);

  const muatRiwayat = useCallback(() => {
    const params = new URLSearchParams();
    if (filterRiwayat.produkId) params.set('produkId', filterRiwayat.produkId);
    if (filterRiwayat.tipe) params.set('tipe', filterRiwayat.tipe);
    if (filterRiwayat.dari) params.set('dari', filterRiwayat.dari);
    if (filterRiwayat.sampai) params.set('sampai', filterRiwayat.sampai);
    const qs = params.toString() ? `?${params.toString()}` : '';

    api
      .get(`/stok/riwayat${qs}`)
      .then(setRiwayat)
      .catch((e) => toast(e.message, 'galat'));
  }, [filterRiwayat, toast]);

  useEffect(() => {
    muatMaster();
  }, [muatMaster]);

  useEffect(() => {
    if (tab === 'riwayat') muatRiwayat();
  }, [tab, muatRiwayat]);

  function segarkanSemua() {
    muatMaster();
    muatRiwayat();
    window.dispatchEvent(new Event('stok-berubah'));
  }

  function mulaiRestock(p) {
    setGalat('');
    setMasuk({
      produkId: String(p.id),
      qty: '',
      supplierId: '',
      hargaBeli: String(p.hargaModal || ''),
      updateHargaModal: false,
      noFaktur: '',
      catatan: '',
    });
    setTab('masuk');
  }

  async function simpanMasuk(e) {
    e.preventDefault();
    setGalat('');
    try {
      await api.post('/stok/masuk', {
        produkId: Number(masuk.produkId),
        qty: Number(masuk.qty),
        supplierId: masuk.supplierId ? Number(masuk.supplierId) : null,
        hargaBeli: masuk.hargaBeli !== '' ? Number(masuk.hargaBeli) : null,
        updateHargaModal: masuk.updateHargaModal,
        noFaktur: masuk.noFaktur.trim() || null,
        catatan: masuk.catatan.trim() || null,
      });
      toast('Stok masuk berhasil dicatat');
      setMasuk({
        produkId: '',
        qty: '',
        supplierId: '',
        hargaBeli: '',
        updateHargaModal: false,
        noFaktur: '',
        catatan: '',
      });
      segarkanSemua();
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function simpanKeluar(e) {
    e.preventDefault();
    setGalat('');
    try {
      await api.post('/stok/keluar', {
        produkId: Number(keluar.produkId),
        qty: Number(keluar.qty),
        catatan: keluar.catatan.trim(),
      });
      toast('Stok keluar berhasil dicatat');
      setKeluar({ produkId: '', qty: '', catatan: '' });
      segarkanSemua();
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function simpanOpname(e) {
    e.preventDefault();
    setGalat('');
    try {
      await api.post('/stok/opname', {
        produkId: Number(opname.produkId),
        stokFisik: Number(opname.stokFisik),
        catatan: opname.catatan.trim() || null,
      });
      toast('Stok opname berhasil disimpan');
      setOpname({ produkId: '', stokFisik: '', catatan: '' });
      segarkanSemua();
    } catch (err) {
      setGalat(err.message);
    }
  }

  const produkKeluar = produk.find((p) => String(p.id) === keluar.produkId);
  const produkOpname = produk.find((p) => String(p.id) === opname.produkId);
  const selisihOpname =
    produkOpname && opname.stokFisik !== '' ? Number(opname.stokFisik) - produkOpname.stok : null;

  return (
    <>
      <div className="judul-baris">
        <h2>Manajemen Stok</h2>
      </div>

      <div className="tab-bar">
        <Tombol
          variant={tab === 'menipis' ? 'utama' : 'garis'}
          onClick={() => (setGalat(''), setTab('menipis'))}
        >
          Stok Menipis ({menipis.length})
        </Tombol>
        {bolehEdit && (
          <>
            <Tombol
              variant={tab === 'masuk' ? 'utama' : 'garis'}
              onClick={() => (setGalat(''), setTab('masuk'))}
            >
              Stok Masuk
            </Tombol>
            <Tombol
              variant={tab === 'keluar' ? 'utama' : 'garis'}
              onClick={() => (setGalat(''), setTab('keluar'))}
            >
              Stok Keluar
            </Tombol>
            <Tombol
              variant={tab === 'opname' ? 'utama' : 'garis'}
              onClick={() => (setGalat(''), setTab('opname'))}
            >
              Stok Opname
            </Tombol>
          </>
        )}
        <Tombol
          variant={tab === 'riwayat' ? 'utama' : 'garis'}
          onClick={() => (setGalat(''), setTab('riwayat'))}
        >
          Riwayat Stok
        </Tombol>
      </div>

      {tab === 'menipis' && (
        <Tabel
          data={menipis}
          kosong="Semua stok produk dalam kondisi aman!"
          kolom={[
            { judul: 'Produk', render: (p) => <strong>{p.nama}</strong> },
            { judul: 'Kategori', render: (p) => p.kategori?.nama || '-' },
            {
              judul: 'Stok Saat Ini',
              render: (p) => (
                <span className={p.stok <= 0 ? 'stok-habis' : 'stok-menipis'}>
                  {p.stok} {p.satuan}
                </span>
              ),
            },
            { judul: 'Stok Minimum', render: (p) => `${p.stokMinimum} ${p.satuan}` },
            {
              judul: 'Aksi',
              render: (p) =>
                bolehEdit && (
                  <Tombol onClick={() => mulaiRestock(p)}>Restock / Stok Masuk</Tombol>
                ),
            },
          ]}
        />
      )}

      {tab === 'masuk' && bolehEdit && (
        <form onSubmit={simpanMasuk} className="form kartu-form">
          <h3>Catat Stok Masuk (Kulakan Supplier)</h3>
          <Field label="Pilih Produk">
            <select
              value={masuk.produkId}
              onChange={(e) => {
                const p = produk.find((x) => String(x.id) === e.target.value);
                setMasuk({
                  ...masuk,
                  produkId: e.target.value,
                  hargaBeli: p ? String(p.hargaModal || '') : '',
                });
              }}
              required
            >
              <option value="">-- Pilih Produk --</option>
              {produk.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama} (Stok: {p.stok} {p.satuan})
                </option>
              ))}
            </select>
          </Field>
          <div className="form-grid-2">
            <Field label="Jumlah Masuk">
              <input
                type="number"
                min="1"
                value={masuk.qty}
                onChange={(e) => setMasuk({ ...masuk, qty: e.target.value })}
                required
              />
            </Field>
            <Field label="Supplier (opsional)">
              <select
                value={masuk.supplierId}
                onChange={(e) => setMasuk({ ...masuk, supplierId: e.target.value })}
              >
                <option value="">-- Tanpa Supplier --</option>
                {supplier.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.nama}
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Harga Beli Satuan (Rp, opsional)">
              <input
                type="number"
                min="0"
                value={masuk.hargaBeli}
                onChange={(e) => setMasuk({ ...masuk, hargaBeli: e.target.value })}
              />
            </Field>
            <Field label="No. Faktur / Nota Supplier (opsional)">
              <input
                value={masuk.noFaktur}
                onChange={(e) => setMasuk({ ...masuk, noFaktur: e.target.value })}
                placeholder="Contoh: INV-2026-001"
              />
            </Field>
          </div>
          <label className="aksi">
            <input
              type="checkbox"
              checked={masuk.updateHargaModal}
              onChange={(e) => setMasuk({ ...masuk, updateHargaModal: e.target.checked })}
            />
            <span>Sekalian perbarui harga modal produk sesuai harga beli di atas</span>
          </label>
          <Field label="Catatan (opsional)">
            <input
              value={masuk.catatan}
              onChange={(e) => setMasuk({ ...masuk, catatan: e.target.value })}
              placeholder="Contoh: Kulakan mingguan agen beras"
            />
          </Field>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan">
            <Tombol type="submit">Simpan Stok Masuk</Tombol>
          </div>
        </form>
      )}

      {tab === 'keluar' && bolehEdit && (
        <form onSubmit={simpanKeluar} className="form kartu-form">
          <h3>Catat Stok Keluar (Rusak / Expired / Lainnya)</h3>
          <Field label="Pilih Produk">
            <select
              value={keluar.produkId}
              onChange={(e) => setKeluar({ ...keluar, produkId: e.target.value })}
              required
            >
              <option value="">-- Pilih Produk --</option>
              {produk.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama} (Stok: {p.stok} {p.satuan})
                </option>
              ))}
            </select>
          </Field>
          {produkKeluar && (
            <div className="teks-redup">
              Stok tersedia saat ini: <strong>{produkKeluar.stok} {produkKeluar.satuan}</strong>
            </div>
          )}
          <Field label="Jumlah Keluar">
            <input
              type="number"
              min="1"
              max={produkKeluar?.stok}
              value={keluar.qty}
              onChange={(e) => setKeluar({ ...keluar, qty: e.target.value })}
              required
            />
          </Field>
          <Field label="Alasan Stok Keluar (wajib)">
            <input
              value={keluar.catatan}
              onChange={(e) => setKeluar({ ...keluar, catatan: e.target.value })}
              placeholder="Contoh: Kemasan bocor / kadaluarsa / dipakai sendiri"
              required
            />
          </Field>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan">
            <Tombol type="submit" variant="bahaya">
              Simpan Stok Keluar
            </Tombol>
          </div>
        </form>
      )}

      {tab === 'opname' && bolehEdit && (
        <form onSubmit={simpanOpname} className="form kartu-form">
          <h3>Stok Opname (Penyesuaian Hitung Fisik)</h3>
          <Field label="Pilih Produk">
            <select
              value={opname.produkId}
              onChange={(e) => {
                const p = produk.find((x) => String(x.id) === e.target.value);
                setOpname({
                  ...opname,
                  produkId: e.target.value,
                  stokFisik: p ? String(p.stok) : '',
                });
              }}
              required
            >
              <option value="">-- Pilih Produk --</option>
              {produk.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama} (Stok Sistem: {p.stok} {p.satuan})
                </option>
              ))}
            </select>
          </Field>
          {produkOpname && (
            <div className="sub-bagian">
              <div>
                Stok di sistem: <strong>{produkOpname.stok} {produkOpname.satuan}</strong>
              </div>
              {selisihOpname !== null && (
                <div>
                  Selisih:{' '}
                  <strong className={selisihOpname < 0 ? 'stok-menipis' : 'stok-aman'}>
                    {selisihOpname > 0 ? `+${selisihOpname}` : selisihOpname} {produkOpname.satuan}
                  </strong>
                </div>
              )}
            </div>
          )}
          <Field label="Stok Fisik Hasil Hitung">
            <input
              type="number"
              min="0"
              value={opname.stokFisik}
              onChange={(e) => setOpname({ ...opname, stokFisik: e.target.value })}
              required
            />
          </Field>
          <Field label="Catatan Opname (opsional)">
            <input
              value={opname.catatan}
              onChange={(e) => setOpname({ ...opname, catatan: e.target.value })}
              placeholder="Contoh: Opname bulanan rak depan"
            />
          </Field>
          {galat && <div className="galat">{galat}</div>}
          <div className="aksi kanan">
            <Tombol type="submit">Simpan Hasil Opname</Tombol>
          </div>
        </form>
      )}

      {tab === 'riwayat' && (
        <>
          <div className="filter-bar">
            <select
              value={filterRiwayat.produkId}
              onChange={(e) => setFilterRiwayat({ ...filterRiwayat, produkId: e.target.value })}
            >
              <option value="">Semua Produk</option>
              {produk.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.nama}
                </option>
              ))}
            </select>
            <select
              value={filterRiwayat.tipe}
              onChange={(e) => setFilterRiwayat({ ...filterRiwayat, tipe: e.target.value })}
            >
              <option value="">Semua Tipe</option>
              <option value="MASUK">MASUK</option>
              <option value="KELUAR">KELUAR</option>
              <option value="OPNAME">OPNAME</option>
              <option value="PENJUALAN">PENJUALAN</option>
              <option value="RETUR">RETUR</option>
              <option value="BATAL">BATAL</option>
            </select>
            <input
              type="date"
              value={filterRiwayat.dari}
              onChange={(e) => setFilterRiwayat({ ...filterRiwayat, dari: e.target.value })}
              title="Dari tanggal"
            />
            <input
              type="date"
              value={filterRiwayat.sampai}
              onChange={(e) => setFilterRiwayat({ ...filterRiwayat, sampai: e.target.value })}
              title="Sampai tanggal"
            />
          </div>

          <Tabel
            data={riwayat}
            kosong="Belum ada riwayat pergerakan stok"
            kolom={[
              { judul: 'Waktu', render: (r) => tanggalWaktu(r.createdAt) },
              { judul: 'Produk', render: (r) => <strong>{r.produk?.nama}</strong> },
              {
                judul: 'Tipe',
                render: (r) => (
                  <span className={`lencana ${WARNA_TIPE[r.tipe] || 'lencana-netral'}`}>
                    {r.tipe}
                  </span>
                ),
              },
              {
                judul: 'Perubahan',
                render: (r) => (
                  <strong className={r.qty >= 0 ? 'stok-aman' : 'stok-menipis'}>
                    {r.qty > 0 ? `+${r.qty}` : r.qty} {r.produk?.satuan}
                  </strong>
                ),
              },
              { judul: 'Stok', render: (r) => `${r.stokSebelum} → ${r.stokSesudah}` },
              {
                judul: 'Supplier / Ref',
                render: (r) =>
                  [r.supplier?.nama, r.noFaktur].filter(Boolean).join(' • ') || '-',
              },
              { judul: 'Petugas', render: (r) => r.user?.nama || '-' },
              { judul: 'Catatan', render: (r) => r.catatan || '-' },
            ]}
          />
        </>
      )}
    </>
  );
}