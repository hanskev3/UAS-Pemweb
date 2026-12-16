import { useState } from 'react';
import { Modal, Tombol } from './ui.jsx';
import { rupiah, tanggalWaktu } from '../lib/format.js';
import { nomorWA, teksStruk } from '../lib/struk.js';

// Struk di layar sekaligus format cetak thermal (58mm / 80mm)
export function Struk({ trx, setting, ukuran = 80 }) {
  const lebar = ukuran === 58 ? 48 : 72; // area cetak efektif (mm)
  return (
    <div className="struk struk-cetak" style={{ width: `${lebar}mm` }}>
      <style>{`@media print { @page { size: ${ukuran}mm auto; margin: 0; } }`}</style>
      <div className="struk-tengah">
        <strong>{setting?.namaToko}</strong>
        <div>{setting?.alamat}</div>
        {setting?.telepon && <div>Telp: {setting.telepon}</div>}
      </div>
      <hr />
      <div className="struk-baris">
        <span>No</span>
        <span>{trx.noStruk}</span>
      </div>
      <div className="struk-baris">
        <span>Tanggal</span>
        <span>{tanggalWaktu(trx.createdAt)}</span>
      </div>
      {trx.kasir && (
        <div className="struk-baris">
          <span>Kasir</span>
          <span>{trx.kasir.nama}</span>
        </div>
      )}
      {trx.pelanggan && (
        <div className="struk-baris">
          <span>Pelanggan</span>
          <span>{trx.pelanggan.nama}</span>
        </div>
      )}
      {trx.status === 'BATAL' && <div className="struk-tengah struk-batal">*** DIBATALKAN ***</div>}
      <hr />
      {trx.item.map((i) => (
        <div key={i.id} className="struk-item">
          <div>{i.nama}</div>
          <div className="struk-baris">
            <span>
              {i.qty} x {rupiah(i.harga).replace('Rp ', '')}
            </span>
            <span>{rupiah(i.harga * i.qty).replace('Rp ', '')}</span>
          </div>
          {i.diskon > 0 && (
            <div className="struk-baris">
              <span>Diskon</span>
              <span>-{rupiah(i.diskon).replace('Rp ', '')}</span>
            </div>
          )}
        </div>
      ))}
      <hr />
      <div className="struk-baris">
        <span>Subtotal</span>
        <span>{rupiah(trx.subtotal)}</span>
      </div>
      {trx.diskon > 0 && (
        <div className="struk-baris">
          <span>Diskon</span>
          <span>-{rupiah(trx.diskon)}</span>
        </div>
      )}
      {trx.serviceCharge > 0 && (
        <div className="struk-baris">
          <span>Service</span>
          <span>{rupiah(trx.serviceCharge)}</span>
        </div>
      )}
      {trx.pajak > 0 && (
        <div className="struk-baris">
          <span>Pajak</span>
          <span>{rupiah(trx.pajak)}</span>
        </div>
      )}
      <div className="struk-baris struk-total">
        <span>TOTAL</span>
        <span>{rupiah(trx.total)}</span>
      </div>
      {trx.pembayaran.map((p) => (
        <div key={p.id} className="struk-baris">
          <span>{p.metode}</span>
          <span>{rupiah(p.jumlah)}</span>
        </div>
      ))}
      {trx.hutang > 0 && (
        <div className="struk-baris">
          <span>HUTANG</span>
          <span>{rupiah(trx.hutang)}</span>
        </div>
      )}
      {trx.kembalian > 0 && (
        <div className="struk-baris">
          <span>Kembalian</span>
          <span>{rupiah(trx.kembalian)}</span>
        </div>
      )}
      <hr />
      <div className="struk-tengah">{setting?.footerStruk}</div>
    </div>
  );
}

export function ModalStruk({ trx, setting, onTutup, tutupLabel = 'Tutup' }) {
  const [ukuran, setUkuran] = useState(setting?.ukuranPrinter === 58 ? 58 : 80);
  const [telepon, setTelepon] = useState(trx.pelanggan?.telepon || '');

  function kirimWA() {
    const nomor = nomorWA(telepon);
    const url = `https://wa.me/${nomor}?text=${encodeURIComponent(teksStruk(trx, setting))}`;
    window.open(url, '_blank', 'noopener');
  }

  return (
    <Modal judul={`Struk ${trx.noStruk}`} onTutup={onTutup}>
      <div className="struk-pratinjau">
        <Struk trx={trx} setting={setting} ukuran={ukuran} />
      </div>
      <div className="struk-alat">
        <label className="field">
          <span>Ukuran kertas</span>
          <select value={ukuran} onChange={(e) => setUkuran(Number(e.target.value))}>
            <option value={80}>80 mm</option>
            <option value={58}>58 mm</option>
          </select>
        </label>
        <label className="field">
          <span>Nomor WhatsApp pembeli</span>
          <input
            inputMode="tel"
            placeholder="08xxxxxxxxxx"
            value={telepon}
            onChange={(e) => setTelepon(e.target.value)}
          />
        </label>
      </div>
      <div className="aksi kanan jarak">
        <Tombol variant="garis" onClick={kirimWA} disabled={!nomorWA(telepon)}>
          Kirim WhatsApp
        </Tombol>
        <Tombol variant="garis" onClick={() => window.print()}>
          Cetak
        </Tombol>
        <Tombol onClick={onTutup}>{tutupLabel}</Tombol>
      </div>
    </Modal>
  );
}
