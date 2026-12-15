import { useState } from 'react';
import { useAuth } from '../context/AuthContext.jsx';
import { Field, Tombol } from '../components/ui.jsx';

export default function Login() {
  const { masuk } = useAuth();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [galat, setGalat] = useState('');
  const [proses, setProses] = useState(false);

  async function kirim(e) {
    e.preventDefault();
    setGalat('');
    setProses(true);
    try {
      await masuk(username.trim(), password);
    } catch (err) {
      setGalat(err.message);
    } finally {
      setProses(false);
    }
  }

  return (
    <div className="login-latar">
      <form className="login-kartu" onSubmit={kirim}>
        <h1>Pangkalan Rafael</h1>
        <p className="redup">Masuk untuk mengelola toko</p>
        <Field label="Username">
          <input
            value={username}
            onChange={(e) => setUsername(e.target.value)}
            autoFocus
            required
          />
        </Field>
        <Field label="Password">
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            required
          />
        </Field>
        {galat && <div className="galat">{galat}</div>}
        <Tombol type="submit" disabled={proses}>
          {proses ? 'Memproses...' : 'Masuk'}
        </Tombol>
      </form>
    </div>
  );
}
