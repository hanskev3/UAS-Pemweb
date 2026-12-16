import { useState } from 'react';
import { Modal, Tombol } from './ui.jsx';

// Keypad angka untuk qty, diskon, dan nominal. children tampil di atas keypad (mis. pilihan Rp/%).
export default function ModalAngka({ judul, awal = '', satuan = '', children, onOk, onTutup }) {
  const [nilai, setNilai] = useState(awal === '' ? '' : String(awal));

  const tekan = (k) => {
    if (k === '⌫') return setNilai((n) => n.slice(0, -1));
    if (k === 'C') return setNilai('');
    setNilai((n) => {
      const baru = (n + k).replace(/^0+(?=\d)/, '');
      return baru.length > 9 ? n : baru;
    });
  };

  return (
    <Modal judul={judul} onTutup={onTutup}>
      {children}
      <div className="keypad-layar">
        {Number(nilai || 0).toLocaleString('id-ID')} <small>{satuan}</small>
      </div>
      <div className="keypad">
        {['1', '2', '3', '4', '5', '6', '7', '8', '9', 'C', '0', '⌫'].map((k) => (
          <button key={k} type="button" className="keypad-tombol" onClick={() => tekan(k)}>
            {k}
          </button>
        ))}
      </div>
      <div className="aksi kanan jarak">
        <Tombol variant="garis" onClick={onTutup}>
          Batal
        </Tombol>
        <Tombol onClick={() => onOk(Number(nilai || 0))}>OK</Tombol>
      </div>
    </Modal>
  );
}
