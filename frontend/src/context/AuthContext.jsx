import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api, getToken, setToken } from '../lib/api.js';

const AuthContext = createContext(null);
export const useAuth = () => useContext(AuthContext);

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null);
  const [memuat, setMemuat] = useState(Boolean(getToken()));

  const keluar = useCallback(() => {
    setToken(null);
    setUser(null);
  }, []);

  useEffect(() => {
    if (!getToken()) return;
    api
      .get('/auth/me')
      .then(setUser)
      .catch(keluar)
      .finally(() => setMemuat(false));
  }, [keluar]);

  useEffect(() => {
    window.addEventListener('sesi-berakhir', keluar);
    return () => window.removeEventListener('sesi-berakhir', keluar);
  }, [keluar]);

  async function masuk(username, password) {
    const data = await api.post('/auth/login', { username, password });
    setToken(data.token);
    setUser(data.user);
  }

  const punyaRole = (...roles) => Boolean(user) && roles.includes(user.role);

  return (
    <AuthContext.Provider value={{ user, memuat, masuk, keluar, punyaRole }}>
      {children}
    </AuthContext.Provider>
  );
}
