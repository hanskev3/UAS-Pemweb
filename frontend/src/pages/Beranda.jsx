import { useAuth } from '../context/AuthContext.jsx';

export default function Beranda() {
  const { user } = useAuth();
  return (
    <>
      <h2>Selamat datang, {user.nama}</h2>
      <p className="redup">
        Menu di samping menyesuaikan role Anda ({user.role}). Halaman kasir, produk, pelanggan, dan
        laporan akan ditambahkan oleh anggota tim lain.
      </p>
    </>
  );
}
