import { useAuth } from '../context/AuthContext.jsx';

export default function Beranda() {
  const { user } = useAuth();
  return (
    <>
      <h2>Selamat datang, {user.nama}</h2>
      <p className="redup">
        Menu di samping menyesuaikan role Anda ({user.role}). Gunakan menu Pelanggan & Member, Hutang Pelanggan, Shift Kas, dan Kas Masuk/Keluar untuk mengelola pelanggan serta rekonsiliasi kas harian.
      </p>
    </>
  );
}
