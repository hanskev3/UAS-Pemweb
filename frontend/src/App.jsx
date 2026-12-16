import { Navigate, Route, Routes } from 'react-router-dom';
import { useAuth } from './context/AuthContext.jsx';
import Layout from './components/Layout.jsx';
import Login from './pages/Login.jsx';
import Beranda from './pages/Beranda.jsx';
import Pengguna from './pages/Pengguna.jsx';
import Pengaturan from './pages/Pengaturan.jsx';
import Log from './pages/Log.jsx';
import Kasir from './pages/Kasir.jsx';
import Riwayat from './pages/Riwayat.jsx';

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
  );
}
