// Klien API bersama. Semua anggota memakai fungsi ini: api.get('/produk'), api.post('/produk', data)
const KUNCI_TOKEN = 'kasir_token';

export const getToken = () => localStorage.getItem(KUNCI_TOKEN);
export const setToken = (t) =>
  t ? localStorage.setItem(KUNCI_TOKEN, t) : localStorage.removeItem(KUNCI_TOKEN);

async function request(method, path, body) {
  const res = await fetch(`/api${path}`, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(getToken() && { Authorization: `Bearer ${getToken()}` }),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && path !== '/auth/login') {
      setToken(null);
      window.dispatchEvent(new Event('sesi-berakhir'));
    }
    throw new Error(data.pesan || 'Terjadi kesalahan');
  }
  return data;
}

async function upload(path, formData) {
  const res = await fetch(`/api${path}`, {
    method: 'POST',
    headers: {
      ...(getToken() && { Authorization: `Bearer ${getToken()}` }),
    },
    body: formData,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401) {
      setToken(null);
      window.dispatchEvent(new Event('sesi-berakhir'));
    }
    throw new Error(data.pesan || 'Gagal mengunggah file');
  }
  return data;
}

// Tambahkan fungsi ini di atas `export const api = ...`
async function download(path, namaFile) {
  const res = await fetch(`/api${path}`, {
    method: 'GET',
    headers: {
      ...(getToken() && { Authorization: `Bearer ${getToken()}` }),
    },
  });
  if (!res.ok) {
    const data = await res.json().catch(() => ({}));
    if (res.status === 401) {
      setToken(null);
      window.dispatchEvent(new Event('sesi-berakhir'));
    }
    throw new Error(data.pesan || 'Gagal mengunduh berkas');
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = namaFile;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}

export const api = {
  get: (p) => request('GET', p),
  post: (p, b) => request('POST', p, b),
  put: (p, b) => request('PUT', p, b),
  delete: (p) => request('DELETE', p),
  upload,
  download,
};