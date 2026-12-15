import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import mqtt from 'mqtt';
import { loadSettings, saveSettings, topicsFor, humAlertValue } from '../lib/settings';
import { DEFAULT_STATE, DEFAULT_PRESETS } from '../lib/protocol';
import { DeviceSimulator } from '../lib/simulator';

const DeviceContext = createContext(null);

const LIVE_BUFFER = 300; // 5 menit data @1 Hz
const OFFLINE_AFTER_MS = 12000; // telemetry tidak datang > 12 dtk -> dianggap offline
const MAX_NOTIF = 200;
const MAX_LOGS = 150;

const CONNECTION_KEYS = ['brokerUrl', 'username', 'password', 'topicBase', 'deviceId', 'demoMode'];

const uid = () => Math.random().toString(36).slice(2, 10) + Date.now().toString(36);

function loadJson(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}
function saveJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* abaikan */
  }
}

export function DeviceProvider({ children }) {
  const [settings, setSettings] = useState(loadSettings);
  const [conn, setConn] = useState({ status: 'idle', error: null }); // idle|connecting|connected|reconnecting|offline|error|demo
  const [deviceStatus, setDeviceStatus] = useState('unknown'); // online|offline|unknown (dari topik status)
  const [telemetry, setTelemetry] = useState(null);
  const [lastSeen, setLastSeen] = useState(0);
  const [buffer, setBuffer] = useState([]);
  const [devState, setDevState] = useState(DEFAULT_STATE);
  const [hasState, setHasState] = useState(false);
  const [info, setInfo] = useState(null);
  const [history, setHistory] = useState(null);
  const [ota, setOta] = useState({ state: 'idle', progress: 0, msg: '' });
  const [logs, setLogs] = useState([]);
  const [now, setNow] = useState(Date.now());
  const [toasts, setToasts] = useState([]);

  const notifKey = `st_notif_${settings.deviceId}`;
  const presetKey = `st_presets_${settings.deviceId}`;
  const [notifications, setNotifications] = useState(() => loadJson(notifKey, []));
  const [presets, setPresets] = useState(() => loadJson(presetKey, DEFAULT_PRESETS));

  const topics = useMemo(() => topicsFor(settings), [settings]);

  const clientRef = useRef(null);
  const simRef = useRef(null);
  const settingsRef = useRef(settings);
  const alertRef = useRef({ temp: false, hum: false, dhtFail: false });
  const prevRef = useRef({ online: null, otaState: 'idle', fw: null });
  settingsRef.current = settings;

  // Ticker 1 detik: untuk status online & durasi "Active for ..."
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);

  // Muat ulang notifikasi & preset saat device ID berganti
  useEffect(() => {
    setNotifications(loadJson(notifKey, []));
    setPresets(loadJson(presetKey, DEFAULT_PRESETS));
  }, [notifKey, presetKey]);

  useEffect(() => saveJson(notifKey, notifications.slice(0, MAX_NOTIF)), [notifKey, notifications]);
  useEffect(() => saveJson(presetKey, presets), [presetKey, presets]);

  // ---------- Toast ----------
  const toast = useCallback((msg, type = 'info') => {
    const id = uid();
    setToasts((t) => [...t.slice(-3), { id, msg, type }]);
    setTimeout(() => setToasts((t) => t.filter((x) => x.id !== id)), 3200);
  }, []);

  // ---------- Notifikasi ----------
  const notify = useCallback((level, title, msg = '') => {
    setNotifications((n) => [{ id: uid(), ts: Date.now(), level, title, msg, read: false }, ...n].slice(0, MAX_NOTIF));
  }, []);
  const markAllRead = useCallback(() => setNotifications((n) => n.map((x) => ({ ...x, read: true }))), []);
  const markRead = useCallback((id) => setNotifications((n) => n.map((x) => (x.id === id ? { ...x, read: true } : x))), []);
  const removeNotification = useCallback((id) => setNotifications((n) => n.filter((x) => x.id !== id)), []);
  const clearNotifications = useCallback(() => setNotifications([]), []);

  // ---------- Pemrosesan pesan masuk ----------
  const handleIncoming = useCallback(
    (kind, data) => {
      const s = settingsRef.current;
      switch (kind) {
        case 'status': {
          const st = String(data).trim() === 'online' ? 'online' : 'offline';
          setDeviceStatus(st);
          if (st === 'online') setLastSeen(Date.now());
          break;
        }
        case 'telemetry': {
          if (!data || typeof data !== 'object') return;
          const ts = Date.now();
          setTelemetry({ ...data, ts });
          setLastSeen(ts);
          setDeviceStatus('online');
          setBuffer((b) => {
            const next = b.length >= LIVE_BUFFER ? b.slice(b.length - LIVE_BUFFER + 1) : b.slice();
            next.push({ ts, ldr: data.ldr, pan: data.pan, tilt: data.tilt, t: data.t, h: data.h });
            return next;
          });
          // Alert suhu & kelembapan (dengan histeresis supaya tidak spam)
          const a = alertRef.current;
          if (data.t != null) {
            if (!a.temp && data.t >= s.tempAlert) {
              a.temp = true;
              notify('warn', 'Suhu tinggi', `Suhu ${data.t.toFixed(1)}°C melewati batas ${s.tempAlert}°C`);
            } else if (a.temp && data.t < s.tempAlert - 1) a.temp = false;
          }
          if (data.h != null) {
            const lim = humAlertValue(s.humAlert);
            if (!a.hum && data.h >= lim) {
              a.hum = true;
              notify('warn', 'Kelembapan tinggi', `Kelembapan ${Math.round(data.h)}% melewati batas ${lim}%`);
            } else if (a.hum && data.h < lim - 3) a.hum = false;
          }
          // dhtOk: true = OK, false = gagal baca, null = DHT dimatikan
          if (data.dhtOk === false && !a.dhtFail) {
            a.dhtFail = true;
            notify('warn', 'DHT11 gagal dibaca', 'Cek kabel DATA (GPIO 4), VCC dan GND sensor DHT11');
          } else if (data.dhtOk === true && a.dhtFail) {
            a.dhtFail = false;
            notify('success', 'DHT11 normal kembali', 'Sensor suhu & kelembapan terbaca lagi');
          }
          break;
        }
        case 'state':
          if (data && typeof data === 'object') {
            setDevState({ ...DEFAULT_STATE, ...data, on: data.on || {} });
            setHasState(true);
          }
          break;
        case 'info':
          if (data && typeof data === 'object') {
            setInfo(data);
            const prevFw = prevRef.current.fw;
            if (prevFw && data.fw && prevFw !== data.fw) {
              notify('success', 'Firmware diperbarui', `Versi firmware sekarang v${data.fw} (sebelumnya v${prevFw})`);
            }
            if (data.fw) prevRef.current.fw = data.fw;
          }
          break;
        case 'history':
          if (data && typeof data === 'object') setHistory(data);
          break;
        case 'ota':
          if (data && typeof data === 'object') {
            setOta({ state: data.state || 'idle', progress: data.progress ?? 0, msg: data.msg || '', ts: Date.now() });
            const prev = prevRef.current.otaState;
            if (data.state !== prev) {
              if (data.state === 'downloading') notify('info', 'OTA dimulai', data.msg || 'Perangkat mulai mengunduh firmware');
              if (data.state === 'success') notify('success', 'OTA berhasil', data.msg || 'Perangkat akan restart');
              if (data.state === 'error') notify('error', 'OTA gagal', data.msg || 'Update firmware gagal');
              if (data.state === 'nochange') notify('info', 'OTA', data.msg || 'Tidak ada update');
            }
            prevRef.current.otaState = data.state;
          }
          break;
        case 'log':
          if (data && typeof data === 'object') {
            const entry = { id: uid(), ts: Date.now(), lvl: data.lvl || 'info', msg: String(data.msg || '') };
            setLogs((l) => [entry, ...l].slice(0, MAX_LOGS));
            if (entry.lvl === 'warn' || entry.lvl === 'error') {
              notify(entry.lvl, entry.lvl === 'error' ? 'Error perangkat' : 'Peringatan perangkat', entry.msg);
            }
          }
          break;
        case 'presets':
          if (Array.isArray(data)) setPresets(data);
          break;
        default:
          break;
      }
    },
    [notify],
  );

  // ---------- Koneksi MQTT / Demo ----------
  const connKey = CONNECTION_KEYS.map((k) => settings[k]).join('|');

  useEffect(() => {
    const s = settingsRef.current;
    // reset data perangkat
    setTelemetry(null);
    setBuffer([]);
    setDevState(DEFAULT_STATE);
    setHasState(false);
    setInfo(null);
    setHistory(null);
    setOta({ state: 'idle', progress: 0, msg: '' });
    setLogs([]);
    setDeviceStatus('unknown');
    setLastSeen(0);
    prevRef.current = { online: null, otaState: 'idle', fw: null };
    alertRef.current = { temp: false, hum: false, dhtFail: false };

    if (s.demoMode) {
      setConn({ status: 'demo', error: null });
      const sim = new DeviceSimulator((kind, payload) => handleIncoming(kind, payload));
      simRef.current = sim;
      const t = setTimeout(() => sim.start(), 300);
      return () => {
        clearTimeout(t);
        sim.stop();
        simRef.current = null;
      };
    }

    const tp = topicsFor(s);
    if (!/^wss?:\/\//i.test(s.brokerUrl)) {
      setConn({ status: 'error', error: 'URL broker harus diawali ws:// atau wss://' });
      return undefined;
    }
    if (window.location.protocol === 'https:' && /^ws:\/\//i.test(s.brokerUrl)) {
      setConn({ status: 'error', error: 'Dashboard HTTPS wajib memakai broker wss:// (bukan ws://)' });
      return undefined;
    }

    setConn({ status: 'connecting', error: null });
    let client;
    try {
      client = mqtt.connect(s.brokerUrl, {
        clientId: `st-dash-${Math.random().toString(16).slice(2, 10)}`,
        username: s.username || undefined,
        password: s.password || undefined,
        clean: true,
        keepalive: 30,
        reconnectPeriod: 3000,
        connectTimeout: 10000,
        protocolVersion: 4,
      });
    } catch (e) {
      setConn({ status: 'error', error: e.message });
      return undefined;
    }
    clientRef.current = client;

    client.on('connect', () => {
      setConn({ status: 'connected', error: null });
      client.subscribe(`${tp.base}/#`, { qos: 0 }, (err) => {
        if (err) setConn({ status: 'error', error: `Gagal subscribe: ${err.message}` });
        else client.publish(tp.cmd, JSON.stringify({ ping: true }), { qos: 0 });
      });
    });
    client.on('reconnect', () => setConn((c) => ({ ...c, status: 'reconnecting' })));
    client.on('offline', () => setConn((c) => ({ ...c, status: 'offline' })));
    client.on('close', () => setConn((c) => (c.status === 'error' ? c : { ...c, status: 'reconnecting' })));
    client.on('error', (err) => setConn({ status: 'error', error: err?.message || String(err) }));
    client.on('message', (topic, payload) => {
      if (!topic.startsWith(tp.base + '/')) return;
      const kind = topic.slice(tp.base.length + 1);
      if (kind === 'cmd') return;
      const text = payload.toString();
      if (kind === 'status') return handleIncoming('status', text);
      if (!text) return;
      try {
        handleIncoming(kind, JSON.parse(text));
      } catch {
        if (kind === 'log') handleIncoming('log', { lvl: 'info', msg: text });
      }
    });

    return () => {
      client.removeAllListeners();
      client.end(true);
      clientRef.current = null;
    };
  }, [connKey, handleIncoming]);

  // ---------- Status online perangkat ----------
  const online = deviceStatus === 'online' && lastSeen > 0 && now - lastSeen < OFFLINE_AFTER_MS;
  // terhubung ke broker tapi belum pernah menerima kabar dari perangkat
  const waiting = !online && (conn.status === 'connected' || conn.status === 'demo') && deviceStatus === 'unknown';

  useEffect(() => {
    const prev = prevRef.current.online;
    if (prev === null) {
      if (online) prevRef.current.online = true;
      else if (deviceStatus === 'offline') prevRef.current.online = false;
      return;
    }
    if (prev !== online) {
      prevRef.current.online = online;
      if (online) notify('success', 'Perangkat online', `${settingsRef.current.deviceId} terhubung ke broker`);
      else notify('error', 'Perangkat offline', `${settingsRef.current.deviceId} tidak mengirim data`);
    }
  }, [online, deviceStatus, notify]);

  // ---------- Kirim perintah ----------
  const send = useCallback(
    (cmd, { quiet = false } = {}) => {
      const s = settingsRef.current;
      if (s.demoMode) {
        if (!simRef.current) return false;
        simRef.current.handle(cmd);
        if (cmd.set) setDevState((st) => ({ ...st, ...cmd.set }));
        return true;
      }
      const c = clientRef.current;
      if (!c || !c.connected) {
        if (!quiet) toast('Belum terhubung ke broker MQTT', 'error');
        return false;
      }
      if (!online && !cmd.ping) {
        if (!quiet) toast('Perangkat offline — perintah tidak dikirim', 'error');
        return false;
      }
      c.publish(topicsFor(s).cmd, JSON.stringify(cmd), { qos: 1 });
      if (cmd.set) setDevState((st) => ({ ...st, ...cmd.set })); // optimistic, dikonfirmasi oleh topik state
      return true;
    },
    [online, toast],
  );

  const setConfig = useCallback((patch, opts) => send({ set: patch }, opts), [send]);

  // ---------- Preset posisi (disimpan retained di broker agar semua dashboard sama) ----------
  const savePresets = useCallback(
    (list) => {
      setPresets(list);
      const c = clientRef.current;
      if (!settingsRef.current.demoMode && c && c.connected) {
        c.publish(topicsFor(settingsRef.current).presets, JSON.stringify(list), { qos: 1, retain: true });
      }
    },
    [],
  );

  const updateSettings = useCallback((patch) => {
    setSettings((s) => {
      const next = { ...s, ...patch };
      saveSettings(next);
      return next;
    });
  }, []);

  const reconnect = useCallback(() => {
    const c = clientRef.current;
    if (c) c.reconnect();
  }, []);

  // ---------- Nilai turunan ----------
  const uptime = telemetry?.up != null ? telemetry.up + Math.max(0, (now - telemetry.ts) / 1000) : null;

  const value = {
    settings,
    updateSettings,
    topics,
    conn,
    reconnect,
    online,
    waiting,
    deviceStatus,
    lastSeen,
    now,
    telemetry,
    buffer,
    devState,
    hasState,
    info,
    history,
    ota,
    logs,
    uptime,
    notifications,
    unread: notifications.filter((n) => !n.read).length,
    notify,
    markAllRead,
    markRead,
    removeNotification,
    clearNotifications,
    presets,
    savePresets,
    send,
    setConfig,
    toast,
    toasts,
  };

  return <DeviceContext.Provider value={value}>{children}</DeviceContext.Provider>;
}

export function useDevice() {
  const ctx = useContext(DeviceContext);
  if (!ctx) throw new Error('useDevice harus dipakai di dalam <DeviceProvider>');
  return ctx;
}
