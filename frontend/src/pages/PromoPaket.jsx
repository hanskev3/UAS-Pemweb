import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { rupiah } from '../lib/format.js';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tabel, Tombol } from '../components/ui.jsx';

const PROMO_KOSONG = {
  nama: '',
  tipe: 'DISKON_PERSEN',
  produkId: '',
  diskonPersen: '10',
  minBeli: '1',
  gratisQty: '1',
  mulaiAt: '',
  berakhirAt: '',
};

const PAKET_KOSONG = {
  nama: '',
  kode: '',
  deskripsi: '',
  harga: '',
  item: [{ produkId: '', qty: '1' }],
};

function formatTanggalPendek(iso) {
  if (!iso) return '-';
  return new Date(iso).toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export default function PromoPaket() {
  const toast = useToast();
  const [tab, setTab] = useState('promo');
  const [produk, setProduk] = useState([]);
  const [promo, setPromo] = useState([]);
  const [paket, setPaket] = useState([]);

  const [formPromo, setFormPromo] = useState(null);
  const [formPaket, setFormPaket] = useState(null);
  const [galat, setGalat] = useState('');

  const muatSemua = useCallback(() => {
    api
      .get('/produk?aktif=true')
      .then(setProduk)
      .catch(() => {});
    api
      .get('/promo')
      .then(setPromo)
      .catch((e) => toast(e.message, 'galat'));
    api
      .get('/paket')
      .then(setPaket)
      .catch((e) => toast(e.message, 'galat'));
  }, [toast]);

  useEffect(() => {
    muatSemua();
  }, [muatSemua]);

  // ---- PROMO ----
  async function simpanPromo(e) {
    e.preventDefault();
    setGalat('');
    try {
      const payload = {
        nama: formPromo.nama.trim(),
        tipe: formPromo.tipe,
        produkId: formPromo.produkId ? Number(formPromo.produkId) : null,
        diskonPersen:
          formPromo.tipe === 'DISKON_PERSEN' ? Number(formPromo.diskonPersen) : null,
        minBeli: formPromo.tipe === 'BELI_GRATIS' ? Number(formPromo.minBeli) : null,
        gratisQty: formPromo.tipe === 'BELI_GRATIS' ? Number(formPromo.gratisQty) : null,
        mulaiAt: formPromo.mulaiAt || null,
        berakhirAt: formPromo.berakhirAt || null,
      };
      if (formPromo.id) {
        await api.put(`/promo/${formPromo.id}`, payload);
        toast('Promo diperbarui');
      } else {
        await api.post('/promo', payload);
        toast('Promo ditambahkan');
      }
      setFormPromo(null);
      muatSemua();
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function ubahAktifPromo(pr) {
    try {
      await api.put(`/promo/${pr.id}`, { aktif: !pr.aktif });
      toast(pr.aktif ? 'Promo dinonaktifkan' : 'Promo diaktifkan');
      muatSemua();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  // ---- PAKET / BUNDLING ----
  async function simpanPaket(e) {
    e.preventDefault();
    setGalat('');
    try {
      const itemValid = formPaket.item
        .filter((it) => it.produkId)
        .map((it) => ({ produkId: Number(it.produkId), qty: Number(it.qty) || 1 }));

      const payload = {
        nama: formPaket.nama.trim(),
        kode: formPaket.kode.trim() || null,
        deskripsi: formPaket.deskripsi.trim() || null,
        harga: Number(formPaket.harga) || 0,
        item: itemValid,
      };

      if (formPaket.id) {
        await api.put(`/paket/${formPaket.id}`, payload);
        toast('Paket diperbarui');
      } else {
        await api.post('/paket', payload);
        toast('Paket ditambahkan');
      }
      setFormPaket(null);
      muatSemua();
    } catch (err) {
      setGalat(err.message);
    }
  }

  async function ubahAktifPaket(pk) {
    try {
      await api.put(`/paket/${pk.id}`, { aktif: !pk.aktif });
      toast(pk.aktif ? 'Paket dinonaktifkan' : 'Paket diaktifkan');
      muatSemua();
    } catch (err) {
      toast(err.message, 'galat');
    }
  }

  function ubahItemPaket(idx, key, val) {
    const salin = [...formPaket.item];
    salin[idx] = { ...salin[idx], [key]: val };
    setFormPaket({ ...formPaket, item: salin });
  }

  const totalNormalForm = formPaket
    ? formPaket.item.reduce((sum, it) => {
        const p = produk.find((x) => String(x.id) === String(it.produkId));
        return sum + (p ? p.hargaJual * (Number(it.qty) || 0) : 0);
      }, 0)
    : 0;

  return (
    <>
      <div className="judul-baris">
        <h2>Promo & Paket Bundling</h2>
        {tab === 'promo' ? (
          <Tombol onClick={() => (setGalat(''), setFormPromo(PROMO_KOSONG))}>Tambah Promo</Tombol>
        ) : (
          <Tombol
            onClick={() => (
              setGalat(''),
              setFormPaket({ ...PAKET_KOSONG, item: [{ produkId: '', qty: '1' }] })
            )}
          >
            Tambah Paket
          </Tombol>
        )}
      </div>

      <div className="tab-bar">
        <Tombol variant={tab === 'promo' ? 'utama' : 'garis'} onClick={() => setTab('promo')}>
          Promo ({promo.length})
        </Tombol>
        <Tombol variant={tab === 'paket' ? 'utama' : 'garis'} onClick={() => setTab('paket')}>
          Paket / Bundling ({paket.length})
        </Tombol>
      </div>

      {tab === 'promo' && (
        <Tabel
          data={promo}
          kosong="Belum ada promo"
          kolom={[
            { judul: 'Nama Promo', render: (pr) => <strong>{pr.nama}</strong> },
            {
              judul: 'Jenis & Aturan',
              render: (pr) =>
                pr.tipe === 'DISKON_PERSEN' ? (
                  <span className="lencana lencana-opname">Diskon {pr.diskonPersen}%</span>
                ) : (
                  <span className="lencana lencana-masuk">
                    Beli {pr.minBeli} Gratis {pr.gratisQty}
                  </span>
                ),
            },
            { judul: 'Produk', render: (pr) => pr.produk?.nama || 'Semua Produk' },
            {
              judul: 'Periode',
              render: (pr) =>
                pr.mulaiAt || pr.berakhirAt
                  ? `${formatTanggalPendek(pr.mulaiAt)} s/d ${formatTanggalPendek(pr.berakhirAt)}`
                  : 'Tanpa batas waktu',
            },
            { judul: 'Status', render: (pr) => (pr.aktif ? 'Aktif' : 'Nonaktif') },
            {
              judul: 'Aksi',
              render: (pr) => (
                <div className="aksi">
                  <Tombol
                    variant="garis"
                    onClick={() => (
                      setGalat(''),
                      setFormPromo({
                        id: pr.id,
                        nama: pr.nama,
                        tipe: pr.tipe,
                        produkId: pr.produkId ? String(pr.produkId) : '',
                        diskonPersen: pr.diskonPersen ? String(pr.diskonPersen) : '10',
                        minBeli: pr.minBeli ? String(pr.minBeli) : '1',
                        gratisQty: pr.gratisQty ? String(pr.gratisQty) : '1',
                        mulaiAt: pr.mulaiAt ? pr.mulaiAt.slice(0, 10) : '',
                        berakhirAt: pr.berakhirAt ? pr.berakhirAt.slice(0, 10) : '',
                      })
                    )}
                  >
                    Ubah
                  </Tombol>
                  <Tombol
                    variant={pr.aktif ? 'bahaya' : 'garis'}
                    onClick={() => ubahAktifPromo(pr)}
                  >
                    {pr.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </Tombol>
                </div>
              ),
            },
          ]}
        />
      )}

      {tab === 'paket' && (
        <Tabel
          data={paket}
          kosong="Belum ada paket bundling"
          kolom={[
            {
              judul: 'Nama Paket',
              render: (pk) => (
                <div>
                  <strong>{pk.nama}</strong>
                  {pk.kode && <div className="teks-redup">Kode: {pk.kode}</div>}
                  {pk.deskripsi && <div className="teks-redup">{pk.deskripsi}</div>}
                </div>
              ),
            },
            {
              judul: 'Isi Paket',
              render: (pk) => (
                <div>
                  {(pk.item || []).map((it) => (
                    <div key={it.id}>
                      • {it.produk?.nama} × {it.qty} {it.produk?.satuan}
                    </div>
                  ))}
                </div>
              ),
            },
            {
              judul: 'Harga Paket',
              render: (pk) => {
                const normal = (pk.item || []).reduce(
                  (sum, it) => sum + (it.produk?.hargaJual || 0) * it.qty,
                  0,
                );
                const hemat = normal - pk.harga;
                return (
                  <div>
                    <strong>{rupiah(pk.harga)}</strong>
                    <div className="teks-redup">Normal: {rupiah(normal)}</div>
                    {hemat > 0 && <div className="stok-aman">Hemat {rupiah(hemat)}</div>}
                  </div>
                );
              },
            },
            { judul: 'Status', render: (pk) => (pk.aktif ? 'Aktif' : 'Nonaktif') },
            {
              judul: 'Aksi',
              render: (pk) => (
                <div className="aksi">
                  <Tombol
                    variant="garis"
                    onClick={() => (
                      setGalat(''),
                      setFormPaket({
                        id: pk.id,
                        nama: pk.nama,
                        kode: pk.kode || '',
                        deskripsi: pk.deskripsi || '',
                        harga: String(pk.harga),
                        item: (pk.item || []).map((it) => ({
                          produkId: String(it.produkId),
                          qty: String(it.qty),
                        })),
                      })
                    )}
                  >
                    Ubah
                  </Tombol>
                  <Tombol
                    variant={pk.aktif ? 'bahaya' : 'garis'}
                    onClick={() => ubahAktifPaket(pk)}
                  >
                    {pk.aktif ? 'Nonaktifkan' : 'Aktifkan'}
                  </Tombol>
                </div>
              ),
            },
          ]}
        />
      )}

      {formPromo && (
        <Modal
          judul={formPromo.id ? 'Ubah Promo' : 'Tambah Promo'}
          onTutup={() => setFormPromo(null)}
        >
          <form onSubmit={simpanPromo} className="form">
            <Field label="Nama Promo">
              <input
                value={formPromo.nama}
                onChange={(e) => setFormPromo({ ...formPromo, nama: e.target.value })}
                placeholder="Contoh: Promo Akhir Pekan Minyak Goreng"
                required
              />
            </Field>
            <Field label="Tipe Promo">
              <select
                value={formPromo.tipe}
                onChange={(e) => setFormPromo({ ...formPromo, tipe: e.target.value })}
              >
                <option value="DISKON_PERSEN">Diskon Persen (%)</option>
                <option value="BELI_GRATIS">Beli X Gratis Y (misal: Beli 1 Gratis 1)</option>
              </select>
            </Field>
            <Field label="Berlaku untuk Produk">
              <select
                value={formPromo.produkId}
                onChange={(e) => setFormPromo({ ...formPromo, produkId: e.target.value })}
              >
                <option value="">Semua Produk</option>
                {produk.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.nama}
                  </option>
                ))}
              </select>
            </Field>
            {formPromo.tipe === 'DISKON_PERSEN' ? (
              <Field label="Besar Diskon (%)">
                <input
                  type="number"
                  step="any"
                  min="0.1"
                  max="100"
                  value={formPromo.diskonPersen}
                  onChange={(e) => setFormPromo({ ...formPromo, diskonPersen: e.target.value })}
                  required
                />
              </Field>
            ) : (
              <div className="form-grid-2">
                <Field label="Minimal Beli (qty)">
                  <input
                    type="number"
                    min="1"
                    value={formPromo.minBeli}
                    onChange={(e) => setFormPromo({ ...formPromo, minBeli: e.target.value })}
                    required
                  />
                </Field>
                <Field label="Gratis (qty)">
                  <input
                    type="number"
                    min="1"
                    value={formPromo.gratisQty}
                    onChange={(e) => setFormPromo({ ...formPromo, gratisQty: e.target.value })}
                    required
                  />
                </Field>
              </div>
            )}
            <div className="form-grid-2">
              <Field label="Tanggal Mulai (opsional)">
                <input
                  type="date"
                  value={formPromo.mulaiAt}
                  onChange={(e) => setFormPromo({ ...formPromo, mulaiAt: e.target.value })}
                />
              </Field>
              <Field label="Tanggal Berakhir (opsional)">
                <input
                  type="date"
                  value={formPromo.berakhirAt}
                  onChange={(e) => setFormPromo({ ...formPromo, berakhirAt: e.target.value })}
                />
              </Field>
            </div>
            {galat && <div className="galat">{galat}</div>}
            <div className="aksi kanan">
              <Tombol type="button" variant="garis" onClick={() => setFormPromo(null)}>
                Batal
              </Tombol>
              <Tombol type="submit">Simpan</Tombol>
            </div>
          </form>
        </Modal>
      )}

      {formPaket && (
        <div className="modal-lebar">
          <Modal
            judul={formPaket.id ? 'Ubah Paket Bundling' : 'Tambah Paket Bundling'}
            onTutup={() => setFormPaket(null)}
          >
            <form onSubmit={simpanPaket} className="form">
              <div className="form-grid-2">
                <Field label="Nama Paket">
                  <input
                    value={formPaket.nama}
                    onChange={(e) => setFormPaket({ ...formPaket, nama: e.target.value })}
                    placeholder="Contoh: Paket Sembako Hemat"
                    required
                  />
                </Field>
                <Field label="Kode Paket (opsional)">
                  <input
                    value={formPaket.kode}
                    onChange={(e) => setFormPaket({ ...formPaket, kode: e.target.value })}
                    placeholder="Contoh: PKT-01"
                  />
                </Field>
              </div>
              <Field label="Deskripsi (opsional)">
                <input
                  value={formPaket.deskripsi}
                  onChange={(e) => setFormPaket({ ...formPaket, deskripsi: e.target.value })}
                  placeholder="Contoh: Cocok untuk kebutuhan dapur mingguan"
                />
              </Field>

              <div className="sub-bagian">
                <div className="sub-bagian-kepala">
                  <strong>Isi Produk dalam Paket</strong>
                  <Tombol
                    type="button"
                    variant="garis"
                    onClick={() =>
                      setFormPaket({
                        ...formPaket,
                        item: [...formPaket.item, { produkId: '', qty: '1' }],
                      })
                    }
                  >
                    + Produk
                  </Tombol>
                </div>
                {formPaket.item.map((it, idx) => (
                  <div
                    key={idx}
                    className="baris-dinamis"
                    style={{ gridTemplateColumns: '3fr 1fr auto' }}
                  >
                    <select
                      value={it.produkId}
                      onChange={(e) => ubahItemPaket(idx, 'produkId', e.target.value)}
                      required
                    >
                      <option value="">-- Pilih Produk --</option>
                      {produk.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.nama} ({rupiah(p.hargaJual)} / {p.satuan})
                        </option>
                      ))}
                    </select>
                    <input
                      type="number"
                      min="1"
                      placeholder="Qty"
                      value={it.qty}
                      onChange={(e) => ubahItemPaket(idx, 'qty', e.target.value)}
                      required
                    />
                    {formPaket.item.length > 1 && (
                      <Tombol
                        type="button"
                        variant="bahaya"
                        onClick={() =>
                          setFormPaket({
                            ...formPaket,
                            item: formPaket.item.filter((_, i) => i !== idx),
                          })
                        }
                      >
                        ×
                      </Tombol>
                    )}
                  </div>
                ))}
                <div className="teks-redup">
                  Total harga normal isi paket: <strong>{rupiah(totalNormalForm)}</strong>
                </div>
              </div>

              <Field label="Harga Jual Paket (Rp)">
                <input
                  type="number"
                  min="0"
                  value={formPaket.harga}
                  onChange={(e) => setFormPaket({ ...formPaket, harga: e.target.value })}
                  required
                />
              </Field>
              {galat && <div className="galat">{galat}</div>}
              <div className="aksi kanan">
                <Tombol type="button" variant="garis" onClick={() => setFormPaket(null)}>
                  Batal
                </Tombol>
                <Tombol type="submit">Simpan</Tombol>
              </div>
            </form>
          </Modal>
        </div>
      )}
    </>
  );
}