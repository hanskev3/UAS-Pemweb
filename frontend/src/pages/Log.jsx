import { useEffect, useState } from 'react';
import { api } from '../lib/api.js';
import { useToast } from '../components/Toast.jsx';
import { Tabel, Tombol } from '../components/ui.jsx';

export default function Log() {
  const toast = useToast();
  const [halaman, setHalaman] = useState(1);
  const [hasil, setHasil] = useState({ data: [], total: 0, perHalaman: 25 });

  useEffect(() => {
    api
      .get(`/logs?halaman=${halaman}`)
      .then(setHasil)
      .catch((e) => toast(e.message, 'galat'));
  }, [halaman, toast]);

  const totalHalaman = Math.max(1, Math.ceil(hasil.total / hasil.perHalaman));

  return (
    <>
      <h2>Log Aktivitas</h2>
      <Tabel
        data={hasil.data}
        kolom={[
          { judul: 'Waktu', render: (l) => new Date(l.createdAt).toLocaleString('id-ID') },
          { judul: 'Pengguna', render: (l) => l.user?.nama || '-' },
          { judul: 'Aksi', render: (l) => l.aksi },
          { judul: 'Detail', render: (l) => l.detail || '-' },
        ]}
      />
      <div className="aksi kanan jarak">
        <Tombol variant="garis" disabled={halaman <= 1} onClick={() => setHalaman(halaman - 1)}>
          Sebelumnya
        </Tombol>
        <span className="redup">
          {halaman} / {totalHalaman}
        </span>
        <Tombol
          variant="garis"
          disabled={halaman >= totalHalaman}
          onClick={() => setHalaman(halaman + 1)}
        >
          Berikutnya
        </Tombol>
      </div>
    </>
  );
}
