# ☀️ Solar Tracker IoT Dashboard — ESP32 + React + MQTT + OTA

Proyek lengkap untuk **solar tracker 2 sumbu** (4 LDR, 2 servo pan/tilt, DHT11) berbasis ESP32:

- **Firmware ESP32** (`firmware/SolarTracker`) — logika tracking **sama persis** dengan sketch asli, ditambah WiFi, MQTT, penyimpanan config di flash, rekap data per jam, dan **3 cara OTA**.
- **Dashboard React** (`dashboard/`) — tampilan mengikuti desain referensi (kartu *My Devices*, grafik, panel kontrol, dial suhu, slider kelembapan), siap di-*hosting* di **Vercel**.

```
┌──────────────┐   MQTT (TCP 1883)    ┌──────────────────┐   MQTT over WSS (8084)   ┌─────────────────────┐
│ ESP32        │ ───────────────────▶ │  Broker MQTT     │ ◀──────────────────────▶ │ Dashboard React     │
│ 4 LDR, DHT11 │ ◀─────────────────── │  broker.emqx.io  │                          │ (Vercel / localhost)│
│ 2 servo      │    perintah (cmd)    └──────────────────┘                          └─────────────────────┘
└──────┬───────┘
       │ HTTPS: unduh firmware .bin  ◀── Cloud OTA (URL dikirim dari dashboard)
```

---

## 📁 Struktur folder

```
IOT_DASHBOARD_ZHR/
├── README.md                     ← panduan ini
├── firmware/
│   └── SolarTracker/
│       ├── SolarTracker.ino      ← sketch ESP32 (buka ini di Arduino IDE)
│       └── secrets.example.h     ← template WiFi/MQTT → salin jadi secrets.h
└── dashboard/                    ← aplikasi React (Vite)
    ├── public/firmware/          ← taruh firmware.bin + manifest.json untuk Cloud OTA
    ├── src/
    │   ├── pages/                ← Dashboard, Tracker, History, Presets, Notification, Firmware, Support, Setting
    │   ├── components/           ← kartu, grafik, dial, slider, dll
    │   ├── context/DeviceContext.jsx  ← koneksi MQTT + state
    │   └── lib/                  ← protokol, simulator demo, util
    ├── .env.example
    └── vercel.json
```

---

## 🧰 Yang perlu disiapkan

| Kebutuhan | Keterangan |
|---|---|
| **Arduino IDE 2.x** | https://www.arduino.cc/en/software |
| **Board ESP32** | Arduino IDE → *Boards Manager* → install **esp32 by Espressif Systems** (2.x atau 3.x) |
| **Node.js 20+** | https://nodejs.org (untuk menjalankan dashboard) |
| **Git** | untuk clone repo |
| Akun **Vercel** (opsional) | untuk hosting dashboard online |

### Library Arduino (Library Manager)

| Library | Pembuat |
|---|---|
| `ESP32Servo` | Kevin Harrington |
| `DHT sensor library` | Adafruit (sekalian install **Adafruit Unified Sensor**) |
| `PubSubClient` | Nick O'Leary |
| `ArduinoJson` (versi **7.x**) | Benoit Blanchon |

---

## 🔌 Wiring (sama dengan sketch asli)

| Komponen | Pin modul | Pin ESP32 | Catu daya |
|---|---|---|---|
| DHT11 | DATA | **GPIO 4** | 3.3V, GND |
| Servo Pan (kiri-kanan) | Signal | **GPIO 26** | 5V **eksternal**, GND bersama |
| Servo Tilt (atas-bawah) | Signal | **GPIO 13** | 5V **eksternal**, GND bersama |
| LDR Atas Kiri | AO | **GPIO 32** | 3.3V, GND |
| LDR Atas Kanan | AO | **GPIO 33** | 3.3V, GND |
| LDR Bawah Kiri | AO | **GPIO 34** | 3.3V, GND |
| LDR Bawah Kanan | AO | **GPIO 35** | 3.3V, GND |

> Semua LDR ada di ADC1 (GPIO 32–35), jadi aman dipakai bersamaan dengan WiFi.
> Servo sebaiknya diberi catu 5V terpisah (bukan dari pin 5V ESP32) dengan GND disatukan.

---

## 🚀 Langkah 1 — Clone repo

```bash
git clone https://github.com/<username>/<nama-repo>.git
cd <nama-repo>
```

---

## 🔧 Langkah 2 — Upload firmware ke ESP32

1. Buka folder `firmware/SolarTracker/`.
2. **Salin** `secrets.example.h` → **`secrets.h`** (di folder yang sama), lalu isi:
   ```cpp
   #define WIFI_SSID      "NAMA_WIFI"        // WiFi 2.4 GHz
   #define WIFI_PASSWORD  "PASSWORD_WIFI"
   #define MQTT_HOST      "broker.emqx.io"   // biarkan default kalau belum punya broker
   #define TOPIC_BASE     "solartracker"
   #define DEVICE_ID      "zhr-solar-01"     // ganti dengan nama unik!
   #define OTA_PASSWORD   "solar12345"       // ganti!
   ```
   > ⚠️ `secrets.h` tidak ikut ke GitHub (ada di `.gitignore`). Setiap orang membuat sendiri.
3. Buka `SolarTracker.ino` di Arduino IDE.
4. Pilih board: **Tools → Board → esp32 → ESP32 Dev Module**.
5. Pilih **Tools → Partition Scheme → Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)** ← disarankan.
   Firmware ini ±1,18 MB; skema "Default 4MB" (1,25 MB per slot) masih muat tapi sisa ruangnya sedikit untuk update berikutnya.
   **Jangan** pilih "Huge APP (No OTA)". Skema partisi hanya bisa diganti lewat USB, dan semua build berikutnya (untuk OTA) harus memakai skema yang sama.
6. Pilih port USB, klik **Upload**.
7. Buka **Serial Monitor (115200 baud)**. Kalau berhasil akan tampil:
   ```
   === SOLAR TRACKER v1.0.0 (TILT BAWAH DIKUNCI) ===
   [WIFI] Terhubung, IP: 192.168.1.23, RSSI -55 dBm
   [MQTT] Terhubung
   LDR [AK:1830 | AKn:1790 | BK:2010 | BKn:1995] | Sudut [Pan:90 | Tilt:75] || Suhu: 29.10 C | Lembab: 63.00 % || AUTO | WiFi:192.168.1.23 | MQTT:OK
   ```

> Tracking tetap berjalan walaupun WiFi/MQTT putus — ESP32 akan terus mencoba menyambung di background.

---

## 💻 Langkah 3 — Jalankan dashboard di komputer (lokal)

```bash
cd dashboard
npm install
npm run dev
```

Buka **http://localhost:5173**.

1. Masuk menu **Setting**, pastikan **Device ID** dan **Topic base** sama dengan `secrets.h`, lalu **Simpan**.
2. Status di kanan atas berubah menjadi **● Device online** ketika data ESP32 masuk.
3. Belum punya hardware? Aktifkan **Demo mode** (Setting atau tombol *Coba Demo*) — semua fitur bisa dicoba dengan data simulasi.

(Opsional) salin `dashboard/.env.example` → `dashboard/.env` untuk mengganti nilai default (broker, device ID, nama user).

Build produksi:
```bash
npm run build      # hasil di dashboard/dist
npm run preview    # cek hasil build
```

---

## ☁️ Langkah 4 — Deploy ke Vercel

### Cara A — lewat website (paling mudah)
1. Push repo ini ke GitHub.
2. Buka https://vercel.com/new → **Import** repo tersebut.
3. **Root Directory**: pilih **`dashboard`** ← penting!
4. Framework Preset: **Vite** (otomatis). Build command `npm run build`, output `dist`.
5. (Opsional) **Environment Variables** — isi sesuai `.env.example`:
   `VITE_MQTT_URL`, `VITE_MQTT_USERNAME`, `VITE_MQTT_PASSWORD`, `VITE_TOPIC_BASE`, `VITE_DEVICE_ID`, `VITE_USER_NAME`.
6. Klik **Deploy**. Selesai → dashboard bisa dibuka dari HP/laptop mana pun.

### Cara B — lewat CLI
```bash
npm i -g vercel
cd dashboard
vercel          # ikuti pertanyaan, root = folder dashboard
vercel --prod
```

> Dashboard di Vercel memakai HTTPS, jadi broker **wajib** `wss://` (default `wss://broker.emqx.io:8084/mqtt` sudah benar).
> `vercel.json` sudah mengatur rewrite SPA (refresh halaman `/tracker` dll tidak 404) dan header no-cache untuk folder `firmware/`.

---

## 🔄 OTA (Over-the-Air) — update firmware tanpa kabel

Ada **3 cara**. Semuanya bisa dimatikan lewat toggle **WiFi & OTA / OTA update** di dashboard.

### 1) Cloud OTA dari dashboard (bisa dari mana saja)
1. Ubah kode, **naikkan versi** di `SolarTracker.ino`:
   ```cpp
   #define FW_VERSION "1.0.1"
   ```
2. Arduino IDE → **Sketch → Export Compiled Binary**. File muncul di
   `firmware/SolarTracker/build/esp32.esp32.esp32/SolarTracker.ino.bin`.
3. Salin file itu ke **`dashboard/public/firmware/firmware.bin`**.
4. Edit **`dashboard/public/firmware/manifest.json`**:
   ```json
   { "version": "1.0.1", "file": "firmware.bin", "date": "2026-12-20", "notes": "Perbaikan ..." }
   ```
5. Commit & push → Vercel deploy otomatis.
6. Buka menu **Firmware / OTA** di dashboard → **Cek** → **Install v1.0.1**.
   ESP32 mengunduh file dari `https://<app>.vercel.app/firmware/firmware.bin`, progres tampil real-time, lalu restart.

Bisa juga mengisi **URL .bin lain** (misal GitHub Releases: `https://github.com/<user>/<repo>/releases/download/v1.0.1/firmware.bin`).

> ⚠️ File `.bin` membawa isi `secrets.h` saat dikompilasi. Pastikan WiFi/MQTT di `secrets.h` benar sebelum export,
> kalau tidak perangkat tidak bisa online lagi dan harus di-upload ulang lewat USB.
> Repo publik? Jangan commit `.bin` yang berisi password WiFi — pakai URL dari tempat privat atau ganti password setelahnya.

### 2) Web OTA lokal (satu jaringan WiFi)
Buka `http://<IP-ESP32>/` atau `http://solar-tracker.local/` → login **admin** / `OTA_PASSWORD` → pilih file `.bin` → **Upload & Flash**.
IP ESP32 terlihat di Serial Monitor dan di halaman **Firmware / OTA** dashboard.

### 3) ArduinoOTA dari Arduino IDE
Laptop & ESP32 satu WiFi → **Tools → Port** → pilih port jaringan **`solar-tracker at 192.168.x.x`** → **Upload** → masukkan `OTA_PASSWORD`.

---

## 🖥️ Fitur dashboard

| Menu | Isi |
|---|---|
| **Dashboard** | 6 kartu *My Devices* dengan toggle (Pan Servo, Tilt Servo, Auto Tracking, LDR Array, DHT11, WiFi & OTA), grafik **Light Intensity** (per jam / live), panel **Controls** (toggle + slider: toleransi, loop delay, sudut, batas sudut, interval DHT), daftar **LDR Sensor Readings**, **Saved Positions**, panel **Temperature** (dial suhu / feels like / dew point), **Humidity** + batas alert, **Tracking** quality |
| **Tracker** | gauge orientasi pan/tilt, D-pad manual (1°/5°/10°), slider sudut, tombol Home, peta cahaya 4 LDR + keputusan tracking, grafik gerak servo |
| **History** | grafik live 5 menit, grafik 24 jam (cahaya, suhu, kelembapan) dari ESP32, statistik, **Export CSV** |
| **Presets** | simpan/edit/hapus posisi favorit, sinkron ke semua dashboard lewat broker (retained) |
| **Notification** | online/offline, suhu & kelembapan tinggi, DHT gagal, progres OTA, log perangkat |
| **Firmware / OTA** | info perangkat (versi, IP, MAC, flash, heap, uptime), Cloud OTA + progress bar, panduan OTA lokal, restart & reset config |
| **Support** | wiring, cara kerja, daftar topik MQTT, FAQ |
| **Setting** | broker, username/password, topic base, device ID, nama user, batas alert, arah LDR, demo mode |

Semua perubahan dari dashboard disimpan di flash ESP32 (NVS), jadi tetap ada setelah restart.

---

## 📡 Protokol MQTT

Topik dasar: `<TOPIC_BASE>/<DEVICE_ID>/…` (contoh `solartracker/zhr-solar-01/telemetry`)

| Topik | Arah | Isi |
|---|---|---|
| `status` | ESP32 → | `online` / `offline` (retained, Last Will) |
| `telemetry` | ESP32 → | tiap 1 dtk: `{"ldr":[AK,AKn,BK,BKn],"pan":90,"tilt":75,"t":29.1,"h":63,"dhtOk":true,"rssi":-55,"up":1234,"heap":180000,"auto":true}` |
| `state` | ESP32 → | config (retained): `auto, panEn, tiltEn, dhtEn, ldrEn, otaEn, invPan, invTilt, tol, loopMs, dhtMs, panMin, panMax, tiltMin, tiltMax, on{}` |
| `info` | ESP32 → | info firmware (retained): `fw, build, ip, mac, ssid, chip, flash, sketch, freeSketch, sdk, reset` |
| `history` | ESP32 → | rekap 24 jam (retained, tiap 1 mnt): `{"clock":true,"cur":13,"light":[…24],"t":[…],"h":[…]}` |
| `ota` | ESP32 → | `{"state":"downloading|success|error","progress":42,"msg":"…"}` |
| `log` | ESP32 → | `{"lvl":"info|warn|error","msg":"…"}` |
| `cmd` | → ESP32 | perintah JSON (lihat bawah) |
| `presets` | dashboard | daftar preset posisi (retained) |

Contoh perintah ke `cmd`:
```json
{"set": {"auto": false, "tol": 60, "tiltMax": 90}}
{"move": {"pan": 120, "tilt": 60}}
{"nudge": {"pan": -5}}
{"home": true}
{"ota": {"url": "https://contoh.vercel.app/firmware/firmware.bin"}}
{"restart": true}
{"reset": true}
{"ping": true}
```
Bisa dites manual memakai **MQTTX** (https://mqttx.app) ke broker yang sama.

---

## 🔐 Broker MQTT sendiri (disarankan untuk pemakaian serius)

Broker publik `broker.emqx.io` gratis tanpa akun, tapi **siapa pun yang tahu Device ID bisa melihat/mengontrol** perangkat. Untuk lebih aman pakai broker pribadi gratis, mis. **HiveMQ Cloud** atau **EMQX Serverless**:

| | ESP32 (`secrets.h`) | Dashboard (Setting / env) |
|---|---|---|
| Host | `MQTT_HOST "xxxx.s1.eu.hivemq.cloud"` | `wss://xxxx.s1.eu.hivemq.cloud:8884/mqtt` |
| Port / TLS | `MQTT_PORT 8883`, `MQTT_USE_TLS 1` | — |
| Login | `MQTT_USER`, `MQTT_PASS` | Username & Password |

---

## 🩺 Troubleshooting

| Masalah | Solusi |
|---|---|
| `secrets.h belum ada` saat compile | Salin `secrets.example.h` menjadi `secrets.h`. |
| Dashboard "Menunggu data dari perangkat" | Cek Serial Monitor: WiFi & MQTT harus terhubung. Device ID & Topic base di Setting harus sama dengan `secrets.h`. |
| Broker error di dashboard | Di HTTPS wajib `wss://`. Coba buka dashboard di jaringan lain (beberapa jaringan kampus/kantor memblokir port 8084). |
| `[MQTT] Gagal, rc=-2` | ESP32 tidak bisa menjangkau broker: cek internet WiFi, host & port. |
| Servo bergetar | Naikkan **Tolerance** (60–100) atau **Loop delay**; pastikan catu servo cukup. |
| Arah gerak terbalik | Aktifkan **Invert pan / Invert tilt** di panel Controls. |
| Persen cahaya terbalik | Setting → matikan **LDR: nilai kecil = terang**. |
| DHT11 gagal baca | Cek kabel DATA → GPIO 4, VCC, GND. Sensor 4 pin butuh resistor pull-up 10k. |
| Cloud OTA "HTTP error" | URL harus publik (bukan localhost). Pastikan file ada (buka URL-nya di browser) dan ukurannya < "Ruang OTA kosong". |
| Port jaringan tidak muncul di Arduino IDE | Laptop & ESP32 harus satu WiFi; izinkan Arduino IDE di firewall; restart IDE. |
| Upload gagal "Sketch too big" | Pilih Partition Scheme **Minimal SPIFFS (1.9MB APP with OTA)** lalu upload via USB. |

---

## 🛠️ Tech stack

- **Firmware**: Arduino (ESP32 core), PubSubClient, ArduinoJson 7, ESP32Servo, DHT, HTTPUpdate, ArduinoOTA, WebServer, Preferences
- **Dashboard**: React 19, Vite, React Router, MQTT.js (WebSocket), lucide-react, CSS murni (tanpa framework UI)
- **Hosting**: Vercel (static SPA)
