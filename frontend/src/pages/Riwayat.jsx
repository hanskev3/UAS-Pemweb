import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { hariIni, rupiah, tanggalWaktu } from '../lib/format.js';
import { useAuth } from '../context/AuthContext.jsx';
import { useToast } from '../components/Toast.jsx';
import { Field, Modal, Tabel, Tombol } from '../components/ui.jsx';
import { ModalStruk } from '../components/Struk.jsx';

export default function Riwayat() {
  const { punyaRole } = useAuth();
  const toast = useToast();
  const [dari, setDari] = useState(hariIni());
  const [sampai, setSampai] = useState(hariIni());
  const [status, setStatus] = useState('');
  const [q, setQ] = useState('');
  const [hasil, setHasil] = useState({ data: [], total: 0 });
  const [setting, setSetting] = useState(null);
  const [detail, setDetail] = useState(null);
  const [aksi, setAksi] = useState(null); // 'struk' | 'retur' | 'batal'

  const muat = useCallback(() => {
    const p = new URLSearchParams({ dari, sampai, limit: '100' });
    if (status) p.set('status', status);
    if (q.trim()) p.set('q', q.trim());
    return api
      .get(`/transaksi?${p}`)
      .then(setHasil)
      .catch((e) => toast(e.message, 'galat'));
  }, [dari, sampai, status, q, toast]);

  useEffect(() => {
    const t = setTimeout(muat, 250);
    return () => clearTimeout(t);
  }, [muat]);
  useEffect(() => {
    api
      .get('/settings')
      .then(setSetting)
      .catch(() => {});
  }, []);

  async function buka(id, jenis = null) {
    try {
      setDetail(await api.get(`/transaksi/${id}`));
      setAksi(jenis);
    } catch (e) {
      toast(e.message, 'galat');
    }
  }
  const tutup = () => (setDetail(null), setAksi(null));
  const selesaiAksi = (id) => {
    muat();
    return buka(id);
  };

  const totalSelesai = hasil.data
    .filter((t) => t.status === 'SELESAI')
    .reduce((a, t) => a + t.total, 0);

  return (
    <>
      <div className="judul-baris">
        <h2>Riwayat Transaksi</h2>
        <span className="redup">
          {hasil.total} transaksi · omzet halaman ini {rupiah(totalSelesai)}
        </span>
      </div>
      <div className="filter-baris">
        <Field label="Dari">
          <input type="date" value={dari} onChange={(e) => setDari(e.target.value)} />
        </Field>
        <Field label="Sampai">
          <input type="date" value={sampai} onChange={(e) => setSampai(e.target.value)} />
        </Field>
        <Field label="Status">
          <select value={status} onChange={(e) => setStatus(e.target.value)}>
            <option value="">Semua</option>
            <option value="SELESAI">Selesai</option>
            <option value="BATAL">Batal</option>
          </select>
        </Field>
        <Field label="Cari no struk / pelanggan">
          <input value={q} onChange={(e) => setQ(e.target.value)} />
        </Field>
      </div>
      <Tabel
        data={hasil.data}
        kosong="Tidak ada transaksi pada filter ini"
        kolom={[
          { judul: 'No Struk', render: (t) => t.noStruk },
          { judul: 'Waktu', render: (t) => tanggalWaktu(t.createdAt) },
          { judul: 'Kasir', render: (t) => t.kasir.nama },
          { judul: 'Pelanggan', render: (t) => t.pelanggan?.nama || '-' },
          { judul: 'Metode', render: (t) => t.metode },
          { judul: 'Total', render: (t) => rupiah(t.total) },
          {
            judul: 'Status',
            render: (t) => (
              <>
                <span className={`lencana status-${t.status}`}>{t.status}</span>
                {t.retur.length > 0 && <span className="lencana status-RETUR">RETUR</span>}
              </>
            ),
          },
          {
            judul: 'Aksi',
            render: (t) => (
              <Tombol variant="garis" onClick={() => buka(t.id)}>
                Detail
              </Tombol>
            ),
          },
        ]}
      />

      {detail && !aksi && (
        <Modal judul={`Transaksi ${detail.noStruk}`} onTutup={tutup}>
          <Detail trx={detail} />
          <div className="aksi kanan jarak">
            <Tombol variant="garis" onClick={() => setAksi('struk')}>
              Struk
            </Tombol>
            {detail.status === 'SELESAI' && (
              <Tombol variant="garis" onClick={() => setAksi('retur')}>
                Retur
              </Tombol>
            )}
            {detail.status === 'SELESAI' &&
              punyaRole('OWNER', 'ADMIN') &&
              detail.retur.length === 0 && (
                <Tombol variant="bahaya" onClick={() => setAksi('batal')}>
                  Batalkan
                </Tombol>
              )}
          </div>
        </Modal>
      )}
      {detail && aksi === 'struk' && (
        <ModalStruk trx={detail} setting={setting} onTutup={() => setAksi(null)} />
      )}
      {detail && aksi === 'retur' && (
        <FormRetur
          trx={detail}
          onTutup={() => setAksi(null)}
          onSelesai={() => selesaiAksi(detail.id)}
        />
      )}
      {detail && aksi === 'batal' && (
        <FormBatal
          trx={detail}
          onTutup={() => setAksi(null)}
          onSelesai={() => (
            toast('Transaksi dibatalkan, stok dikembalikan'),
            selesaiAksi(detail.id)
          )}
        />
      )}
    </>
  );
}

function Detail({ trx }) {
  return (
    <>
      <p className="redup">
        {tanggalWaktu(trx.createdAt)} · {trx.kasir.nama}
        {trx.pelanggan ? ` · ${trx.pelanggan.nama}` : ''}
      </p>
      {trx.status === 'BATAL' && <div className="galat">Dibatalkan: {trx.alasanBatal}</div>}
      <Tabel
        data={trx.item}
        kolom={[
          { judul: 'Barang', render: (i) => i.nama },
          { judul: 'Qty', render: (i) => i.qty },
          { judul: 'Harga', render: (i) => rupiah(i.harga) },
          { judul: 'Diskon', render: (i) => (i.diskon ? `-${rupiah(i.diskon)}` : '-') },
          { judul: 'Subtotal', render: (i) => rupiah(i.subtotal) },
        ]}
      />
      <div className="ringkas-detail">
        <div className="baris-total">
          <span>Subtotal</span>
          <span>{rupiah(trx.subtotal)}</span>
        </div>
        {trx.diskon > 0 && (
          <div className="baris-total">
            <span>Diskon</span>
            <span>-{rupiah(trx.diskon)}</span>
          </div>
        )}
        {trx.serviceCharge > 0 && (
          <div className="baris-total">
            <span>Service</span>
            <span>{rupiah(trx.serviceCharge)}</span>
          </div>
        )}
        {trx.pajak > 0 && (
          <div className="baris-total">
            <span>Pajak</span>
            <span>{rupiah(trx.pajak)}</span>
          </div>
        )}
        <div className="baris-total besar">
          <span>Total</span>
          <strong>{rupiah(trx.total)}</strong>
        </div>
        {trx.pembayaran.map((p) => (
          <div key={p.id} className="baris-total">
            <span>{p.metode}</span>
            <span>{rupiah(p.jumlah)}</span>
          </div>
        ))}
        {trx.hutang > 0 && (
          <div className="baris-total">
            <span>
              Hutang
              {trx.jatuhTempo
                ? ` (jatuh tempo ${new Date(trx.jatuhTempo).toLocaleDateString('id-ID')})`
                : ''}
            </span>
            <span>{rupiah(trx.hutang)}</span>
          </div>
        )}
        {trx.kembalian > 0 && (
          <div className="baris-total">
            <span>Kembalian</span>
            <span>{rupiah(trx.kembalian)}</span>
          </div>
        )}
      </div>
      {trx.retur.length > 0 && (
        <>
          <h3 className="jarak">Retur</h3>
          {trx.retur.map((r) => (
            <div key={r.id} className="parkir-baris">
              <span>
                <strong>{r.noRetur}</strong>{' '}
                <small className="redup">
                  {r.item.map((i) => `${i.qty}× ${i.nama}`).join(', ')}
                </small>
              </span>
              <span>
                {rupiah(r.total)}
                {r.potongHutang > 0 && (
                  <small className="redup"> (potong hutang {rupiah(r.potongHutang)})</small>
                )}
              </span>
            </div>
          ))}
        </>
      )}
    </>
  );
}

function FormRetur({ trx, onTutup, onSelesai }) {
  const toast = useToast();
  const sudah = {};
  for (const r of trx.retur)
    for (const i of r.item) sudah[i.transaksiItemId] = (sudah[i.transaksiItemId] || 0) + i.qty;
  const sisa = (i) => i.qty - (sudah[i.id] || 0);

  const [qty, setQty] = useState({});
  const [alasan, setAlasan] = useState('');
  const [galat, setGalat] = useState('');
  const [hasil, setHasil] = useState(null);

  const items = Object.entries(qty)
    .filter(([, n]) => n > 0)
    .map(([id, n]) => ({ transaksiItemId: Number(id), qty: n }));

  async function kirim(e) {
    e.preventDefault();
    setGalat('');
    try {
      const r = await api.post(`/transaksi/${trx.id}/retur`, { items, alasan: alasan || null });
      toast('Retur tersimpan, stok dikembalikan');
      setHasil(r);
    } catch (err) {
      setGalat(err.message);
    }
  }

  if (hasil) {
    return (
      <Modal judul={`Retur ${hasil.noRetur}`} onTutup={onSelesai}>
        <div className="ringkas-detail">
          <div className="baris-total besar">
            <span>Nilai retur</span>
            <strong>{rupiah(hasil.total)}</strong>
          </div>
          {hasil.potongHutang > 0 && (
            <div className="baris-total">
              <span>Mengurangi hutang pelanggan</span>
              <span>{rupiah(hasil.potongHutang)}</span>
            </div>
          )}
          <div className="baris-total">
            <span>Dikembalikan ke pembeli</span>
            <strong>{rupiah(hasil.refund)}</strong>
          </div>
        </div>
        <div className="aksi kanan jarak">
          <Tombol onClick={onSelesai}>Selesai</Tombol>
        </div>
      </Modal>
    );
  }

  return (
    <Modal judul={`Retur ${trx.noStruk}`} onTutup={onTutup}>
      <form onSubmit={kirim} className="form">
        {trx.item.map((i) => (
          <div key={i.id} className="retur-baris">
            <span>
              {i.nama} <small className="redup">sisa bisa diretur {sisa(i)}</small>
            </span>
            <input
              type="number"
              min="0"
              max={sisa(i)}
              disabled={sisa(i) === 0}
              value={qty[i.id] ?? 0}
              onChange={(e) =>
                setQty({
                  ...qty,
                  [i.id]: Math.max(0, Math.min(Number(e.target.value) || 0, sisa(i))),
                })
              }
            />
          </div>
        ))}
        <Field label="Alasan (opsional)">
          <input value={alasan} onChange={(e) => setAlasan(e.target.value)} maxLength={200} />
        </Field>
        {galat && <div className="galat">{galat}</div>}
        <div className="aksi kanan">
          <Tombol type="button" variant="garis" onClick={onTutup}>
            Batal
          </Tombol>
          <Tombol type="submit" disabled={items.length === 0}>
            Proses Retur
          </Tombol>
        </div>
      </form>
    </Modal>
  );
}

function FormBatal({ trx, onTutup, onSelesai }) {
  const [alasan, setAlasan] = useState('');
  const [galat, setGalat] = useState('');
  async function kirim(e) {
    e.preventDefault();
    try {
      await api.post(`/transaksi/${trx.id}/batal`, { alasan });
      onSelesai();
    } catch (err) {
      setGalat(err.message);
    }
  }
  return (
    <Modal judul={`Batalkan ${trx.noStruk}`} onTutup={onTutup}>
      <form onSubmit={kirim} className="form">
        <p className="redup">
          Stok semua barang dikembalikan{trx.hutang > 0 ? ' dan hutang pelanggan disesuaikan' : ''}.
          Tindakan ini tercatat di log.
        </p>
        <Field label="Alasan pembatalan">
          <input
            value={alasan}
            onChange={(e) => setAlasan(e.target.value)}
            required
            minLength={3}
            autoFocus
          />
        </Field>
        {galat && <div className="galat">{galat}</div>}
        <div className="aksi kanan">
          <Tombol type="button" variant="garis" onClick={onTutup}>
            Kembali
          </Tombol>
          <Tombol type="submit" variant="bahaya">
            Batalkan Transaksi
          </Tombol>
        </div>
      </form>
    </Modal>
  );
}
