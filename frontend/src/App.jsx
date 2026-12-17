import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import ChatWidget from './components/ChatWidget.jsx';
import Login from './pages/Login.jsx';
import Beranda from './pages/Beranda.jsx';
import Pengguna from './pages/Pengguna.jsx';
import Pengaturan from './pages/Pengaturan.jsx';
import Log from './pages/Log.jsx';
import Kasir from './pages/Kasir.jsx';
import Riwayat from './pages/Riwayat.jsx';
import Produk from './pages/Produk.jsx';
import Stok from './pages/Stok.jsx';
import Supplier from './pages/Supplier.jsx';
import PromoPaket from './pages/PromoPaket.jsx';
import Pelanggan from './pages/Pelanggan.jsx';
import Hutang from './pages/Hutang.jsx';
import Shift from './pages/Shift.jsx';
import Kas from './pages/Kas.jsx';
import Laporan from './pages/Laporan.jsx';
import AsistenAI from './pages/AsistenAI.jsx';

function Terlindungi({ role, children }) {
  const { user, memuat, punyaRole } = useAuth();
  if (memuat) return <p className="memuat">Memuat...</p>;
  if (!user) return <Navigate to="/login" replace />;
  if (role && !punyaRole(...role)) return <Navigate to="/" replace />;
  return children;
}

export default function App() {
  const { user, memuat } = useAuth();
  const staf = ['OWNER', 'ADMIN'];

  return (
    <>
      <Routes>
        <Route path="/login" element={!memuat && user ? <Navigate to="/" replace /> : <Login />} />
        <Route
          element={
            <Terlindungi>
              <Layout />
            </Terlindungi>
          }
        >
          <Route index element={<Beranda />} />
          <Route path="kasir" element={<Kasir />} />
          <Route path="riwayat" element={<Riwayat />} />
          <Route path="pelanggan" element={<Pelanggan />} />
          <Route path="hutang" element={<Hutang />} />
          <Route path="shift" element={<Shift />} />
          <Route path="kas" element={<Kas />} />
          <Route path="produk" element={<Produk />} />
          <Route path="stok" element={<Stok />} />
          <Route
            path="laporan"
            element={
              <Terlindungi role={staf}>
                <Laporan />
              </Terlindungi>
            }
          />
          <Route path="ai" element={<AsistenAI />} />
          <Route
            path="supplier"
            element={
              <Terlindungi role={staf}>
                <Supplier />
              </Terlindungi>
            }
          />
          <Route
            path="promo-paket"
            element={
              <Terlindungi role={staf}>
                <PromoPaket />
              </Terlindungi>
            }
          />
          <Route
            path="pengguna"
            element={
              <Terlindungi role={staf}>
                <Pengguna />
              </Terlindungi>
            }
          />
          <Route
            path="pengaturan"
            element={
              <Terlindungi role={staf}>
                <Pengaturan />
              </Terlindungi>
            }
          />
          <Route
            path="log"
            element={
              <Terlindungi role={staf}>
                <Log />
              </Terlindungi>
            }
          />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>

      {user && <ChatWidget />}
    </>
  );
}