// Komponen UI bersama: Tombol, Modal, Tabel, Field. Dipakai semua halaman.
export function Tombol({ variant = 'utama', className = '', ...props }) {
  return <button className={`btn btn-${variant} ${className}`} {...props} />;
}

export function Field({ label, children }) {
  return (
    <label className="field">
      <span>{label}</span>
      {children}
    </label>
  );
}

export function Modal({ judul, onTutup, children }) {
  return (
    <div className="modal-latar" onMouseDown={(e) => e.target === e.currentTarget && onTutup()}>
      <div className="modal" role="dialog" aria-modal="true">
        <div className="modal-kepala">
          <h3>{judul}</h3>
          <button className="btn-ikon" onClick={onTutup} aria-label="Tutup">
            ×
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}

// kolom: [{ judul, render: (baris) => node }]
export function Tabel({ kolom, data, kosong = 'Belum ada data' }) {
  return (
    <div className="tabel-wadah">
      <table className="tabel">
        <thead>
          <tr>
            {kolom.map((k) => (
              <th key={k.judul}>{k.judul}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.length === 0 && (
            <tr>
              <td colSpan={kolom.length} className="kosong">
                {kosong}
              </td>
            </tr>
          )}
          {data.map((baris) => (
            <tr key={baris.id}>
              {kolom.map((k) => (
                <td key={k.judul}>{k.render(baris)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
