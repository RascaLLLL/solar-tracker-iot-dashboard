import { useEffect, useState } from 'react';
import { Eye, EyeOff, RotateCcw, Save } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { DEFAULT_SETTINGS } from '../lib/settings';
import Toggle from '../components/Toggle';
import StatusPill from '../components/StatusPill';

export default function Settings() {
  const { settings, updateSettings, topics, toast, conn } = useDevice();
  const [form, setForm] = useState(settings);
  const [showPw, setShowPw] = useState(false);

  useEffect(() => setForm(settings), [settings]);

  const set = (k) => (e) => setForm((f) => ({ ...f, [k]: e.target.value }));
  const dirty = JSON.stringify(form) !== JSON.stringify(settings);

  const save = (e) => {
    e.preventDefault();
    const deviceId = form.deviceId.trim();
    const topicBase = form.topicBase.trim().replace(/\/+$/, '');
    if (!/^wss?:\/\/.+/i.test(form.brokerUrl.trim())) return toast('URL broker harus diawali ws:// atau wss://', 'error');
    if (!deviceId || /[#+/\s]/.test(deviceId)) return toast('Device ID tidak boleh kosong / mengandung spasi, /, #, +', 'error');
    if (!topicBase || /[#+\s]/.test(topicBase)) return toast('Topic base tidak valid', 'error');
    updateSettings({
      ...form,
      brokerUrl: form.brokerUrl.trim(),
      deviceId,
      topicBase,
      userName: form.userName.trim() || DEFAULT_SETTINGS.userName,
      tempAlert: Math.max(0, Math.min(80, Number(form.tempAlert) || DEFAULT_SETTINGS.tempAlert)),
    });
    toast('Setting disimpan', 'success');
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Setting</h1>
          <p className="page-sub">Disimpan di browser ini. Setiap perangkat/browser bisa punya setting sendiri.</p>
        </div>
        <StatusPill />
      </div>

      <form className="grid-2" onSubmit={save}>
        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Koneksi MQTT</h3>
            <span className={`tag ${conn.status === 'connected' || conn.status === 'demo' ? 'ok' : conn.status === 'error' ? 'bad' : 'warn'}`}>{conn.status}</span>
          </div>
          <div className="field">
            <label htmlFor="broker">Broker URL (WebSocket)</label>
            <input id="broker" className="input mono" value={form.brokerUrl} onChange={set('brokerUrl')} placeholder="wss://broker.emqx.io:8084/mqtt" />
            <span className="hint">Wajib wss:// jika dashboard dibuka lewat HTTPS (Vercel).</span>
          </div>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="user">Username (opsional)</label>
              <input id="user" className="input" value={form.username} onChange={set('username')} autoComplete="off" />
            </div>
            <div className="field">
              <label htmlFor="pass">Password (opsional)</label>
              <div style={{ position: 'relative' }}>
                <input
                  id="pass"
                  className="input"
                  type={showPw ? 'text' : 'password'}
                  value={form.password}
                  onChange={set('password')}
                  autoComplete="new-password"
                  style={{ paddingRight: 36 }}
                />
                <button
                  type="button"
                  className="icon-btn"
                  style={{ position: 'absolute', right: 6, top: 8 }}
                  aria-label={showPw ? 'Sembunyikan password' : 'Tampilkan password'}
                  onClick={() => setShowPw((v) => !v)}
                >
                  {showPw ? <EyeOff /> : <Eye />}
                </button>
              </div>
            </div>
          </div>
          <div className="grid-2" style={{ gap: 12 }}>
            <div className="field">
              <label htmlFor="tbase">Topic base</label>
              <input id="tbase" className="input mono" value={form.topicBase} onChange={set('topicBase')} />
            </div>
            <div className="field">
              <label htmlFor="devid">Device ID</label>
              <input id="devid" className="input mono" value={form.deviceId} onChange={set('deviceId')} />
            </div>
          </div>
          <p className="muted" style={{ fontSize: 11.5, margin: '0 0 4px' }}>
            Topik aktif: <span className="code">{topics.base}/#</span> — harus sama dengan <span className="code">TOPIC_BASE</span> dan{' '}
            <span className="code">DEVICE_ID</span> di <span className="code">secrets.h</span>.
          </p>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Tampilan & alert</h3>
          </div>
          <div className="field">
            <label htmlFor="uname">Nama pengguna (sidebar)</label>
            <input id="uname" className="input" value={form.userName} onChange={set('userName')} maxLength={32} />
          </div>
          <div className="field">
            <label htmlFor="talert">Batas alert suhu (°C)</label>
            <input id="talert" className="input" type="number" min={0} max={80} value={form.tempAlert} onChange={set('tempAlert')} />
          </div>
          <div className="field">
            <label htmlFor="halert">Batas alert kelembapan</label>
            <select
              id="halert"
              className="input"
              value={String(form.humAlert)}
              onChange={(e) => setForm((f) => ({ ...f, humAlert: e.target.value === 'auto' ? 'auto' : Number(e.target.value) }))}
            >
              <option value="auto">Auto (80%)</option>
              <option value="70">70%</option>
              <option value="85">85%</option>
            </select>
          </div>
          <div className="ctl-row" style={{ fontSize: 12.5, color: '#333', minHeight: 40 }}>
            <span>
              LDR: nilai kecil = terang
              <br />
              <small className="muted">Sesuai modul LDR & logika sketch (default ON)</small>
            </span>
            <Toggle on={form.ldrInverted} label="LDR inverted" onChange={(v) => setForm((f) => ({ ...f, ldrInverted: v }))} />
          </div>
          <div className="ctl-row" style={{ fontSize: 12.5, color: '#333', minHeight: 40 }}>
            <span>
              Demo mode
              <br />
              <small className="muted">Simulasi perangkat tanpa ESP32</small>
            </span>
            <Toggle on={form.demoMode} label="Demo mode" onChange={(v) => setForm((f) => ({ ...f, demoMode: v }))} />
          </div>
        </div>

        <div className="span-2" style={{ display: 'flex', gap: 10, justifyContent: 'flex-end', flexWrap: 'wrap' }}>
          <button
            type="button"
            className="btn light"
            onClick={() => {
              if (window.confirm('Kembalikan semua setting dashboard ke default?')) {
                updateSettings({ ...DEFAULT_SETTINGS });
                toast('Setting dikembalikan ke default', 'success');
              }
            }}
          >
            <RotateCcw /> Default
          </button>
          <button type="button" className="btn light" disabled={!dirty} onClick={() => setForm(settings)}>
            Batal
          </button>
          <button className="btn" disabled={!dirty}>
            <Save /> Simpan
          </button>
        </div>
      </form>
    </>
  );
}
