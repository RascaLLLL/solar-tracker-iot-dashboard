export const ADC_MAX = 4095;

/** Ubah nilai mentah LDR (0-4095) menjadi persen cahaya (0-100). */
export function lightPct(raw, inverted = true) {
  if (raw == null || Number.isNaN(raw)) return null;
  const p = (raw / ADC_MAX) * 100;
  return Math.max(0, Math.min(100, inverted ? 100 - p : p));
}

export function avg(arr) {
  const v = arr.filter((x) => x != null && !Number.isNaN(x));
  if (!v.length) return null;
  return v.reduce((a, b) => a + b, 0) / v.length;
}

export function fmtNum(v, digits = 0, fallback = '--') {
  if (v == null || Number.isNaN(v)) return fallback;
  return Number(v).toFixed(digits);
}

/** Durasi dalam detik -> "2h 13m" / "5m 3s" / "40s" */
export function fmtDuration(sec) {
  if (sec == null || sec < 0 || Number.isNaN(sec)) return '--';
  sec = Math.floor(sec);
  const d = Math.floor(sec / 86400);
  const h = Math.floor((sec % 86400) / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = sec % 60;
  if (d > 0) return `${d}d ${h}h`;
  if (h > 0) return `${h}h ${m}m`;
  if (m > 0) return `${m}m ${s}s`;
  return `${s}s`;
}

export function fmtTime(ts) {
  const d = new Date(ts);
  return d.toLocaleTimeString('id-ID', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
}

export function fmtDateTime(ts) {
  const d = new Date(ts);
  return d.toLocaleString('id-ID', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  });
}

export function timeAgo(ts) {
  const s = Math.round((Date.now() - ts) / 1000);
  if (s < 5) return 'baru saja';
  if (s < 60) return `${s} dtk lalu`;
  if (s < 3600) return `${Math.floor(s / 60)} mnt lalu`;
  if (s < 86400) return `${Math.floor(s / 3600)} jam lalu`;
  return `${Math.floor(s / 86400)} hari lalu`;
}

/** Heat index (°C) – rumus Rothfusz NOAA. */
export function heatIndex(t, h) {
  if (t == null || h == null) return null;
  const f = (t * 9) / 5 + 32;
  let hi = 0.5 * (f + 61 + (f - 68) * 1.2 + h * 0.094);
  if (hi >= 80) {
    hi =
      -42.379 +
      2.04901523 * f +
      10.14333127 * h -
      0.22475541 * f * h -
      0.00683783 * f * f -
      0.05481717 * h * h +
      0.00122874 * f * f * h +
      0.00085282 * f * h * h -
      0.00000199 * f * f * h * h;
  }
  return ((hi - 32) * 5) / 9;
}

/** Titik embun (°C) – rumus Magnus. */
export function dewPoint(t, h) {
  if (t == null || h == null || h <= 0) return null;
  const a = 17.27;
  const b = 237.7;
  const g = (a * t) / (b + t) + Math.log(h / 100);
  return (b * g) / (a - g);
}

/** Bandingkan versi semver sederhana "1.2.3". Return 1 jika a>b, -1 jika a<b, 0 sama. */
export function cmpVersion(a = '0', b = '0') {
  const pa = String(a).replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  const pb = String(b).replace(/^v/, '').split('.').map((x) => parseInt(x, 10) || 0);
  for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
    const d = (pa[i] || 0) - (pb[i] || 0);
    if (d !== 0) return d > 0 ? 1 : -1;
  }
  return 0;
}

export function fmtBytes(b) {
  if (b == null) return '--';
  if (b < 1024) return `${b} B`;
  if (b < 1024 * 1024) return `${(b / 1024).toFixed(1)} KB`;
  return `${(b / 1024 / 1024).toFixed(2)} MB`;
}
