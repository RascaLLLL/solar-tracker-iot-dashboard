import { Link } from 'react-router-dom';
import { AlertTriangle, PlugZap, FlaskConical, WifiOff } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';

export default function ConnectionBanner() {
  const { conn, online, deviceStatus, settings, updateSettings, reconnect, lastSeen } = useDevice();

  if (conn.status === 'demo') {
    return (
      <div className="banner demo">
        <FlaskConical />
        <div className="grow">
          <b>Demo mode aktif.</b> Data berasal dari simulator di browser, bukan dari ESP32.
        </div>
        <div className="actions">
          <button className="btn sm" onClick={() => updateSettings({ demoMode: false })}>
            Sambungkan ke perangkat
          </button>
        </div>
      </div>
    );
  }

  if (conn.status === 'error') {
    return (
      <div className="banner error">
        <AlertTriangle />
        <div className="grow">
          <b>Gagal terhubung ke broker MQTT.</b> {conn.error}
        </div>
        <div className="actions">
          <button className="btn sm light" onClick={reconnect}>
            Coba lagi
          </button>
          <Link className="btn sm" to="/settings">
            Setting
          </Link>
        </div>
      </div>
    );
  }

  if (conn.status === 'offline') {
    return (
      <div className="banner error">
        <WifiOff />
        <div className="grow">
          <b>Browser offline.</b> Periksa koneksi internet kamu, dashboard akan menyambung ulang otomatis.
        </div>
      </div>
    );
  }

  if (conn.status === 'connected' && !online) {
    const pernah = lastSeen > 0 || deviceStatus === 'offline';
    return (
      <div className="banner">
        <PlugZap />
        <div className="grow">
          {pernah ? (
            <>
              <b>Perangkat “{settings.deviceId}” offline.</b> Pastikan ESP32 menyala & tersambung WiFi.
            </>
          ) : (
            <>
              <b>Menunggu data dari “{settings.deviceId}”...</b> Broker sudah tersambung. Pastikan firmware sudah di-upload dan
              DEVICE_ID / TOPIC_BASE sama dengan Setting.
            </>
          )}
        </div>
        <div className="actions">
          <button className="btn sm light" onClick={() => updateSettings({ demoMode: true })}>
            Coba Demo
          </button>
          <Link className="btn sm" to="/support">
            Panduan
          </Link>
        </div>
      </div>
    );
  }
  return null;
}
