// Kontrak data antara firmware ESP32 dan dashboard.
// Harus konsisten dengan firmware/SolarTracker/SolarTracker.ino

export const DEFAULT_STATE = {
  auto: true, // mode auto tracking (ikuti cahaya)
  panEn: true, // servo pan attach / detach
  tiltEn: true, // servo tilt attach / detach
  dhtEn: true, // baca DHT11
  ldrEn: true, // baca 4 LDR
  otaEn: true, // izinkan OTA (ArduinoOTA, Web OTA, Cloud OTA)
  invPan: false, // balik arah pan
  invTilt: false, // balik arah tilt
  tol: 50, // toleransi selisih cahaya
  loopMs: 50, // jeda loop tracking (ms)
  dhtMs: 2000, // interval baca DHT (ms)
  panMin: 10,
  panMax: 170,
  tiltMin: 45,
  tiltMax: 90,
  on: {}, // { pan: detikUptimeSaatDinyalakan, ... }
};

/** Batas nilai tiap key yang boleh diubah lewat perintah {"set":{...}} */
export const LIMITS = {
  tol: [0, 400],
  loopMs: [10, 500],
  dhtMs: [1000, 10000],
  panMin: [0, 180],
  panMax: [0, 180],
  tiltMin: [0, 180],
  tiltMax: [0, 180],
};

export const BOOL_KEYS = ['auto', 'panEn', 'tiltEn', 'dhtEn', 'ldrEn', 'otaEn', 'invPan', 'invTilt'];

export const HOME = { pan: 90, tilt: 75 };

export const LDR_META = [
  { key: 'tl', name: 'Top Left', label: 'Atas Kiri', pin: 32 },
  { key: 'tr', name: 'Top Right', label: 'Atas Kanan', pin: 33 },
  { key: 'bl', name: 'Bottom Left', label: 'Bawah Kiri', pin: 34 },
  { key: 'br', name: 'Bottom Right', label: 'Bawah Kanan', pin: 35 },
];

/** Hitung selisih rata-rata sisi persis seperti logika sketch. */
export function ldrDeltas(ldr) {
  if (!ldr || ldr.length < 4) return null;
  const [tl, tr, bl, br] = ldr;
  const atas = Math.trunc((tl + tr) / 2);
  const bawah = Math.trunc((bl + br) / 2);
  const kiri = Math.trunc((tl + bl) / 2);
  const kanan = Math.trunc((tr + br) / 2);
  return { atas, bawah, kiri, kanan, dTilt: atas - bawah, dPan: kiri - kanan };
}

// Preset bawaan (dipakai sampai ada preset tersimpan di broker / browser)
export const DEFAULT_PRESETS = [
  { id: 'pagi', name: 'Pagi', pan: 40, tilt: 65, color: '#f6c56b' },
  { id: 'siang', name: 'Siang', pan: 90, tilt: 45, color: '#8fb8e8' },
  { id: 'sore', name: 'Sore', pan: 140, tilt: 65, color: '#f2a7a0' },
  { id: 'home', name: 'Home', pan: 90, tilt: 75, color: '#a7d7b8' },
  { id: 'parkir', name: 'Parkir', pan: 90, tilt: 90, color: '#cfcfcf' },
];
