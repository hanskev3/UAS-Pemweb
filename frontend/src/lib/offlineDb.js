// Penyimpanan lokal IndexedDB untuk Mode Offline (katalog produk & antrean transaksi)
const NAMA_DB = 'pangkalan_rafael_offline';
const VERSI_DB = 1;
const STORE_KATALOG = 'katalog';
const STORE_ANTREAN = 'antrean';

function bukaDb() {
  return new Promise((resolve, reject) => {
    const req = indexedDB.open(NAMA_DB, VERSI_DB);
    req.onupgradeneeded = () => {
      const db = req.result;
      if (!db.objectStoreNames.contains(STORE_KATALOG)) {
        db.createObjectStore(STORE_KATALOG, { keyPath: 'kunci' });
      }
      if (!db.objectStoreNames.contains(STORE_ANTREAN)) {
        db.createObjectStore(STORE_ANTREAN, { keyPath: 'clientId' });
      }
    };
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

async function jalankan(storeName, mode, aksi) {
  const db = await bukaDb();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, mode);
    const store = tx.objectStore(storeName);
    const req = aksi(store);
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

// ---- Katalog Offline ----
export async function simpanKatalogLokal(data) {
  await jalankan(STORE_KATALOG, 'readwrite', (s) =>
    s.put({
      kunci: 'utama',
      ...data,
      disimpanAt: new Date().toISOString(),
    }),
  );
}

export async function ambilKatalogLokal() {
  const hasil = await jalankan(STORE_KATALOG, 'readonly', (s) => s.get('utama'));
  return hasil || null;
}

// ---- Antrean Transaksi Offline ----
export async function tambahAntreanOffline(transaksi) {
  await jalankan(STORE_ANTREAN, 'readwrite', (s) =>
    s.put({
      ...transaksi,
      statusSync: 'MENUNGGU',
      alasanKonflik: null,
      createdAtOffline: transaksi.createdAtOffline || new Date().toISOString(),
    }),
  );
  window.dispatchEvent(new Event('antrean-berubah'));
}

export async function ambilAntreanOffline() {
  const semua = await jalankan(STORE_ANTREAN, 'readonly', (s) => s.getAll());
  return (semua || []).sort((a, b) =>
    (a.createdAtOffline || '').localeCompare(b.createdAtOffline || ''),
  );
}

export async function hapusAntreanOffline(clientId) {
  await jalankan(STORE_ANTREAN, 'readwrite', (s) => s.delete(clientId));
  window.dispatchEvent(new Event('antrean-berubah'));
}

export async function hitungAntreanOffline() {
  const jumlah = await jalankan(STORE_ANTREAN, 'readonly', (s) => s.count());
  return jumlah || 0;
}

// Sinkronisasi seluruh antrean ke server
export async function sinkronkanAntrean(api) {
  const antrean = await ambilAntreanOffline();
  if (antrean.length === 0) {
    return { total: 0, berhasil: 0, duplikat: 0, konflik: 0 };
  }

  const payload = antrean.map((a) => ({
    clientId: a.clientId,
    createdAtOffline: a.createdAtOffline,
    totalLokal: a.totalLokal,
    pelangganId: a.pelangganId ?? null,
    items: a.items,
    diskon: a.diskon || 0,
    pembayaran: a.pembayaran,
    jatuhTempo: a.jatuhTempo ?? null,
    catatan: a.catatan ?? null,
  }));

  const res = await api.post('/sync/transaksi', { transaksi: payload });
  const petaLokal = new Map(antrean.map((a) => [a.clientId, a]));

  for (const item of res.hasil || []) {
    if (item.status === 'BERHASIL' || item.status === 'DUPLIKAT') {
      await jalankan(STORE_ANTREAN, 'readwrite', (s) => s.delete(item.clientId));
    } else if (item.status === 'KONFLIK') {
      const lama = petaLokal.get(item.clientId);
      if (lama) {
        await jalankan(STORE_ANTREAN, 'readwrite', (s) =>
          s.put({ ...lama, statusSync: 'KONFLIK', alasanKonflik: item.alasan }),
        );
      }
    }
  }

  window.dispatchEvent(new Event('antrean-berubah'));
  window.dispatchEvent(new Event('stok-berubah'));
  return res.ringkasan;
}