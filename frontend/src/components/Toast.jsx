import { createContext, useCallback, useContext, useState } from 'react';

const ToastContext = createContext(null);
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }) {
  const [daftar, setDaftar] = useState([]);

  const tampil = useCallback((pesan, tipe = 'ok') => {
    const id = Date.now() + Math.random();
    setDaftar((d) => [...d, { id, pesan, tipe }]);
    setTimeout(() => setDaftar((d) => d.filter((t) => t.id !== id)), 3500);
  }, []);

  return (
    <ToastContext.Provider value={tampil}>
      {children}
      <div className="toast-wadah">
        {daftar.map((t) => (
          <div key={t.id} className={`toast toast-${t.tipe}`}>
            {t.pesan}
          </div>
        ))}
      </div>
    </ToastContext.Provider>
  );
}
