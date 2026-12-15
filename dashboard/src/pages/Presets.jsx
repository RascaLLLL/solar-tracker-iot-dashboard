import { useState } from 'react';
import { BookMarked, Pencil, Play, Plus, Trash2 } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { PresetModal, PresetThumb } from '../components/Presets';
import StatusPill from '../components/StatusPill';

export default function Presets() {
  const { presets, savePresets, send, toast, telemetry, settings } = useDevice();
  const [modal, setModal] = useState(null); // null | {} | preset

  const apply = (p) => {
    if (send({ move: { pan: p.pan, tilt: p.tilt } })) toast(`Bergerak ke “${p.name}”`, 'success');
  };
  const remove = (p) => {
    if (!window.confirm(`Hapus preset “${p.name}”?`)) return;
    savePresets(presets.filter((x) => x.id !== p.id));
    toast('Preset dihapus');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Presets</h1>
          <p className="page-sub">
            Simpan posisi pan/tilt favorit. {settings.demoMode ? 'Mode demo: tersimpan di browser.' : 'Disinkronkan lewat broker (retained) ke semua dashboard.'}
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusPill />
          <button className="btn" onClick={() => setModal({})}>
            <Plus /> Preset baru
          </button>
        </div>
      </div>

      <div className="card">
        {presets.length === 0 ? (
          <div className="empty">
            <BookMarked />
            <div>Belum ada preset.</div>
            <button className="btn sm" style={{ marginTop: 12 }} onClick={() => setModal({})}>
              Simpan posisi sekarang ({telemetry?.pan ?? 90}°, {telemetry?.tilt ?? 75}°)
            </button>
          </div>
        ) : (
          <table className="table">
            <thead>
              <tr>
                <th style={{ width: 60 }} />
                <th>Nama</th>
                <th>Pan</th>
                <th>Tilt</th>
                <th style={{ textAlign: 'right' }}>Aksi</th>
              </tr>
            </thead>
            <tbody>
              {presets.map((p) => (
                <tr key={p.id}>
                  <td>
                    <div style={{ width: 40, height: 40, borderRadius: 8, overflow: 'hidden' }}>
                      <PresetThumb pan={p.pan} tilt={p.tilt} color={p.color} id={`t${p.id}`} />
                    </div>
                  </td>
                  <td style={{ fontWeight: 600 }}>{p.name}</td>
                  <td>{p.pan}°</td>
                  <td>{p.tilt}°</td>
                  <td>
                    <div style={{ display: 'flex', gap: 6, justifyContent: 'flex-end' }}>
                      <button className="btn sm" onClick={() => apply(p)}>
                        <Play /> Terapkan
                      </button>
                      <button className="btn sm light" onClick={() => setModal(p)} aria-label="Edit">
                        <Pencil />
                      </button>
                      <button className="btn sm light" onClick={() => remove(p)} aria-label="Hapus">
                        <Trash2 />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>

      {modal && (
        <PresetModal
          initial={modal.id ? modal : null}
          onClose={() => setModal(null)}
          onSave={(p) => {
            const exists = presets.some((x) => x.id === p.id);
            savePresets(exists ? presets.map((x) => (x.id === p.id ? p : x)) : [...presets, p]);
            setModal(null);
            toast(`Preset “${p.name}” disimpan`, 'success');
          }}
        />
      )}
    </>
  );
}
