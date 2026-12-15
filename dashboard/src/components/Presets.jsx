import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowRight, Plus } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';

export const PALETTE = ['#f6c56b', '#8fb8e8', '#a7d7b8', '#f2a7a0', '#c7b3e8', '#f0d5a8', '#9fd3d8', '#cfcfcf'];

/** Thumbnail mini: posisi "matahari" sesuai sudut pan/tilt preset. */
export function PresetThumb({ pan, tilt, color = PALETTE[0], id = 'x' }) {
  const x = 8 + (Math.max(0, Math.min(180, pan)) / 180) * 44;
  const y = 8 + (Math.max(0, Math.min(180, tilt)) / 180) * 40;
  const gid = `pg-${id}`;
  return (
    <svg viewBox="0 0 60 60" aria-hidden="true">
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={color} />
          <stop offset="1" stopColor="#ffffff" />
        </linearGradient>
      </defs>
      <rect width="60" height="60" fill={`url(#${gid})`} />
      <line x1="30" y1="56" x2={x} y2={y} stroke="#111" strokeOpacity="0.35" strokeWidth="1" strokeDasharray="2 2" />
      <circle cx={x} cy={y} r="6" fill="#fff" stroke="#111" strokeWidth="1.5" />
      <circle cx={x} cy={y} r="2.2" fill="#111" />
      <rect x="20" y="52" width="20" height="4" rx="1.5" fill="#111" />
    </svg>
  );
}

export function PresetModal({ initial, onClose, onSave }) {
  const { telemetry } = useDevice();
  const [name, setName] = useState(initial?.name || '');
  const [pan, setPan] = useState(initial?.pan ?? telemetry?.pan ?? 90);
  const [tilt, setTilt] = useState(initial?.tilt ?? telemetry?.tilt ?? 75);
  const [color, setColor] = useState(initial?.color || PALETTE[Math.floor(Math.random() * PALETTE.length)]);

  useEffect(() => {
    const onKey = (e) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const submit = (e) => {
    e.preventDefault();
    if (!name.trim()) return;
    onSave({
      id: initial?.id || Math.random().toString(36).slice(2, 9),
      name: name.trim().slice(0, 24),
      pan: Math.round(Math.max(0, Math.min(180, Number(pan)))),
      tilt: Math.round(Math.max(0, Math.min(180, Number(tilt)))),
      color,
    });
  };

  return (
    <div className="modal-back" onMouseDown={(e) => e.target === e.currentTarget && onClose()}>
      <form className="modal" onSubmit={submit}>
        <h3>{initial ? 'Edit preset' : 'Simpan posisi sebagai preset'}</h3>
        <div className="field">
          <label htmlFor="pname">Nama</label>
          <input id="pname" className="input" autoFocus value={name} maxLength={24} placeholder="mis. Pagi, Siang, Parkir" onChange={(e) => setName(e.target.value)} />
        </div>
        <div className="grid-2" style={{ gap: 12 }}>
          <div className="field">
            <label htmlFor="ppan">Pan (°)</label>
            <input id="ppan" className="input" type="number" min={0} max={180} value={pan} onChange={(e) => setPan(e.target.value)} />
          </div>
          <div className="field">
            <label htmlFor="ptilt">Tilt (°)</label>
            <input id="ptilt" className="input" type="number" min={0} max={180} value={tilt} onChange={(e) => setTilt(e.target.value)} />
          </div>
        </div>
        <div className="field">
          <label>Warna</label>
          <div className="swatches">
            {PALETTE.map((c) => (
              <button type="button" key={c} className={c === color ? 'on' : ''} style={{ background: c }} aria-label={`Warna ${c}`} onClick={() => setColor(c)} />
            ))}
          </div>
        </div>
        <div className="actions">
          <button type="button" className="btn light" onClick={onClose}>
            Batal
          </button>
          <button className="btn" disabled={!name.trim()}>
            Simpan
          </button>
        </div>
      </form>
    </div>
  );
}

/** Panel di dashboard (pengganti "Occupant" pada referensi). */
export default function PresetTiles() {
  const { presets, savePresets, send, telemetry, toast } = useDevice();
  const [modal, setModal] = useState(false);
  const shown = presets.slice(0, 11);

  const apply = (p) => {
    if (send({ move: { pan: p.pan, tilt: p.tilt } })) toast(`Bergerak ke preset “${p.name}”`, 'success');
  };

  return (
    <div className="card">
      <div className="card-head">
        <h3 className="card-title">Saved Positions</h3>
        <Link className="link-btn" to="/presets">
          See All <ArrowRight size={11} />
        </Link>
      </div>
      <div className="tiles">
        {shown.map((p) => {
          const active = telemetry && telemetry.pan === p.pan && telemetry.tilt === p.tilt;
          return (
            <button key={p.id} className={`tile ${active ? 'active' : ''}`} onClick={() => apply(p)} title={`${p.name} — pan ${p.pan}°, tilt ${p.tilt}°`}>
              <div className="thumb">
                <PresetThumb pan={p.pan} tilt={p.tilt} color={p.color} id={p.id} />
              </div>
              <span>{p.name}</span>
            </button>
          );
        })}
        <button className="tile add" onClick={() => setModal(true)} title="Simpan posisi sekarang">
          <div className="thumb">
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5">
              <circle cx="12" cy="12" r="10" />
              <path d="M12 8v8M8 12h8" />
            </svg>
          </div>
          <span>Add</span>
        </button>
      </div>
      {presets.length === 0 && (
        <p className="muted" style={{ fontSize: 10.5, margin: '12px 0 0' }}>
          Belum ada preset. Klik <b>Add</b> untuk menyimpan posisi panel saat ini.
        </p>
      )}
      {modal && (
        <PresetModal
          onClose={() => setModal(false)}
          onSave={(p) => {
            savePresets([...presets, p]);
            setModal(false);
            toast(`Preset “${p.name}” disimpan`, 'success');
          }}
        />
      )}
    </div>
  );
}
