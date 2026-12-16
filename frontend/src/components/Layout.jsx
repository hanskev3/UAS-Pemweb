import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { hitungAntreanOffline, sinkronkanAntrean } from '../lib/offlineDb.js';
import { useToast } from './Toast.jsx';
import { Tombol } from './ui.jsx';

export const MENU = [
  { ke: '/', label: 'Beranda', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/kasir', label: 'Kasir', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/riwayat', label: 'Riwayat Transaksi', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/laporan', label: 'Laporan', role: ['OWNER', 'ADMIN'] },
  { ke: '/ai', label: 'Asisten AI & Restock', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/pelanggan', label: 'Pelanggan & Member', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/hutang', label: 'Hutang Pelanggan', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/shift', label: 'Shift Kas', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/kas', label: 'Kas Masuk/Keluar', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/produk', label: 'Produk', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/stok', label: 'Stok', role: ['OWNER', 'ADMIN', 'KASIR'], badgeStok: true },
  { ke: '/supplier', label: 'Supplier', role: ['OWNER', 'ADMIN'] },
  { ke: '/promo-paket', label: 'Promo & Paket', role: ['OWNER', 'ADMIN'] },
  { ke: '/pengguna', label: 'Pengguna', role: ['OWNER', 'ADMIN'] },
  { ke: '/pengaturan', label: 'Pengaturan Toko', role: ['OWNER', 'ADMIN'] },
  { ke: '/log', label: 'Log Aktivitas', role: ['OWNER', 'ADMIN'] },
];

export default function Layout() {
  const { user, keluar, punyaRole } = useAuth();
  const toast = useToast();
  const [jumlahMenipis, setJumlahMenipis] = useState(0);
  const [online, setOnline] = useState(() => navigator.onLine);
  const [antreanOffline, setAntreanOffline] = useState(0);
  const [sedangSync, setSedangSync] = useState(false);

  const muatPeringatan = useCallback(() => {
    if (!navigator.onLine) return;
    api
      .get('/produk/stok-menipis')
      .then((res) => setJumlahMenipis(res.jumlah || 0))
      .catch(() => {});
  }, []);

  const muatAntrean = useCallback(() => {
    hitungAntreanOffline()
      .then(setAntreanOffline)
      .catch(() => {});
  }, []);

  const jalankanSync = useCallback(async () => {
    if (!navigator.onLine || sedangSync) return;
    const jumlah = await hitungAntreanOffline().catch(() => 0);
    if (jumlah === 0) return;

    setSedangSync(true);
    try {
      const r = await sinkronkanAntrean(api);
      if (r.berhasil > 0) toast(`${r.berhasil} transaksi offline berhasil disinkronkan`);
      if (r.konflik > 0) toast(`${r.konflik} transaksi offline mengalami konflik`, 'galat');
    } catch {
      // Tetap di antrean, dicoba lagi saat koneksi stabil
    } finally {
      setSedangSync(false);
      muatAntrean();
    }
  }, [sedangSync, toast, muatAntrean]);

  useEffect(() => {
    muatPeringatan();
    muatAntrean();

    const saatOnline = () => {
      setOnline(true);
      toast('Koneksi kembali online. Menyinkronkan data...');
      jalankanSync();
      muatPeringatan();
    };
    const saatOffline = () => {
      setOnline(false);
      toast('Koneksi terputus. Mode offline aktif di Kasir.', 'galat');
    };

    window.addEventListener('stok-berubah', muatPeringatan);
    window.addEventListener('antrean-berubah', muatAntrean);
    window.addEventListener('online', saatOnline);
    window.addEventListener('offline', saatOffline);
    return () => {
      window.removeEventListener('stok-berubah', muatPeringatan);
      window.removeEventListener('antrean-berubah', muatAntrean);
      window.removeEventListener('online', saatOnline);
      window.removeEventListener('offline', saatOffline);
    };
  }, [muatPeringatan, muatAntrean, jalankanSync, toast]);

  return (
    <div className="layout">
      <aside className="sisi">
        <div className="merek">Pangkalan Rafael</div>
        <div className={`status-jaringan ${online ? 'is-online' : 'is-offline'}`}>
          <span className="titik-status" />
          <span>{online ? 'Online' : 'Offline'}</span>
          {antreanOffline > 0 && (
            <button
              type="button"
              className="btn-sync-mini"
              disabled={!online || sedangSync}
              onClick={jalankanSync}
              title="Sinkronkan transaksi offline"
            >
              {sedangSync ? 'Sync...' : `${antreanOffline} antrean`}
            </button>
          )}
        </div>
        <nav>
          {MENU.filter((m) => punyaRole(...m.role)).map((m) => (
            <NavLink key={m.ke} to={m.ke} end={m.ke === '/'}>
              <span className="nav-link-isi">
                <span>{m.label}</span>
                {m.badgeStok && jumlahMenipis > 0 && (
                  <span className="badge-peringatan" title={`${jumlahMenipis} produk stok menipis`}>
                    {jumlahMenipis}
                  </span>
                )}
              </span>
            </NavLink>
          ))}
        </nav>
        <div className="sisi-bawah">
          <div className="profil">
            <strong>{user.nama}</strong>
            <small>{user.role}</small>
          </div>
          <Tombol variant="garis" onClick={keluar}>
            Keluar
          </Tombol>
        </div>
      </aside>
      <main className="konten">
        <Outlet />
      </main>
    </div>
  );
}