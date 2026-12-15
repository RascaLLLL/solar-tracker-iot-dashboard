import { useCallback, useEffect, useState } from 'react';
import { CloudDownload, ExternalLink, RefreshCw, RotateCcw, Power, Cpu, ShieldAlert } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import StatusPill from '../components/StatusPill';
import Toggle from '../components/Toggle';
import { cmpVersion, fmtBytes, fmtDuration } from '../lib/format';

const OTA_LABEL = {
  idle: 'Siap',
  downloading: 'Mengunduh & menulis flash',
  success: 'Berhasil — perangkat restart',
  error: 'Gagal',
  nochange: 'Tidak ada perubahan',
};

export default function Firmware() {
  const { info, ota, online, conn, send, devState, setConfig, telemetry, uptime, toast } = useDevice();
  const [manifest, setManifest] = useState(null); // {version,file,notes,date,url,exists}
  const [checking, setChecking] = useState(false);
  const [mErr, setMErr] = useState('');
  const [customUrl, setCustomUrl] = useState('');
  const can = online || conn.status === 'demo';
  const busy = ota.state === 'downloading';

  const check = useCallback(async () => {
    setChecking(true);
    setMErr('');
    try {
      const r = await fetch(`/firmware/manifest.json?t=${Date.now()}`, { cache: 'no-store' });
      if (!r.ok) throw new Error(`manifest.json tidak ditemukan (HTTP ${r.status})`);
      const m = await r.json();
      const url = m.url || new URL(`/firmware/${m.file || 'firmware.bin'}`, window.location.origin).href;
      let exists = true;
      let size = null;
      if (!m.url) {
        try {
          const h = await fetch(url, { method: 'HEAD', cache: 'no-store' });
          const type = h.headers.get('content-type') || '';
          exists = h.ok && !type.includes('text/html');
          size = Number(h.headers.get('content-length')) || null;
        } catch {
          exists = false;
        }
      }
      setManifest({ ...m, url, exists, size });
    } catch (e) {
      setMErr(e.message);
      setManifest(null);
    } finally {
      setChecking(false);
    }
  }, []);

  useEffect(() => {
    check();
  }, [check]);

  const current = info?.fw;
  const newer = manifest && current ? cmpVersion(manifest.version, current) > 0 : false;

  const startOta = (url, version) => {
    if (!devState.otaEn) {
      toast('Aktifkan dulu “OTA update” di perangkat', 'error');
      return;
    }
    if (!/^https?:\/\/.+/i.test(url)) {
      toast('URL firmware harus diawali http:// atau https://', 'error');
      return;
    }
    if (/localhost|127\.0\.0\.1/.test(url)) {
      toast('ESP32 tidak bisa mengunduh dari localhost. Pakai URL Vercel/GitHub.', 'error');
      return;
    }
    if (!window.confirm(`Flash firmware ke perangkat?\n\n${url}\n\nPerangkat akan restart setelah selesai.`)) return;
    if (send({ ota: { url, version } })) toast('Perintah OTA dikirim', 'success');
  };

  const webOtaUrl = info?.ip ? `http://${info.ip}/` : null;

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Firmware & OTA</h1>
          <p className="page-sub">Update firmware ESP32 tanpa kabel (Over-the-Air).</p>
        </div>
        <StatusPill />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Firmware perangkat</h3>
            {current ? (
              <span className={`tag ${newer ? 'warn' : 'ok'}`}>{newer ? 'Update tersedia' : 'Terbaru'}</span>
            ) : (
              <span className="tag">Tidak diketahui</span>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 18 }}>
            <span className="icon-box" style={{ width: 46, height: 46, borderRadius: 12 }}>
              <Cpu style={{ width: 22, height: 22 }} />
            </span>
            <div className="stat">
              <small>Versi terpasang</small>
              <b>{current ? `v${current}` : '--'}</b>
            </div>
          </div>
          <dl className="kv">
            <dt>Build</dt>
            <dd>{info?.build || '--'}</dd>
            <dt>Hostname / IP</dt>
            <dd>
              {info?.host || '--'} / {info?.ip || '--'}
            </dd>
            <dt>WiFi</dt>
            <dd>
              {info?.ssid || '--'} ({telemetry?.rssi ?? '--'} dBm)
            </dd>
            <dt>MAC</dt>
            <dd>{info?.mac || '--'}</dd>
            <dt>Chip</dt>
            <dd>
              {info?.chip || '--'} {info?.cpu ? `@ ${info.cpu} MHz` : ''}
            </dd>
            <dt>Flash / Sketch</dt>
            <dd>
              {fmtBytes(info?.flash)} / {fmtBytes(info?.sketch)}
            </dd>
            <dt>Ruang OTA kosong</dt>
            <dd>{fmtBytes(info?.freeSketch)}</dd>
            <dt>Free heap</dt>
            <dd>{fmtBytes(telemetry?.heap)}</dd>
            <dt>Uptime</dt>
            <dd>{fmtDuration(uptime)}</dd>
            <dt>Reset terakhir</dt>
            <dd>{info?.reset || '--'}</dd>
            <dt>SDK</dt>
            <dd>{info?.sdk || '--'}</dd>
          </dl>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Cloud OTA (lewat dashboard)</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              OTA aktif
              <Toggle on={devState.otaEn} label="Izinkan OTA" onChange={(v) => setConfig({ otaEn: v })} />
            </div>
          </div>

          <div style={{ background: '#f7f7f7', borderRadius: 12, padding: 14, marginBottom: 16 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <div className="stat">
                <small>Firmware di server (public/firmware)</small>
                <b style={{ fontSize: 18 }}>{manifest ? `v${manifest.version}` : '--'}</b>
              </div>
              <button className="btn sm light" onClick={check} disabled={checking}>
                <RefreshCw className={checking ? 'spin' : ''} /> Cek
              </button>
            </div>
            {mErr && <p style={{ color: 'var(--red)', fontSize: 12, margin: '8px 0 0' }}>{mErr}</p>}
            {manifest && (
              <>
                {manifest.notes && <p style={{ fontSize: 12, color: '#555', margin: '8px 0 0' }}>{manifest.notes}</p>}
                <p className="muted" style={{ fontSize: 11, margin: '6px 0 0', wordBreak: 'break-all' }}>
                  {manifest.url} {manifest.size ? `· ${fmtBytes(manifest.size)}` : ''} {manifest.date ? `· ${manifest.date}` : ''}
                </p>
                {!manifest.exists && (
                  <p style={{ fontSize: 12, color: 'var(--amber)', margin: '8px 0 0' }}>
                    File .bin belum ada di server. Export binary dari Arduino IDE lalu taruh di <span className="code">dashboard/public/firmware/</span> dan
                    deploy ulang (lihat README).
                  </p>
                )}
              </>
            )}
            <button
              className="btn"
              style={{ width: '100%', marginTop: 12 }}
              disabled={!can || busy || !manifest || !manifest.exists}
              onClick={() => startOta(manifest.url, manifest.version)}
            >
              <CloudDownload />
              {newer ? `Install v${manifest.version}` : manifest && current && cmpVersion(manifest.version, current) === 0 ? `Install ulang v${manifest.version}` : 'Install firmware server'}
            </button>
          </div>

          <div className="field">
            <label htmlFor="otaurl">Atau flash dari URL .bin lain</label>
            <div className="input-row">
              <input
                id="otaurl"
                className="input mono"
                placeholder="https://github.com/user/repo/releases/download/v1.1.0/firmware.bin"
                value={customUrl}
                onChange={(e) => setCustomUrl(e.target.value)}
              />
              <button className="btn" disabled={!can || busy || !customUrl.trim()} onClick={() => startOta(customUrl.trim())}>
                Flash
              </button>
            </div>
            <span className="hint">ESP32 mengunduh langsung dari URL ini (HTTPS didukung, redirect GitHub didukung).</span>
          </div>

          <div>
            <div className="range-head">
              <span>
                Status: <b>{OTA_LABEL[ota.state] || ota.state}</b>
              </span>
              <b>{ota.state === 'downloading' || ota.state === 'success' ? `${ota.progress}%` : ''}</b>
            </div>
            <div className={`progress ${busy && !ota.progress ? 'indet' : ''}`}>
              <i
                style={{
                  width: `${ota.state === 'success' ? 100 : ota.progress || 0}%`,
                  background: ota.state === 'error' ? 'var(--red)' : ota.state === 'success' ? 'var(--green)' : '#111',
                }}
              />
            </div>
            {ota.msg && (
              <p className="muted" style={{ fontSize: 11.5, margin: '6px 0 0' }}>
                {ota.msg}
              </p>
            )}
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">OTA lokal (satu jaringan WiFi)</h3>
          </div>
          <ol className="steps">
            <li>
              <b>Web OTA:</b> buka{' '}
              {webOtaUrl ? (
                <a href={webOtaUrl} target="_blank" rel="noreferrer">
                  {webOtaUrl} <ExternalLink size={11} />
                </a>
              ) : (
                <span className="code">http://IP-ESP32/</span>
              )}{' '}
              atau <span className="code">http://{info?.host || 'solar-tracker'}.local/</span> dari laptop/HP yang satu WiFi, login (user <span className="code">admin</span>,
              password = <span className="code">OTA_PASSWORD</span>), pilih file <span className="code">.bin</span>, klik Upload.
            </li>
            <li>
              <b>Arduino IDE (ArduinoOTA):</b> menu <span className="code">Tools → Port</span> → pilih port jaringan{' '}
              <span className="code">{info?.host || 'solar-tracker'} at {info?.ip || 'IP'}</span>, lalu Upload seperti biasa (masukkan OTA_PASSWORD).
            </li>
            <li>
              <b>Membuat file .bin:</b> Arduino IDE → <span className="code">Sketch → Export Compiled Binary</span>. File ada di folder{' '}
              <span className="code">build/esp32.esp32.esp32/SolarTracker.ino.bin</span>.
            </li>
          </ol>
          <p className="muted" style={{ fontSize: 11.5, margin: '10px 0 0' }}>
            Catatan: halaman ini (HTTPS) tidak bisa mengirim file langsung ke IP lokal ESP32 karena aturan keamanan browser (mixed content), jadi Web OTA dibuka di tab
            baru.
          </p>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Aksi perangkat</h3>
          </div>
          <div className="stack" style={{ gap: 12 }}>
            <button
              className="btn light"
              disabled={!can || busy}
              onClick={() => window.confirm('Restart ESP32 sekarang?') && send({ restart: true }) && toast('Perintah restart dikirim')}
            >
              <Power /> Restart perangkat
            </button>
            <button
              className="btn light"
              disabled={!can || busy}
              onClick={() =>
                window.confirm('Kembalikan semua pengaturan (toleransi, batas sudut, toggle) ke default?') &&
                send({ reset: true }) &&
                toast('Config dikembalikan ke default', 'success')
              }
            >
              <RotateCcw /> Reset config ke default
            </button>
            <div style={{ display: 'flex', gap: 10, fontSize: 12, color: '#555', background: '#fbf6ec', borderRadius: 10, padding: 12 }}>
              <ShieldAlert style={{ width: 18, height: 18, flex: 'none', color: 'var(--amber)' }} />
              <span>
                Pastikan file .bin dikompilasi dari folder <span className="code">firmware/SolarTracker</span> dengan <span className="code">secrets.h</span> yang benar
                (WiFi & MQTT). Firmware dengan WiFi salah membuat perangkat tidak bisa online lagi sampai di-flash ulang lewat USB.
              </span>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
