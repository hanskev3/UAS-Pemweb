import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../lib/api.js';
import { rupiah } from '../lib/format.js';
import { hitungKeranjang } from '../lib/hitung.js';
import { useToast } from '../components/Toast.jsx';
import { Modal, Tombol } from '../components/ui.jsx';
import ModalAngka from '../components/ModalAngka.jsx';
import ModalBayar from '../components/ModalBayar.jsx';
import { ModalStruk } from '../components/Struk.jsx';
import {
  ambilKatalogLokal,
  simpanKatalogLokal,
  tambahAntreanOffline,
} from '../lib/offlineDb.js';

const buatId = () =>
  globalThis.crypto?.randomUUID?.() || `k-${Date.now()}-${Math.random().toString(36).slice(2)}`;

export default function Kasir() {
  const toast = useToast();
  const cariRef = useRef(null);
  const clientId = useRef(buatId()); // satu id per upaya checkout: klik ganda tidak membuat transaksi ganda

  const [katalog, setKatalog] = useState({ produk: [], kategori: [], favorit: [] });
  const [setting, setSetting] = useState(null);
  const [shiftAktif, setShiftAktif] = useState(undefined);
  const [parkiran, setParkiran] = useState([]);

  const [cari, setCari] = useState('');
  const [tab, setTab] = useState('favorit'); // 'favorit' | 'semua' | id kategori
  const [keranjang, setKeranjang] = useState([]);
  const [diskonTrx, setDiskonTrx] = useState(0);
  const [pelanggan, setPelanggan] = useState(null);
  const [parkirId, setParkirId] = useState(null);
  const [modal, setModal] = useState(null);
  const [struk, setStruk] = useState(null);

  const muatKatalog = useCallback(async () => {
    try {
      const res = await api.get('/kasir/katalog');
      setKatalog(res);
      simpanKatalogLokal(res).catch(() => {});
    } catch (e) {
      const lokal = await ambilKatalogLokal().catch(() => null);
      if (lokal?.produk) {
        setKatalog({
          produk: lokal.produk || [],
          kategori: lokal.kategori || [],
          favorit: lokal.favorit || [],
        });
        toast('Mode offline: menampilkan katalog tersimpan di perangkat');
      } else {
        toast(e.message, 'galat');
      }
    }
  }, [toast]);
  const muatParkir = useCallback(
    () =>
      api
        .get('/parkir')
        .then(setParkiran)
        .catch(() => {}),
    [],
  );

  useEffect(() => {
    muatKatalog();
    muatParkir();
    api.get('/shift/aktif').then(setShiftAktif).catch(() => setShiftAktif(null));
    api
      .get('/settings')
      .then(setSetting)
      .catch(() => {});
  }, [muatKatalog, muatParkir]);

  const hit = useMemo(
    () => hitungKeranjang(keranjang, diskonTrx, setting),
    [keranjang, diskonTrx, setting],
  );
  const peta = useMemo(() => new Map(katalog.produk.map((p) => [p.id, p])), [katalog.produk]);

  const daftar = useMemo(() => {
    const q = cari.trim().toLowerCase();
    let hasil = katalog.produk;
    if (q) {
      return hasil.filter(
        (p) => p.nama.toLowerCase().includes(q) || (p.kode || '').toLowerCase().includes(q),
      );
    }
    if (tab === 'favorit') {
      const urut = new Map(katalog.favorit.map((id, i) => [id, i]));
      hasil = hasil.filter((p) => urut.has(p.id)).sort((a, b) => urut.get(a.id) - urut.get(b.id));
    } else if (tab !== 'semua') {
      hasil = hasil.filter((p) => p.kategoriId === tab);
    }
    return hasil;
  }, [katalog, cari, tab]);

  function tambah(p) {
    if (p.stok <= 0) return toast(`${p.nama} stok habis`, 'galat');
    const idx = keranjang.findIndex((i) => i.produkId === p.id);
    if (idx >= 0) {
      if (keranjang[idx].qty >= p.stok) return toast(`Stok ${p.nama} hanya ${p.stok}`, 'galat');
      setKeranjang(keranjang.map((i, n) => (n === idx ? { ...i, qty: i.qty + 1 } : i)));
    } else {
      setKeranjang([
        ...keranjang,
        { produkId: p.id, nama: p.nama, harga: p.hargaJual, satuan: p.satuan, qty: 1, diskon: 0 },
      ]);
    }
  }

  // Enter di kolom cari: kode persis cocok (scanner/ketik kode) atau hasil tunggal -> langsung masuk keranjang
  function cariEnter(e) {
    if (e.key !== 'Enter') return;
    const q = cari.trim().toLowerCase();
    if (!q) return;
    const persis = katalog.produk.find((p) => (p.kode || '').toLowerCase() === q);
    const pilih = persis || (daftar.length === 1 ? daftar[0] : null);
    if (pilih) {
      tambah(pilih);
      setCari('');
    } else {
      toast(
        daftar.length ? 'Pilih salah satu dari hasil pencarian' : 'Produk tidak ditemukan',
        'galat',
      );
    }
  }

  const ubahBaris = (idx, sebagian) =>
    setKeranjang(keranjang.map((i, n) => (n === idx ? { ...i, ...sebagian } : i)));

  function setQty(idx, qty) {
    const item = keranjang[idx];
    const stok = peta.get(item.produkId)?.stok ?? Infinity;
    if (qty <= 0) return setKeranjang(keranjang.filter((_, n) => n !== idx));
    if (qty > stok) {
      toast(`Stok ${item.nama} hanya ${stok}`, 'galat');
      qty = stok;
    }
    const maks = item.harga * qty;
    ubahBaris(idx, { qty, diskon: Math.min(item.diskon, maks) });
  }

  function kosongkan() {
    setKeranjang([]);
    setDiskonTrx(0);
    setPelanggan(null);
    setParkirId(null);
    clientId.current = buatId();
  }

  async function parkirkan() {
    if (keranjang.length === 0) return;
    try {
      if (parkirId) await api.delete(`/parkir/${parkirId}`).catch(() => {});
      await api.post('/parkir', {
        nama: pelanggan?.nama || null,
        pelangganId: pelanggan?.id ?? null,
        diskon: diskonTrx,
        items: keranjang.map(({ produkId, qty, diskon }) => ({ produkId, qty, diskon })),
      });
      toast('Transaksi diparkir');
      kosongkan();
      muatParkir();
    } catch (e) {
      toast(e.message, 'galat');
    }
  }

  function bukaParkir(p) {
    if (keranjang.length > 0)
      return toast('Parkir atau kosongkan keranjang saat ini dulu', 'galat');
    const baris = [];
    for (const it of p.items) {
      const prod = peta.get(it.produkId);
      if (!prod) {
        toast('Satu produk sudah tidak tersedia dan dilewati', 'galat');
        continue;
      }
      baris.push({
        produkId: prod.id,
        nama: prod.nama,
        harga: prod.hargaJual,
        satuan: prod.satuan,
        qty: Math.min(it.qty, Math.max(prod.stok, 1)),
        diskon: it.diskon,
      });
    }
    setKeranjang(baris);
    setDiskonTrx(p.diskon || 0);
    setPelanggan(
      p.pelangganId ? { id: p.pelangganId, nama: p.nama || 'Pelanggan', hutang: 0 } : null,
    );
    setParkirId(p.id);
    setModal(null);
  }

  async function buangParkir(p) {
    try {
      await api.delete(`/parkir/${p.id}`);
      if (parkirId === p.id) setParkirId(null);
      muatParkir();
    } catch (e) {
      toast(e.message, 'galat');
    }
  }

  async function selesaikan({ pembayaran, jatuhTempo }) {
    const payload = {
      clientId: clientId.current,
      pelangganId: pelanggan?.id ?? null,
      parkirId: parkirId ?? undefined,
      items: keranjang.map(({ produkId, qty, diskon }) => ({ produkId, qty, diskon })),
      diskon: diskonTrx,
      pembayaran,
      jatuhTempo,
    };

    try {
      if (!navigator.onLine) throw new TypeError('OFFLINE');
      const trx = await api.post('/transaksi', payload);
      setModal(null);
      setStruk(trx);
      kosongkan();
      muatKatalog();
      muatParkir();
    } catch (err) {
      // Hanya simpan offline jika benar-benar putus koneksi (bukan error validasi server)
      const putusKoneksi = !navigator.onLine || err instanceof TypeError;
      if (!putusKoneksi) throw err;

      const waktu = new Date().toISOString();
      await tambahAntreanOffline({
        ...payload,
        totalLokal: hit.total,
        createdAtOffline: waktu,
      });

      // Kurangi stok di tampilan & cache lokal agar kasir tetap bisa berjualan
      const qtyMap = new Map(keranjang.map((i) => [i.produkId, i.qty]));
      const produkBaru = katalog.produk.map((p) =>
        qtyMap.has(p.id) ? { ...p, stok: Math.max(0, p.stok - qtyMap.get(p.id)) } : p,
      );
      const katalogBaru = { ...katalog, produk: produkBaru };
      setKatalog(katalogBaru);
      simpanKatalogLokal(katalogBaru).catch(() => {});

      const totalBayar = pembayaran.reduce((a, p) => a + p.jumlah, 0);
      setModal(null);
      setStruk({
        noStruk: `OFFLINE-${clientId.current.slice(0, 8).toUpperCase()}`,
        createdAt: waktu,
        subtotal: hit.subtotal,
        diskon: hit.diskon,
        serviceCharge: hit.serviceCharge,
        pajak: hit.pajak,
        total: hit.total,
        dibayar: totalBayar,
        kembalian: Math.max(0, totalBayar - hit.total),
        hutang: 0,
        metode: pembayaran.length > 1 ? 'SPLIT' : pembayaran[0]?.metode || 'TUNAI',
        status: 'SELESAI',
        pelanggan,
        item: keranjang.map((i, idx) => ({
          id: idx + 1,
          nama: i.nama,
          harga: i.harga,
          qty: i.qty,
          diskon: i.diskon,
          subtotal: i.harga * i.qty - i.diskon,
        })),
        pembayaran,
      });
      toast('Transaksi disimpan offline & akan disinkronkan saat online');
      kosongkan();
    }
  }

  const kategoriChip = [
    ['favorit', 'Favorit'],
    ['semua', 'Semua'],
    ...katalog.kategori.map((k) => [k.id, k.nama]),
  ];

  return (
    <>
    {shiftAktif === null && <div className="peringatan-hutang">Belum ada shift kas aktif. Buka <Link to="/shift">Shift Kas</Link> sebelum menerima pembayaran tunai.</div>}
    <div className="kasir">
      <section className="kasir-katalog">
        <input
          ref={cariRef}
          className="kasir-cari"
          autoFocus
          placeholder="Cari nama atau kode produk, lalu Enter..."
          value={cari}
          onChange={(e) => setCari(e.target.value)}
          onKeyDown={cariEnter}
        />
        <div className="chip-baris">
          {kategoriChip.map(([k, label]) => (
            <button
              key={k}
              className={`chip ${!cari && tab === k ? 'aktif' : ''}`}
              onClick={() => (setCari(''), setTab(k))}
            >
              {label}
            </button>
          ))}
        </div>
        <div className="produk-grid">
          {daftar.map((p) => (
            <button
              key={p.id}
              className={`produk-kartu ${p.stok <= 0 ? 'habis' : ''}`}
              onClick={() => tambah(p)}
            >
              {p.foto && <img src={p.foto} alt="" loading="lazy" />}
              <span className="produk-nama">{p.nama}</span>
              <strong>{rupiah(p.hargaJual)}</strong>
              <small className={p.stok <= p.stokMinimum ? 'teks-bahaya' : 'redup'}>
                {p.stok <= 0 ? 'Stok habis' : `Stok ${p.stok} ${p.satuan}`}
              </small>
            </button>
          ))}
          {daftar.length === 0 && (
            <p className="redup">
              {!cari && tab === 'favorit'
                ? 'Belum ada produk favorit. Favorit muncul otomatis dari produk terlaris 30 hari terakhir.'
                : 'Produk tidak ditemukan.'}
            </p>
          )}
        </div>
      </section>

      <aside className="kasir-keranjang">
        <div className="keranjang-kepala">
          <h3>Keranjang</h3>
          <div className="aksi">
            <Tombol variant="garis" onClick={() => setModal('parkiran')}>
              Parkiran ({parkiran.length})
            </Tombol>
            <Tombol variant="garis" onClick={parkirkan} disabled={keranjang.length === 0}>
              Parkir
            </Tombol>
          </div>
        </div>

        <button className="pelanggan-pilih" onClick={() => setModal('pelanggan')}>
          {pelanggan ? (
            <>
              <strong>{pelanggan.nama}</strong>
              {pelanggan.hutang > 0 && <small> · hutang {rupiah(pelanggan.hutang)}</small>}
            </>
          ) : (
            'Pilih pelanggan (opsional)'
          )}
        </button>

        <div className="keranjang-daftar">
          {keranjang.length === 0 && <p className="redup">Pilih produk untuk memulai transaksi.</p>}
          {keranjang.map((i, idx) => (
            <div key={i.produkId} className="keranjang-baris">
              <div className="keranjang-atas">
                <strong>{i.nama}</strong>
                <button className="btn-ikon" aria-label="Hapus" onClick={() => setQty(idx, 0)}>
                  ×
                </button>
              </div>
              <div className="keranjang-bawah">
                <div className="qty">
                  <button onClick={() => setQty(idx, i.qty - 1)}>−</button>
                  <button className="qty-angka" onClick={() => setModal({ jenis: 'qty', idx })}>
                    {i.qty}
                  </button>
                  <button onClick={() => setQty(idx, i.qty + 1)}>+</button>
                </div>
                <small className="redup">× {rupiah(i.harga)}</small>
                <strong>{rupiah(i.harga * i.qty - i.diskon)}</strong>
              </div>
              <button className="tautan" onClick={() => setModal({ jenis: 'diskonItem', idx })}>
                {i.diskon > 0 ? `Diskon -${rupiah(i.diskon)}` : '+ Diskon item'}
              </button>
            </div>
          ))}
        </div>

        <div className="keranjang-total">
          <div className="baris-total">
            <span>Subtotal</span>
            <span>{rupiah(hit.subtotal)}</span>
          </div>
          <div className="baris-total">
            <button
              className="tautan"
              onClick={() => setModal('diskonTrx')}
              disabled={hit.subtotal === 0}
            >
              {hit.diskon > 0 ? 'Diskon transaksi' : '+ Diskon transaksi'}
            </button>
            <span>{hit.diskon > 0 ? `-${rupiah(hit.diskon)}` : ''}</span>
          </div>
          {hit.serviceCharge > 0 && (
            <div className="baris-total">
              <span>Service ({setting.serviceCharge}%)</span>
              <span>{rupiah(hit.serviceCharge)}</span>
            </div>
          )}
          {hit.pajak > 0 && (
            <div className="baris-total">
              <span>Pajak ({setting.pajakPersen}%)</span>
              <span>{rupiah(hit.pajak)}</span>
            </div>
          )}
          <div className="baris-total besar">
            <span>Total</span>
            <strong>{rupiah(hit.total)}</strong>
          </div>
          <div className="aksi">
            <Tombol variant="garis" onClick={kosongkan} disabled={keranjang.length === 0}>
              Kosongkan
            </Tombol>
            <Tombol
              className="lebar-penuh"
              onClick={() => setModal('bayar')}
              disabled={hit.total <= 0}
            >
              Bayar
            </Tombol>
          </div>
        </div>
      </aside>

      {modal?.jenis === 'qty' && (
        <ModalAngka
          judul={`Jumlah: ${keranjang[modal.idx].nama}`}
          awal={keranjang[modal.idx].qty}
          satuan={keranjang[modal.idx].satuan}
          onTutup={() => setModal(null)}
          onOk={(n) => (setQty(modal.idx, n), setModal(null))}
        />
      )}
      {modal?.jenis === 'diskonItem' && (
        <ModalDiskon
          judul={`Diskon: ${keranjang[modal.idx].nama}`}
          basis={keranjang[modal.idx].harga * keranjang[modal.idx].qty}
          awal={keranjang[modal.idx].diskon}
          onTutup={() => setModal(null)}
          onOk={(n) => (ubahBaris(modal.idx, { diskon: n }), setModal(null))}
        />
      )}
      {modal === 'diskonTrx' && (
        <ModalDiskon
          judul="Diskon transaksi"
          basis={hit.subtotal}
          awal={diskonTrx}
          onTutup={() => setModal(null)}
          onOk={(n) => (setDiskonTrx(n), setModal(null))}
        />
      )}
      {modal === 'pelanggan' && (
        <ModalPelanggan
          onTutup={() => setModal(null)}
          onPilih={(p) => (setPelanggan(p), setModal(null))}
        />
      )}
      {modal === 'parkiran' && (
        <Modal judul="Transaksi diparkir" onTutup={() => setModal(null)}>
          {parkiran.length === 0 && <p className="redup">Tidak ada transaksi yang diparkir.</p>}
          {parkiran.map((p) => (
            <div key={p.id} className="parkir-baris">
              <div>
                <strong>{p.nama || `Parkir #${p.id}`}</strong>
                <small className="redup">
                  {' '}
                  · {p.items.reduce((a, i) => a + i.qty, 0)} barang
                  {p.kasir ? ` · ${p.kasir.nama}` : ''}
                </small>
              </div>
              <div className="aksi">
                <Tombol onClick={() => bukaParkir(p)}>Buka</Tombol>
                <Tombol variant="bahaya" onClick={() => buangParkir(p)}>
                  Hapus
                </Tombol>
              </div>
            </div>
          ))}
        </Modal>
      )}
      {modal === 'bayar' && (
        <ModalBayar
          total={hit.total}
          pelanggan={pelanggan}
          onSubmit={selesaikan}
          onTutup={() => setModal(null)}
        />
      )}
      {struk && (
        <ModalStruk
          trx={struk}
          setting={setting}
          tutupLabel="Transaksi baru"
          onTutup={() => (setStruk(null), cariRef.current?.focus())}
        />
      )}
    </div>
    </>
  );
}

// Diskon dalam Rp atau %, selalu disimpan sebagai nominal Rp
function ModalDiskon({ judul, basis, awal, onOk, onTutup }) {
  const [mode, setMode] = useState('RP');
  return (
    <ModalAngka
      key={mode}
      judul={judul}
      awal={mode === 'RP' ? awal || '' : ''}
      satuan={mode === 'RP' ? 'Rp' : '%'}
      onTutup={onTutup}
      onOk={(n) =>
        onOk(
          mode === 'RP'
            ? Math.min(n, basis)
            : Math.min(Math.round((basis * Math.min(n, 100)) / 100), basis),
        )
      }
    >
      <div className="chip-baris">
        {[
          ['RP', 'Rupiah'],
          ['PERSEN', 'Persen'],
        ].map(([k, l]) => (
          <button
            key={k}
            className={`chip ${mode === k ? 'aktif' : ''}`}
            onClick={() => setMode(k)}
          >
            {l}
          </button>
        ))}
        <button className="chip" onClick={() => onOk(0)}>
          Hapus diskon
        </button>
      </div>
    </ModalAngka>
  );
}

function ModalPelanggan({ onPilih, onTutup }) {
  const [q, setQ] = useState('');
  const [data, setData] = useState([]);
  useEffect(() => {
    const t = setTimeout(
      () =>
        api
          .get(`/kasir/pelanggan?q=${encodeURIComponent(q)}`)
          .then(setData)
          .catch(() => setData([])),
      250,
    );
    return () => clearTimeout(t);
  }, [q]);
  return (
    <Modal judul="Pilih pelanggan" onTutup={onTutup}>
      <input
        className="kasir-cari"
        autoFocus
        placeholder="Cari nama atau telepon..."
        value={q}
        onChange={(e) => setQ(e.target.value)}
      />
      <div className="pelanggan-daftar">
        <button className="parkir-baris" onClick={() => onPilih(null)}>
          Tanpa pelanggan
        </button>
        {data.map((p) => (
          <button key={p.id} className="parkir-baris" onClick={() => onPilih(p)}>
            <span>
              <strong>{p.nama}</strong> <small className="redup">{p.telepon}</small>
            </span>
            {p.hutang > 0 && <small className="teks-bahaya">hutang {rupiah(p.hutang)}</small>}
          </button>
        ))}
        {data.length === 0 && <p className="redup">Pelanggan tidak ditemukan.</p>}
      </div>
    </Modal>
  );
}
