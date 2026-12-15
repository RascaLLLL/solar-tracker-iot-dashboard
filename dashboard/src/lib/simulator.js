// Simulator perangkat untuk "Demo Mode".
// Meniru perilaku firmware (topik, format JSON, logika tracking) supaya dashboard
// bisa dicoba tanpa ESP32. Logika tracking sama persis dengan sketch Arduino.

import { DEFAULT_STATE, LIMITS, BOOL_KEYS, HOME } from './protocol';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);

export class DeviceSimulator {
  constructor(emit) {
    this.emit = emit; // (kind, payload) => void ; kind: status|telemetry|state|info|history|ota|log
    this.timers = [];
    this.bootAt = Date.now();
    this.fw = '1.0.0';
    this.state = { ...DEFAULT_STATE, on: {} };
    this.pan = 90;
    this.tilt = 75;
    this.t = 29.4;
    this.h = 62;
    this.dhtOk = true;
    this.lastDht = 0;
    this.ldr = [2000, 2000, 2000, 2000];
    this.phase = Math.random() * Math.PI * 2;
    this.history = this.seedHistory();
    this.online = false;
    this.otaRunning = false;
  }

  up() {
    return Math.floor((Date.now() - this.bootAt) / 1000);
  }

  seedHistory() {
    const light = [];
    const t = [];
    const h = [];
    const now = new Date().getHours();
    for (let i = 0; i < 24; i++) {
      // hanya jam yang sudah lewat hari ini (dan jam sekarang) yang punya data
      const has = i < now; // jam sekarang diisi dari data live
      const sun = Math.max(0, Math.sin(((i - 6) / 12) * Math.PI)); // 06:00 – 18:00
      light.push(has ? Math.round(3700 - sun * 2600 + rnd(-120, 120)) : null);
      t.push(has ? +(25 + sun * 8 + rnd(-0.6, 0.6)).toFixed(1) : null);
      h.push(has ? Math.round(78 - sun * 22 + rnd(-3, 3)) : null);
    }
    return { clock: true, cur: now, light, t, h };
  }

  start() {
    this.bootAt = Date.now();
    const on = this.up();
    this.state.on = { pan: on, tilt: on, auto: on, dht: on, ldr: on, ota: on };
    this.online = true;
    this.emit('status', 'online');
    this.emit('info', this.info());
    this.emit('state', this.snapshotState());
    this.emit('history', this.history);
    this.emit('log', { lvl: 'info', msg: `Demo device boot, firmware v${this.fw}` });
    this.timers.push(setInterval(() => this.trackStep(), 50));
    this.timers.push(setInterval(() => this.publishTelemetry(), 1000));
    this.timers.push(setInterval(() => this.updateHistory(), 15000));
  }

  stop() {
    this.timers.forEach(clearInterval);
    this.timers = [];
    this.online = false;
  }

  info() {
    return {
      fw: this.fw,
      build: new Date().toISOString().slice(0, 10) + ' (demo)',
      ip: '192.168.1.77',
      mac: 'DE:MO:00:12:34:56',
      ssid: 'Demo-WiFi',
      host: 'solar-tracker',
      chip: 'ESP32-D0WD-V3 rev3',
      cores: 2,
      cpu: 240,
      flash: 4194304,
      sketch: 1043216,
      freeSketch: 1966080,
      sdk: 'v5.5 (demo)',
      reset: 'POWERON',
    };
  }

  snapshotState() {
    return JSON.parse(JSON.stringify(this.state));
  }

  // ---- Model fisik sederhana: posisi matahari & bacaan LDR ----
  sun() {
    const tt = Date.now() / 1000 / 40 + this.phase; // satu siklus ~4 menit
    return {
      pan: 90 + Math.sin(tt) * 55,
      tilt: 66 + Math.cos(tt * 0.7) * 16,
      base: 1500 + (Math.sin(tt * 0.31) + 1) * 450, // awan / intensitas
    };
  }

  readLdr() {
    const s = this.sun();
    const dPan = s.pan - this.pan; // sun di kanan -> positif
    const dTilt = s.tilt - this.tilt; // sun di bawah -> positif
    const g = 9;
    // nilai KECIL = lebih terang (sesuai modul LDR & logika sketch)
    const left = dPan * g;
    const top = dTilt * g;
    const n = () => rnd(-18, 18);
    this.ldr = [
      clamp(Math.round(s.base + left + top + n()), 0, 4095), // atas kiri
      clamp(Math.round(s.base - left + top + n()), 0, 4095), // atas kanan
      clamp(Math.round(s.base + left - top + n()), 0, 4095), // bawah kiri
      clamp(Math.round(s.base - left - top + n()), 0, 4095), // bawah kanan
    ];
  }

  trackStep() {
    if (!this.online) return;
    this.acc = (this.acc || 0) + 50;
    if (this.acc < this.state.loopMs) return;
    this.acc = 0;
    if (this.state.ldrEn) this.readLdr();
    if (!this.state.auto || !this.state.ldrEn) return;
    const [tl, tr, bl, br] = this.ldr;
    const rataAtas = Math.trunc((tl + tr) / 2);
    const rataBawah = Math.trunc((bl + br) / 2);
    const rataKiri = Math.trunc((tl + bl) / 2);
    const rataKanan = Math.trunc((tr + br) / 2);
    const st = this.state;
    if (st.tiltEn && Math.abs(rataAtas - rataBawah) > st.tol) {
      let dir = rataAtas < rataBawah ? -1 : 1;
      if (st.invTilt) dir = -dir;
      this.tilt = clamp(this.tilt + dir, st.tiltMin, st.tiltMax);
    }
    if (st.panEn && Math.abs(rataKiri - rataKanan) > st.tol) {
      let dir = rataKiri < rataKanan ? -1 : 1;
      if (st.invPan) dir = -dir;
      this.pan = clamp(this.pan + dir, st.panMin, st.panMax);
    }
  }

  publishTelemetry() {
    if (!this.online) return;
    const now = Date.now();
    if (this.state.dhtEn && now - this.lastDht >= this.state.dhtMs) {
      this.lastDht = now;
      const s = this.sun();
      const targetT = 27 + (2400 - s.base) / 300;
      this.t = +(this.t + (targetT - this.t) * 0.05 + rnd(-0.15, 0.15)).toFixed(1);
      this.h = Math.round(clamp(this.h + rnd(-1, 1) + (64 - this.h) * 0.05, 30, 95));
      this.dhtOk = true;
    }
    this.emit('telemetry', {
      ldr: this.state.ldrEn ? this.ldr : null,
      pan: this.pan,
      tilt: this.tilt,
      t: this.state.dhtEn ? this.t : null,
      h: this.state.dhtEn ? this.h : null,
      dhtOk: this.state.dhtEn ? this.dhtOk : null,
      rssi: Math.round(rnd(-64, -52)),
      up: this.up(),
      heap: Math.round(rnd(176000, 182000)),
      auto: this.state.auto,
    });
  }

  updateHistory() {
    if (!this.online) return;
    const hr = new Date().getHours();
    const hst = this.history;
    if (hr !== hst.cur) {
      hst.cur = hr;
      hst.light[hr] = null;
      hst.t[hr] = null;
      hst.h[hr] = null;
    }
    const lAvg = Math.round(this.ldr.reduce((a, b) => a + b, 0) / 4);
    hst.light[hr] = hst.light[hr] == null ? lAvg : Math.round(hst.light[hr] * 0.8 + lAvg * 0.2);
    if (this.state.dhtEn) {
      hst.t[hr] = hst.t[hr] == null ? this.t : +(hst.t[hr] * 0.8 + this.t * 0.2).toFixed(1);
      hst.h[hr] = hst.h[hr] == null ? this.h : Math.round(hst.h[hr] * 0.8 + this.h * 0.2);
    }
    this.emit('history', JSON.parse(JSON.stringify(hst)));
  }

  log(lvl, msg) {
    this.emit('log', { lvl, msg });
  }

  // ---- Perintah dari dashboard (format sama dengan firmware) ----
  handle(cmd) {
    if (!this.online && !cmd.restart) return;
    const st = this.state;
    if (cmd.set && typeof cmd.set === 'object') {
      const changed = [];
      for (const [k, v] of Object.entries(cmd.set)) {
        if (BOOL_KEYS.includes(k)) {
          const b = !!v;
          if (st[k] !== b) {
            st[k] = b;
            changed.push(k);
            const onKey = { panEn: 'pan', tiltEn: 'tilt', auto: 'auto', dhtEn: 'dht', ldrEn: 'ldr', otaEn: 'ota' }[k];
            if (onKey) st.on[onKey] = b ? this.up() : null;
          }
        } else if (LIMITS[k]) {
          const n = clamp(Math.round(Number(v)), LIMITS[k][0], LIMITS[k][1]);
          if (!Number.isNaN(n) && st[k] !== n) {
            st[k] = n;
            changed.push(k);
          }
        }
      }
      if (st.panMin > st.panMax) [st.panMin, st.panMax] = [st.panMax, st.panMin];
      if (st.tiltMin > st.tiltMax) [st.tiltMin, st.tiltMax] = [st.tiltMax, st.tiltMin];
      this.pan = clamp(this.pan, st.panMin, st.panMax);
      this.tilt = clamp(this.tilt, st.tiltMin, st.tiltMax);
      if (changed.length) this.log('info', `Config diubah: ${changed.join(', ')}`);
    }
    const manual = (p, t) => {
      if (st.auto) {
        st.auto = false;
        st.on.auto = null;
        this.log('info', 'Auto tracking dimatikan (kontrol manual)');
      }
      if (p != null && st.panEn) this.pan = clamp(Math.round(p), st.panMin, st.panMax);
      if (t != null && st.tiltEn) this.tilt = clamp(Math.round(t), st.tiltMin, st.tiltMax);
    };
    if (cmd.move) manual(cmd.move.pan, cmd.move.tilt);
    if (cmd.nudge) manual(this.pan + (cmd.nudge.pan || 0), this.tilt + (cmd.nudge.tilt || 0));
    if (cmd.home) manual(HOME.pan, HOME.tilt);
    if (cmd.reset) {
      const on = this.up();
      this.state = { ...DEFAULT_STATE, on: { pan: on, tilt: on, auto: on, dht: on, ldr: on, ota: on } };
      this.log('warn', 'Config dikembalikan ke default pabrik');
    }
    if (cmd.ping) {
      this.emit('info', this.info());
      this.emit('history', JSON.parse(JSON.stringify(this.history)));
    }
    if (cmd.ota) this.simulateOta(cmd.ota);
    if (cmd.restart) {
      this.log('warn', 'Restart diminta dari dashboard');
      this.reboot();
      return;
    }
    this.emit('state', this.snapshotState());
    if (cmd.move || cmd.nudge || cmd.home) this.publishTelemetry();
  }

  reboot(newFw) {
    this.stop();
    this.emit('status', 'offline');
    setTimeout(() => {
      if (newFw) this.fw = newFw;
      this.pan = HOME.pan;
      this.tilt = HOME.tilt;
      this.start();
    }, 2500);
  }

  simulateOta({ url, version }) {
    if (!this.state.otaEn) {
      this.emit('ota', { state: 'error', progress: 0, msg: 'OTA dinonaktifkan di perangkat' });
      return;
    }
    if (this.otaRunning) return;
    if (!url || !/^https?:\/\//.test(url)) {
      this.emit('ota', { state: 'error', progress: 0, msg: 'URL firmware tidak valid' });
      return;
    }
    this.otaRunning = true;
    this.log('info', `OTA mulai: ${url}`);
    let p = 0;
    this.emit('ota', { state: 'downloading', progress: 0, msg: 'Menghubungi server...' });
    const timer = setInterval(() => {
      p += Math.round(rnd(6, 14));
      if (p >= 100) {
        clearInterval(timer);
        this.emit('ota', { state: 'success', progress: 100, msg: 'Update berhasil, restart...' });
        this.otaRunning = false;
        const next =
          version ||
          this.fw.replace(/(\d+)$/, (m) => String(Number(m) + 1));
        setTimeout(() => this.reboot(next), 800);
        return;
      }
      this.emit('ota', { state: 'downloading', progress: p, msg: `Menulis flash ${p}%` });
    }, 450);
  }
}
