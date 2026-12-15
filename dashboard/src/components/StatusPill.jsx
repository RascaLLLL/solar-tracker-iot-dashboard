import { useDevice } from '../context/DeviceContext';

function brokerHost(url) {
  try {
    return new URL(url).hostname;
  } catch {
    return url;
  }
}

/** Ringkasan status koneksi broker + perangkat untuk ditampilkan di UI. */
export function connectionLabel({ conn, online, waiting, settings, deviceStatus }) {
  if (conn.status === 'demo') {
    return { tone: 'ok', pulse: false, device: 'Demo mode', broker: 'Simulasi perangkat' };
  }
  const host = brokerHost(settings.brokerUrl);
  if (conn.status === 'error') return { tone: 'bad', pulse: false, device: 'Broker error', broker: host };
  if (conn.status === 'connecting' || conn.status === 'reconnecting' || conn.status === 'idle')
    return { tone: 'warn', pulse: true, device: 'Menghubungkan...', broker: host };
  if (conn.status === 'offline') return { tone: 'bad', pulse: true, device: 'Internet terputus', broker: host };
  if (online) return { tone: 'ok', pulse: false, device: 'Device online', broker: host };
  if (waiting && deviceStatus === 'unknown') return { tone: 'warn', pulse: true, device: 'Menunggu device...', broker: host };
  return { tone: 'bad', pulse: false, device: 'Device offline', broker: host };
}

export function StatusDot() {
  const dev = useDevice();
  const c = connectionLabel(dev);
  return (
    <span className="status-pill" style={{ boxShadow: 'none', padding: 0, background: 'transparent' }}>
      <span className={`dot ${c.tone} ${c.pulse ? 'pulse' : ''}`} />
      {c.device}
    </span>
  );
}

export default function StatusPill() {
  const dev = useDevice();
  const c = connectionLabel(dev);
  return (
    <span className="status-pill">
      <span className={`dot ${c.tone} ${c.pulse ? 'pulse' : ''}`} />
      <b style={{ fontWeight: 600 }}>{c.device}</b>
      <span className="sep">•</span>
      <span className="muted">{dev.settings.deviceId}</span>
    </span>
  );
}
