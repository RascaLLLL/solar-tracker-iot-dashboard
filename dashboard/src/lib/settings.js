// Pengaturan dashboard yang disimpan di localStorage browser.
// Default diambil dari environment variable Vite (lihat .env.example).

const env = import.meta.env;
const KEY = 'st_settings_v1';

export const DEFAULT_SETTINGS = {
  brokerUrl: env.VITE_MQTT_URL || 'wss://broker.emqx.io:8084/mqtt',
  username: env.VITE_MQTT_USERNAME || '',
  password: env.VITE_MQTT_PASSWORD || '',
  topicBase: env.VITE_TOPIC_BASE || 'solartracker',
  deviceId: env.VITE_DEVICE_ID || 'zhr-solar-01',
  userName: env.VITE_USER_NAME || 'Solar Panel Tracking',
  demoMode: false,
  // Modul LDR umumnya: makin terang -> nilai AO makin KECIL (sesuai logika sketch asli).
  ldrInverted: true,
  tempAlert: 40, // °C, notifikasi jika suhu melewati nilai ini
  humAlert: 'auto', // 'auto' (80%) | 70 | 85
};

export function loadSettings() {
  try {
    const raw = localStorage.getItem(KEY);
    if (!raw) return { ...DEFAULT_SETTINGS };
    return { ...DEFAULT_SETTINGS, ...JSON.parse(raw) };
  } catch {
    return { ...DEFAULT_SETTINGS };
  }
}

export function saveSettings(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    /* storage penuh / diblokir: abaikan */
  }
}

export function topicsFor(s) {
  const base = `${s.topicBase.replace(/\/+$/, '')}/${s.deviceId}`;
  return {
    base,
    status: `${base}/status`,
    telemetry: `${base}/telemetry`,
    state: `${base}/state`,
    info: `${base}/info`,
    history: `${base}/history`,
    ota: `${base}/ota`,
    log: `${base}/log`,
    cmd: `${base}/cmd`,
    presets: `${base}/presets`,
  };
}

export function humAlertValue(v) {
  return v === 'auto' ? 80 : Number(v);
}
