import { NavLink, Outlet } from 'react-router-dom';
import { useAuth } from '../context/AuthContext.jsx';
import { Tombol } from './ui.jsx';

// Anggota lain: tambahkan menu di sini. "role" membatasi siapa yang melihat menu.
export const MENU = [
  { ke: '/', label: 'Beranda', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/kasir', label: 'Kasir', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/riwayat', label: 'Riwayat Transaksi', role: ['OWNER', 'ADMIN', 'KASIR'] },
  { ke: '/pengguna', label: 'Pengguna', role: ['OWNER', 'ADMIN'] },
  { ke: '/pengaturan', label: 'Pengaturan Toko', role: ['OWNER', 'ADMIN'] },
  { ke: '/log', label: 'Log Aktivitas', role: ['OWNER', 'ADMIN'] },
];

export default function Layout() {
  const { user, keluar, punyaRole } = useAuth();
  return (
    <div className="layout">
      <aside className="sisi">
        <div className="merek">Pangkalan Rafael</div>
        <nav>
          {MENU.filter((m) => punyaRole(...m.role)).map((m) => (
            <NavLink key={m.ke} to={m.ke} end={m.ke === '/'}>
              {m.label}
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
