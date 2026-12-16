import { useState } from 'react';
import { Modal, Tombol } from './ui.jsx';
import { rupiah } from '../lib/format.js';
import { cekPembayaran } from '../lib/hitung.js';

const METODE = [
  ['TUNAI', 'Tunai'],
  ['QRIS', 'QRIS'],
  ['TRANSFER', 'Transfer'],
  ['KARTU', 'Kartu'],
  ['HUTANG', 'Hutang'],
];
const NAMA = Object.fromEntries(METODE);

const bulatkan = (n, k) => Math.ceil(n / k) * k;

// onSubmit({ pembayaran, jatuhTempo }) harus mengembalikan promise; galat ditampilkan di modal
export default function ModalBayar({ total, pelanggan, onSubmit, onTutup }) {
  const [baris, setBaris] = useState([{ metode: 'TUNAI', jumlah: total }]);
  const [jatuhTempo, setJatuhTempo] = useState('');
  const [proses, setProses] = useState(false);
  const [galat, setGalat] = useState('');

  const cek = cekPembayaran(total, baris, Boolean(pelanggan));
  const ada = (m) => baris.some((b) => b.metode === m);
  const adaHutang = ada('HUTANG');

  function tambah(metode) {
    if (ada(metode)) return;
    setBaris([...baris, { metode, jumlah: cek.kurang }]);
  }
  const ubah = (metode, jumlah) =>
    setBaris(baris.map((b) => (b.metode === metode ? { ...b, jumlah } : b)));
  const hapus = (metode) => setBaris(baris.filter((b) => b.metode !== metode));

  // Nominal cepat untuk tunai: uang pas dan pembulatan ke atas
  const sisaLain =
    total -
    baris.filter((b) => b.metode !== 'TUNAI').reduce((a, b) => a + (Number(b.jumlah) || 0), 0);
  const cepat =
    sisaLain > 0
      ? [
          ...new Set([
            sisaLain,
            bulatkan(sisaLain, 5000),
            bulatkan(sisaLain, 10000),
            bulatkan(sisaLain, 50000),
            bulatkan(sisaLain, 100000),
          ]),
        ].sort((a, b) => a - b)
      : [];

  async function bayar() {
    setProses(true);
    setGalat('');
    try {
      await onSubmit({
        pembayaran: baris
          .filter((b) => Number(b.jumlah) > 0)
          .map((b) => ({ metode: b.metode, jumlah: Math.round(Number(b.jumlah)) })),
        jatuhTempo: adaHutang && jatuhTempo ? jatuhTempo : null,
      });
    } catch (e) {
      setGalat(e.message);
      setProses(false);
    }
  }

  return (
    <Modal judul="Pembayaran" onTutup={onTutup}>
      <div className="bayar-total">
        <span>Total</span>
        <strong>{rupiah(total)}</strong>
      </div>

      <div className="bayar-metode">
        {METODE.map(([k, label]) => (
          <button
            key={k}
            type="button"
            className={`chip ${ada(k) ? 'aktif' : ''}`}
            disabled={k === 'HUTANG' && !pelanggan}
            title={k === 'HUTANG' && !pelanggan ? 'Pilih pelanggan dulu' : ''}
            onClick={() => (ada(k) ? hapus(k) : tambah(k))}
          >
            {label}
          </button>
        ))}
      </div>

      {baris.map((b) => (
        <label key={b.metode} className="field bayar-baris">
          <span>{NAMA[b.metode]}</span>
          <input
            type="number"
            inputMode="numeric"
            min="0"
            value={b.jumlah}
            onChange={(e) => ubah(b.metode, e.target.value === '' ? '' : Number(e.target.value))}
          />
        </label>
      ))}

      {ada('TUNAI') && cepat.length > 0 && (
        <div className="bayar-cepat">
          {cepat.map((n) => (
            <button key={n} type="button" className="chip" onClick={() => ubah('TUNAI', n)}>
              {n === sisaLain ? 'Uang pas' : rupiah(n).replace('Rp ', '')}
            </button>
          ))}
        </div>
      )}

      {adaHutang && (
        <label className="field">
          <span>Jatuh tempo hutang ({pelanggan?.nama})</span>
          <input type="date" value={jatuhTempo} onChange={(e) => setJatuhTempo(e.target.value)} />
        </label>
      )}

      <div className="bayar-ringkas">
        {cek.kurang > 0 ? (
          <span className="teks-bahaya">Kurang {rupiah(cek.kurang)}</span>
        ) : (
          <span>
            Kembalian <strong>{rupiah(cek.kembalian)}</strong>
          </span>
        )}
      </div>
      {(cek.pesan || galat) && <div className="galat">{cek.pesan || galat}</div>}

      <div className="aksi kanan jarak">
        <Tombol variant="garis" onClick={onTutup}>
          Batal
        </Tombol>
        <Tombol onClick={bayar} disabled={!cek.ok || proses}>
          {proses ? 'Memproses...' : 'Selesaikan'}
        </Tombol>
      </div>
    </Modal>
  );
}
