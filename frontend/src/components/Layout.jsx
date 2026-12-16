import { useCallback, useEffect, useState } from 'react';
import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { api } from '../lib/api.js';
import { Tombol } from './ui.jsx';

// Anggota lain: tambahkan menu di sini. "role" membatasi siapa yang melihat menu.
export const MENU = [
  { ke: '/', label: 'Beranda', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/kasir', label: 'Kasir', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/riwayat', label: 'Riwayat Transaksi', role: ['OWNER', 'ADMIN', 'KASIR'] },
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
  const [jumlahMenipis, setJumlahMenipis] = useState(0);

  const muatPeringatan = useCallback(() => {
    api
      .get('/produk/stok-menipis')
      .then((res) => setJumlahMenipis(res.jumlah || 0))
      .catch(() => {});
  }, []);

  useEffect(() => {
    muatPeringatan();
    window.addEventListener('stok-berubah', muatPeringatan);
    return () => window.removeEventListener('stok-berubah', muatPeringatan);
  }, [muatPeringatan]);

  return (
    <div className="layout">
      <aside className="sisi">
        <div className="merek">Pangkalan Rafael</div>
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