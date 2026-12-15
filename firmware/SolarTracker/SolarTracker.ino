/*
 * =====================================================================
 *  SOLAR TRACKER ESP32  —  4 LDR + 2 Servo (Pan/Tilt) + DHT11
 *  + Dashboard React via MQTT  + OTA (Cloud / Web / ArduinoOTA)
 * =====================================================================
 *  Logika tracking SAMA dengan sketch asli:
 *   - rata-rata atas/bawah/kiri/kanan dari 4 LDR
 *   - jika selisih > toleransi -> servo bergerak 1 derajat
 *   - Tilt dikunci 45..90 derajat, Pan 10..170 derajat
 *  Bedanya: loop tidak lagi memakai delay() supaya WiFi, MQTT dan OTA
 *  tetap jalan, dan semua parameter bisa diubah dari dashboard
 *  (disimpan di flash/NVS sehingga tetap ada setelah restart).
 *
 *  Library (Arduino IDE > Library Manager):
 *   - ESP32Servo            (Kevin Harrington)
 *   - DHT sensor library    (Adafruit)  + Adafruit Unified Sensor
 *   - PubSubClient          (Nick O'Leary)
 *   - ArduinoJson           (Benoit Blanchon) versi 7.x
 *  Board: ESP32 Dev Module (core esp32 by Espressif 2.x / 3.x)
 *  Partition Scheme: "Minimal SPIFFS (1.9MB APP with OTA/190KB SPIFFS)"
 *                    (wajib skema yang ada OTA; firmware ini ~1,18 MB)
 * =====================================================================
 */

#include <WiFi.h>
#include <WiFiClientSecure.h>
#include <ESPmDNS.h>
#include <WebServer.h>
#include <Update.h>
#include <ArduinoOTA.h>
#include <HTTPClient.h>
#include <HTTPUpdate.h>
#include <Preferences.h>
#include <PubSubClient.h>
#include <ArduinoJson.h>
#include <ESP32Servo.h>
#include <DHT.h>
#include <time.h>
#include <esp_system.h>

#if __has_include("secrets.h")
#include "secrets.h"
#else
#error "File secrets.h belum ada. Salin secrets.example.h menjadi secrets.h lalu isi WiFi & MQTT."
#endif

// Naikkan versi ini setiap membuat firmware baru untuk OTA
#define FW_VERSION "1.0.0"

// ==========================================
// 1. PENGATURAN PIN KOMPONEN (sama dengan sketch asli)
// ==========================================
#define DHTPIN 4  // Kabel DATA DHT11 di Pin D4
#define DHTTYPE DHT11
DHT dht(DHTPIN, DHTTYPE);

Servo servoPan;   // Gerak Kiri-Kanan
Servo servoTilt;  // Gerak Atas-Bawah
const int pinServoPan = 26;
const int pinServoTilt = 13;

// 4 Modul LDR (pin AO / Analog Output) - semua di ADC1 sehingga aman dipakai bersama WiFi
const int ldrAtasKiri = 32;
const int ldrAtasKanan = 33;
const int ldrBawahKiri = 34;
const int ldrBawahKanan = 35;

// ==========================================
// 2. KONFIGURASI (bisa diubah dari dashboard, disimpan di NVS)
// ==========================================
struct Config {
  uint8_t ver;
  bool autoMode;  // auto tracking
  bool panEn;     // servo pan aktif (attach)
  bool tiltEn;    // servo tilt aktif (attach)
  bool dhtEn;     // baca DHT11
  bool ldrEn;     // baca LDR
  bool otaEn;     // izinkan OTA
  bool invPan;    // balik arah pan
  bool invTilt;   // balik arah tilt
  int16_t tol;      // toleransi selisih cahaya (asli: 50)
  int16_t loopMs;   // jeda langkah tracking (asli: delay(50))
  int16_t dhtMs;    // interval baca DHT (asli: 2000)
  int16_t panMin;   // asli: 10
  int16_t panMax;   // asli: 170
  int16_t tiltMin;  // asli: 45 (atas)
  int16_t tiltMax;  // asli: 90 (batas maksimal bawah)
};

const uint8_t CFG_VER = 1;
const Config DEFAULT_CFG = { CFG_VER, true, true, true, true, true, true, false, false, 50, 50, 2000, 10, 170, 45, 90 };
Config cfg = DEFAULT_CFG;
Preferences prefs;

// ==========================================
// 3. VARIABEL GERAK & SENSOR
// ==========================================
const int HOME_PAN = 90;
const int HOME_TILT = 75;
int sudutPan = HOME_PAN;    // Posisi awal tengah Pan (90 derajat)
int sudutTilt = HOME_TILT;  // Posisi awal sedikit menghadap atas
bool panAttached = false;
bool tiltAttached = false;

int valAtasKiri = 0, valAtasKanan = 0, valBawahKiri = 0, valBawahKanan = 0;
float suhu = NAN, kelembaban = NAN;
bool dhtOk = false;

// "Active for ..." di dashboard: detik uptime saat fitur dinyalakan (-1 = mati)
enum { ON_PAN, ON_TILT, ON_AUTO, ON_DHT, ON_LDR, ON_OTA, ON_COUNT };
long onAt[ON_COUNT];

// ==========================================
// 4. JARINGAN, MQTT, OTA
// ==========================================
#if MQTT_USE_TLS
WiFiClientSecure netClient;
#else
WiFiClient netClient;
#endif
PubSubClient mqtt(netClient);
WebServer server(80);

String tBase, tStatus, tTelemetry, tState, tInfo, tHistory, tOta, tLog, tCmd;
String clientId;

bool netServicesStarted = false;
bool mqttEverConnected = false;
String pendingOtaUrl = "";
unsigned long restartAt = 0;
bool statePending = false;
bool savePending = false;
unsigned long lastSaveRequest = 0;

// Timer non-blocking
unsigned long tTrack = 0, tDht = 0, tTelem = 0, tHistSample = 0, tHistPub = 0, tMqttRetry = 0, tWifiRetry = 0, tSerial = 0;
const unsigned long TELEMETRY_MS = 1000;
const unsigned long HIST_SAMPLE_MS = 10000;
const unsigned long HIST_PUBLISH_MS = 60000;

// ==========================================
// 5. REKAP PER JAM (24 slot, disimpan di RAM)
// ==========================================
float hLightSum[24], hTSum[24], hHSum[24];
uint16_t hLightN[24], hTN[24], hHN[24];
int histHour = -1;
bool histClock = false;

// ---------------------------------------------------------------------
//  Utilitas
// ---------------------------------------------------------------------
long uptimeSec() {
  return (long)(millis() / 1000UL);
}

bool timeValid() {
  return time(nullptr) > 1700000000;  // > Nov 2023 berarti NTP sudah sinkron
}

int currentHour() {
  if (timeValid()) {
    time_t now = time(nullptr);
    struct tm t;
    localtime_r(&now, &t);
    return t.tm_hour;
  }
  return (int)((millis() / 3600000UL) % 24);
}

const char *resetReasonStr() {
  switch (esp_reset_reason()) {
    case ESP_RST_POWERON: return "POWERON";
    case ESP_RST_EXT: return "EXTERNAL";
    case ESP_RST_SW: return "SOFTWARE";
    case ESP_RST_PANIC: return "PANIC";
    case ESP_RST_INT_WDT: return "INT_WDT";
    case ESP_RST_TASK_WDT: return "TASK_WDT";
    case ESP_RST_WDT: return "WDT";
    case ESP_RST_DEEPSLEEP: return "DEEPSLEEP";
    case ESP_RST_BROWNOUT: return "BROWNOUT";
    case ESP_RST_SDIO: return "SDIO";
    default: return "UNKNOWN";
  }
}

void publishStr(const String &topic, const String &payload, bool retain = false) {
  if (mqtt.connected()) mqtt.publish(topic.c_str(), payload.c_str(), retain);
}

void publishJson(const String &topic, JsonDocument &doc, bool retain = false) {
  if (!mqtt.connected()) return;
  String out;
  serializeJson(doc, out);
  mqtt.publish(topic.c_str(), out.c_str(), retain);
}

void logMsg(const char *lvl, const String &msg) {
  Serial.printf("[%s] %s\n", lvl, msg.c_str());
  if (!mqtt.connected()) return;
  JsonDocument doc;
  doc["lvl"] = lvl;
  doc["msg"] = msg;
  publishJson(tLog, doc);
}

void publishOta(const char *state, int progress, const String &msg) {
  Serial.printf("[OTA] %s %d%% %s\n", state, progress, msg.c_str());
  JsonDocument doc;
  doc["state"] = state;
  doc["progress"] = progress;
  doc["msg"] = msg;
  publishJson(tOta, doc);
}

// ---------------------------------------------------------------------
//  Konfigurasi (NVS)
// ---------------------------------------------------------------------
void sanitizeConfig() {
  cfg.tol = constrain(cfg.tol, 0, 400);
  cfg.loopMs = constrain(cfg.loopMs, 10, 500);
  cfg.dhtMs = constrain(cfg.dhtMs, 1000, 10000);
  cfg.panMin = constrain(cfg.panMin, 0, 180);
  cfg.panMax = constrain(cfg.panMax, 0, 180);
  cfg.tiltMin = constrain(cfg.tiltMin, 0, 180);
  cfg.tiltMax = constrain(cfg.tiltMax, 0, 180);
  if (cfg.panMin > cfg.panMax) { int16_t t = cfg.panMin; cfg.panMin = cfg.panMax; cfg.panMax = t; }
  if (cfg.tiltMin > cfg.tiltMax) { int16_t t = cfg.tiltMin; cfg.tiltMin = cfg.tiltMax; cfg.tiltMax = t; }
}

void loadConfig() {
  prefs.begin("tracker", true);
  if (prefs.getBytesLength("cfg") == sizeof(Config)) {
    Config tmp;
    prefs.getBytes("cfg", &tmp, sizeof(Config));
    if (tmp.ver == CFG_VER) cfg = tmp;
  }
  prefs.end();
  sanitizeConfig();
}

void saveConfigNow() {
  prefs.begin("tracker", false);
  prefs.putBytes("cfg", &cfg, sizeof(Config));
  prefs.end();
  savePending = false;
}

// Tunda penulisan flash 2 detik supaya geser slider tidak membuat flash aus
void requestSave() {
  savePending = true;
  lastSaveRequest = millis();
}

// ---------------------------------------------------------------------
//  Servo
// ---------------------------------------------------------------------
void applyServoPower() {
  if (cfg.panEn && !panAttached) {
    servoPan.attach(pinServoPan);
    servoPan.write(sudutPan);
    panAttached = true;
  } else if (!cfg.panEn && panAttached) {
    servoPan.detach();
    panAttached = false;
  }
  if (cfg.tiltEn && !tiltAttached) {
    servoTilt.attach(pinServoTilt);
    servoTilt.write(sudutTilt);
    tiltAttached = true;
  } else if (!cfg.tiltEn && tiltAttached) {
    servoTilt.detach();
    tiltAttached = false;
  }
}

void writePan(int a) {
  sudutPan = constrain(a, cfg.panMin, cfg.panMax);
  if (panAttached) servoPan.write(sudutPan);
}

void writeTilt(int a) {
  sudutTilt = constrain(a, cfg.tiltMin, cfg.tiltMax);
  if (tiltAttached) servoTilt.write(sudutTilt);
}

// ---------------------------------------------------------------------
//  Publikasi data
// ---------------------------------------------------------------------
void publishState() {
  JsonDocument doc;
  doc["auto"] = cfg.autoMode;
  doc["panEn"] = cfg.panEn;
  doc["tiltEn"] = cfg.tiltEn;
  doc["dhtEn"] = cfg.dhtEn;
  doc["ldrEn"] = cfg.ldrEn;
  doc["otaEn"] = cfg.otaEn;
  doc["invPan"] = cfg.invPan;
  doc["invTilt"] = cfg.invTilt;
  doc["tol"] = cfg.tol;
  doc["loopMs"] = cfg.loopMs;
  doc["dhtMs"] = cfg.dhtMs;
  doc["panMin"] = cfg.panMin;
  doc["panMax"] = cfg.panMax;
  doc["tiltMin"] = cfg.tiltMin;
  doc["tiltMax"] = cfg.tiltMax;
  JsonObject on = doc["on"].to<JsonObject>();
  const char *keys[ON_COUNT] = { "pan", "tilt", "auto", "dht", "ldr", "ota" };
  for (int i = 0; i < ON_COUNT; i++) {
    if (onAt[i] >= 0) on[keys[i]] = onAt[i];
    else on[keys[i]] = nullptr;
  }
  publishJson(tState, doc, true);
  statePending = false;
}

void publishInfo() {
  JsonDocument doc;
  doc["fw"] = FW_VERSION;
  doc["build"] = String(__DATE__) + " " + __TIME__;
  doc["ip"] = WiFi.localIP().toString();
  doc["mac"] = WiFi.macAddress();
  doc["ssid"] = WiFi.SSID();
  doc["host"] = OTA_HOSTNAME;
  doc["chip"] = String(ESP.getChipModel()) + " rev" + ESP.getChipRevision();
  doc["cores"] = ESP.getChipCores();
  doc["cpu"] = ESP.getCpuFreqMHz();
  doc["flash"] = ESP.getFlashChipSize();
  doc["sketch"] = ESP.getSketchSize();
  doc["freeSketch"] = ESP.getFreeSketchSpace();
  doc["sdk"] = ESP.getSdkVersion();
  doc["reset"] = resetReasonStr();
  publishJson(tInfo, doc, true);
}

void publishTelemetry() {
  JsonDocument doc;
  if (cfg.ldrEn) {
    JsonArray a = doc["ldr"].to<JsonArray>();
    a.add(valAtasKiri);
    a.add(valAtasKanan);
    a.add(valBawahKiri);
    a.add(valBawahKanan);
  } else {
    doc["ldr"] = nullptr;
  }
  doc["pan"] = sudutPan;
  doc["tilt"] = sudutTilt;
  if (cfg.dhtEn && dhtOk) {
    doc["t"] = roundf(suhu * 10) / 10.0;
    doc["h"] = roundf(kelembaban);
  } else {
    doc["t"] = nullptr;
    doc["h"] = nullptr;
  }
  if (cfg.dhtEn) doc["dhtOk"] = dhtOk;
  else doc["dhtOk"] = nullptr;
  doc["rssi"] = WiFi.RSSI();
  doc["up"] = uptimeSec();
  doc["heap"] = ESP.getFreeHeap();
  doc["auto"] = cfg.autoMode;
  publishJson(tTelemetry, doc);
}

void resetHistory() {
  for (int i = 0; i < 24; i++) {
    hLightSum[i] = hTSum[i] = hHSum[i] = 0;
    hLightN[i] = hTN[i] = hHN[i] = 0;
  }
}

void sampleHistory() {
  bool clk = timeValid();
  if (clk != histClock) {  // indeks jam berubah makna saat NTP baru sinkron
    resetHistory();
    histClock = clk;
    histHour = -1;
  }
  int h = currentHour();
  if (h != histHour) {  // jam baru -> kosongkan slot (data kemarin)
    hLightSum[h] = hTSum[h] = hHSum[h] = 0;
    hLightN[h] = hTN[h] = hHN[h] = 0;
    histHour = h;
  }
  if (cfg.ldrEn) {
    hLightSum[h] += (valAtasKiri + valAtasKanan + valBawahKiri + valBawahKanan) / 4.0f;
    hLightN[h]++;
  }
  if (cfg.dhtEn && dhtOk) {
    hTSum[h] += suhu;
    hTN[h]++;
    hHSum[h] += kelembaban;
    hHN[h]++;
  }
}

void publishHistory() {
  JsonDocument doc;
  doc["clock"] = histClock;
  doc["cur"] = histHour < 0 ? currentHour() : histHour;
  JsonArray l = doc["light"].to<JsonArray>();
  JsonArray t = doc["t"].to<JsonArray>();
  JsonArray hu = doc["h"].to<JsonArray>();
  for (int i = 0; i < 24; i++) {
    if (hLightN[i]) l.add((int)roundf(hLightSum[i] / hLightN[i]));
    else l.add(nullptr);
    if (hTN[i]) t.add(roundf(hTSum[i] / hTN[i] * 10) / 10.0);
    else t.add(nullptr);
    if (hHN[i]) hu.add((int)roundf(hHSum[i] / hHN[i]));
    else hu.add(nullptr);
  }
  publishJson(tHistory, doc, true);
}

// ---------------------------------------------------------------------
//  Perintah dari dashboard (topik .../cmd)
// ---------------------------------------------------------------------
bool setBoolKey(const char *k, bool v, String &changed) {
  struct Item { const char *key; bool *ptr; int onIdx; };
  Item items[] = {
    { "auto", &cfg.autoMode, ON_AUTO }, { "panEn", &cfg.panEn, ON_PAN }, { "tiltEn", &cfg.tiltEn, ON_TILT },
    { "dhtEn", &cfg.dhtEn, ON_DHT }, { "ldrEn", &cfg.ldrEn, ON_LDR }, { "otaEn", &cfg.otaEn, ON_OTA },
    { "invPan", &cfg.invPan, -1 }, { "invTilt", &cfg.invTilt, -1 },
  };
  for (auto &it : items) {
    if (strcmp(k, it.key) == 0) {
      if (*it.ptr != v) {
        *it.ptr = v;
        if (it.onIdx >= 0) onAt[it.onIdx] = v ? uptimeSec() : -1;
        changed += String(changed.length() ? ", " : "") + k + "=" + (v ? "on" : "off");
      }
      return true;
    }
  }
  return false;
}

bool setIntKey(const char *k, int v, String &changed) {
  struct Item { const char *key; int16_t *ptr; };
  Item items[] = {
    { "tol", &cfg.tol }, { "loopMs", &cfg.loopMs }, { "dhtMs", &cfg.dhtMs }, { "panMin", &cfg.panMin },
    { "panMax", &cfg.panMax }, { "tiltMin", &cfg.tiltMin }, { "tiltMax", &cfg.tiltMax },
  };
  for (auto &it : items) {
    if (strcmp(k, it.key) == 0) {
      if (*it.ptr != v) {
        *it.ptr = v;
        changed += String(changed.length() ? ", " : "") + k + "=" + v;
      }
      return true;
    }
  }
  return false;
}

void manualMove(bool hasPan, int pan, bool hasTilt, int tilt) {
  if (cfg.autoMode) {
    cfg.autoMode = false;
    onAt[ON_AUTO] = -1;
    logMsg("info", "Auto tracking dimatikan (kontrol manual)");
  }
  if (hasPan && cfg.panEn) writePan(pan);
  if (hasTilt && cfg.tiltEn) writeTilt(tilt);
  requestSave();
  statePending = true;
}

void onMqttMessage(char *topic, byte *payload, unsigned int length) {
  if (tCmd != topic) return;
  JsonDocument doc;
  DeserializationError err = deserializeJson(doc, payload, length);
  if (err) {
    logMsg("warn", String("Perintah JSON tidak valid: ") + err.c_str());
    return;
  }

  if (doc["set"].is<JsonObject>()) {
    String changed;
    for (JsonPair kv : doc["set"].as<JsonObject>()) {
      const char *k = kv.key().c_str();
      JsonVariant v = kv.value();
      if (v.is<bool>()) setBoolKey(k, v.as<bool>(), changed);
      else if (v.is<int>() || v.is<float>()) setIntKey(k, v.as<int>(), changed);
    }
    sanitizeConfig();
    applyServoPower();
    writePan(sudutPan);  // pastikan tetap dalam batas baru
    writeTilt(sudutTilt);
    if (changed.length()) {
      logMsg("info", "Config diubah: " + changed);
      requestSave();
    }
    statePending = true;
  }

  if (doc["move"].is<JsonObject>()) {
    JsonObject m = doc["move"];
    manualMove(m["pan"].is<int>(), m["pan"] | sudutPan, m["tilt"].is<int>(), m["tilt"] | sudutTilt);
    publishTelemetry();
  }
  if (doc["nudge"].is<JsonObject>()) {
    JsonObject m = doc["nudge"];
    manualMove(true, sudutPan + (int)(m["pan"] | 0), true, sudutTilt + (int)(m["tilt"] | 0));
    publishTelemetry();
  }
  if (doc["home"] | false) {
    manualMove(true, HOME_PAN, true, HOME_TILT);
    publishTelemetry();
  }

  if (doc["reset"] | false) {
    cfg = DEFAULT_CFG;
    long now = uptimeSec();
    for (int i = 0; i < ON_COUNT; i++) onAt[i] = now;
    applyServoPower();
    writePan(sudutPan);
    writeTilt(sudutTilt);
    saveConfigNow();
    logMsg("warn", "Config dikembalikan ke default pabrik");
    statePending = true;
  }

  if (doc["ping"] | false) {
    publishInfo();
    publishHistory();
    statePending = true;
  }

  if (doc["ota"].is<JsonObject>()) {
    const char *url = doc["ota"]["url"] | "";
    if (!cfg.otaEn) {
      publishOta("error", 0, "OTA dinonaktifkan di perangkat");
    } else if (strncmp(url, "http://", 7) != 0 && strncmp(url, "https://", 8) != 0) {
      publishOta("error", 0, "URL firmware tidak valid");
    } else if (pendingOtaUrl.length()) {
      publishOta("error", 0, "OTA lain sedang berjalan");
    } else {
      pendingOtaUrl = url;  // dijalankan di loop(), bukan di callback
    }
  }

  if (doc["restart"] | false) {
    logMsg("warn", "Restart diminta dari dashboard");
    restartAt = millis() + 800;
  }
}

// ---------------------------------------------------------------------
//  Cloud OTA (ESP32 mengunduh file .bin dari URL)
// ---------------------------------------------------------------------
int otaLastPct = -10;

void runCloudOta(const String &url) {
  logMsg("info", "OTA mulai: " + url);
  publishOta("downloading", 0, "Menghubungi server...");
  mqtt.loop();
  otaLastPct = -10;

  httpUpdate.rebootOnUpdate(false);
  httpUpdate.setFollowRedirects(HTTPC_STRICT_FOLLOW_REDIRECTS);
  httpUpdate.onProgress([](int cur, int total) {
    int pct = total > 0 ? (int)((int64_t)cur * 100 / total) : 0;
    if (pct >= otaLastPct + 5 || pct == 100) {
      otaLastPct = pct;
      publishOta("downloading", pct, String("Menulis flash ") + pct + "%");
      mqtt.loop();
    }
  });

  t_httpUpdate_return ret;
  if (url.startsWith("https://")) {
    WiFiClientSecure secure;
    secure.setInsecure();  // tidak memverifikasi sertifikat (cukup untuk prototipe)
    secure.setTimeout(20);
    ret = httpUpdate.update(secure, url);
  } else {
    WiFiClient plain;
    ret = httpUpdate.update(plain, url);
  }

  switch (ret) {
    case HTTP_UPDATE_OK:
      publishOta("success", 100, "Update berhasil, restart...");
      publishStr(tStatus, "offline", true);
      mqtt.loop();
      delay(600);
      ESP.restart();
      break;
    case HTTP_UPDATE_NO_UPDATES:
      publishOta("nochange", 0, "Server tidak mengirim update");
      break;
    case HTTP_UPDATE_FAILED:
    default:
      publishOta("error", 0, String("Gagal: ") + httpUpdate.getLastErrorString());
      logMsg("error", "OTA gagal: " + httpUpdate.getLastErrorString());
      break;
  }
}

// ---------------------------------------------------------------------
//  Web OTA lokal  (http://IP-ESP32/  user: admin, pass: OTA_PASSWORD)
// ---------------------------------------------------------------------
const char PAGE_HTML[] PROGMEM = R"HTML(<!doctype html><html lang="id"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Solar Tracker OTA</title>
<style>body{font-family:system-ui,Segoe UI,Arial;background:#f0f0f0;margin:0;display:grid;place-items:center;min-height:100vh}
.c{background:#fff;border-radius:16px;padding:26px;width:min(420px,92vw);box-shadow:0 8px 24px rgba(0,0,0,.08)}
h1{font-size:20px;margin:0 0 4px}p{color:#777;font-size:13px;margin:0 0 18px}dl{display:grid;grid-template-columns:auto 1fr;gap:6px 12px;font-size:13px}
dt{color:#888}dd{margin:0;text-align:right;font-weight:600}input[type=file]{width:100%;margin:16px 0}
button{width:100%;height:40px;border:0;border-radius:10px;background:#111;color:#fff;font-size:14px;cursor:pointer}
.bar{height:10px;background:#eee;border-radius:10px;overflow:hidden;margin-top:14px}.bar i{display:block;height:100%;width:0;background:#111}
#s{font-size:13px;margin-top:8px;color:#555}</style></head><body><div class="c">
<h1>Solar Tracker &mdash; Web OTA</h1><p>Upload file .bin hasil "Export Compiled Binary".</p>
<dl><dt>Firmware</dt><dd>v%FW%</dd><dt>Device ID</dt><dd>%ID%</dd><dt>IP</dt><dd>%IP%</dd><dt>Uptime</dt><dd>%UP% s</dd><dt>OTA</dt><dd>%OTA%</dd></dl>
<input type="file" id="f" accept=".bin"><button id="b">Upload &amp; Flash</button>
<div class="bar"><i id="p"></i></div><div id="s"></div></div>
<script>
b.onclick=function(){var file=f.files[0];if(!file){s.textContent='Pilih file .bin dulu';return}
var fd=new FormData();fd.append('update',file,file.name);var x=new XMLHttpRequest();
x.upload.onprogress=function(e){if(e.lengthComputable){var v=Math.round(e.loaded/e.total*100);p.style.width=v+'%';s.textContent='Upload '+v+'%'}};
x.onload=function(){s.textContent=x.status==200?'Berhasil! Perangkat restart...':'Gagal: '+x.responseText};
x.onerror=function(){s.textContent='Koneksi terputus'};x.open('POST','/update');x.send(fd);b.disabled=true}
</script></body></html>)HTML";

bool otaAuth() {
  if (!server.authenticate("admin", OTA_PASSWORD)) {
    server.requestAuthentication();
    return false;
  }
  return true;
}

bool webUpdateOk = false;

void setupWebServer() {
  server.on("/", HTTP_GET, []() {
    if (!otaAuth()) return;
    String html = PAGE_HTML;
    html.replace("%FW%", FW_VERSION);
    html.replace("%ID%", DEVICE_ID);
    html.replace("%IP%", WiFi.localIP().toString());
    html.replace("%UP%", String(uptimeSec()));
    html.replace("%OTA%", cfg.otaEn ? "aktif" : "NONAKTIF (aktifkan di dashboard)");
    server.send(200, "text/html", html);
  });

  server.on(
    "/update", HTTP_POST,
    []() {
      if (!otaAuth()) return;
      if (!cfg.otaEn) {
        server.send(403, "text/plain", "OTA dinonaktifkan di dashboard");
        return;
      }
      bool ok = webUpdateOk && !Update.hasError();
      server.sendHeader("Connection", "close");
      server.send(ok ? 200 : 500, "text/plain", ok ? "OK" : String("Update gagal: ") + Update.errorString());
      if (ok) {
        publishOta("success", 100, "Web OTA berhasil, restart...");
        publishStr(tStatus, "offline", true);
        restartAt = millis() + 800;
      }
    },
    []() {
      HTTPUpload &up = server.upload();
      if (!cfg.otaEn) return;
      if (!server.authenticate("admin", OTA_PASSWORD)) return;
      if (up.status == UPLOAD_FILE_START) {
        webUpdateOk = false;
        logMsg("info", "Web OTA mulai: " + up.filename);
        publishOta("downloading", 0, "Web OTA: " + up.filename);
        if (!Update.begin(UPDATE_SIZE_UNKNOWN)) Update.printError(Serial);
      } else if (up.status == UPLOAD_FILE_WRITE) {
        if (Update.write(up.buf, up.currentSize) != up.currentSize) Update.printError(Serial);
      } else if (up.status == UPLOAD_FILE_END) {
        webUpdateOk = Update.end(true);
        if (!webUpdateOk) {
          Update.printError(Serial);
          publishOta("error", 0, String("Web OTA gagal: ") + Update.errorString());
        }
      } else if (up.status == UPLOAD_FILE_ABORTED) {
        Update.abort();
        publishOta("error", 0, "Web OTA dibatalkan");
      }
    });

  server.onNotFound([]() { server.send(404, "text/plain", "Not found"); });
  server.begin();
}

// ---------------------------------------------------------------------
//  ArduinoOTA (upload dari Arduino IDE lewat port jaringan)
// ---------------------------------------------------------------------
void setupArduinoOta() {
  ArduinoOTA.setHostname(OTA_HOSTNAME);
  ArduinoOTA.setPassword(OTA_PASSWORD);
  ArduinoOTA.onStart([]() {
    publishOta("downloading", 0, "ArduinoOTA dari Arduino IDE...");
    mqtt.loop();
  });
  ArduinoOTA.onProgress([](unsigned int cur, unsigned int total) {
    static int last = -10;
    int pct = total ? (int)((uint64_t)cur * 100 / total) : 0;
    if (pct >= last + 10) {
      last = pct;
      publishOta("downloading", pct, String("ArduinoOTA ") + pct + "%");
      mqtt.loop();
    }
  });
  ArduinoOTA.onEnd([]() {
    publishOta("success", 100, "ArduinoOTA selesai, restart...");
    publishStr(tStatus, "offline", true);
    mqtt.loop();
  });
  ArduinoOTA.onError([](ota_error_t e) {
    publishOta("error", 0, String("ArduinoOTA error ") + (int)e);
  });
  ArduinoOTA.begin();
}

// ---------------------------------------------------------------------
//  WiFi & MQTT
// ---------------------------------------------------------------------
void startNetServices() {
  if (netServicesStarted) return;
  netServicesStarted = true;
  setupArduinoOta();  // juga menyalakan mDNS: OTA_HOSTNAME.local
  MDNS.addService("http", "tcp", 80);
  setupWebServer();
  Serial.printf("[NET] Web OTA: http://%s/  atau  http://%s.local/\n", WiFi.localIP().toString().c_str(), OTA_HOSTNAME);
}

void handleWifi() {
  if (WiFi.status() == WL_CONNECTED) {
    startNetServices();
    return;
  }
  if (millis() - tWifiRetry > 10000) {
    tWifiRetry = millis();
    Serial.println("[WIFI] Menyambung ulang...");
    WiFi.disconnect();
    WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  }
}

void handleMqtt() {
  if (WiFi.status() != WL_CONNECTED) return;
  if (mqtt.connected()) {
    mqtt.loop();
    return;
  }
  if (millis() - tMqttRetry < 5000) return;
  tMqttRetry = millis();
  Serial.printf("[MQTT] Menghubungkan ke %s:%d ...\n", MQTT_HOST, MQTT_PORT);
  const char *user = strlen(MQTT_USER) ? MQTT_USER : nullptr;
  const char *pass = strlen(MQTT_PASS) ? MQTT_PASS : nullptr;
  if (mqtt.connect(clientId.c_str(), user, pass, tStatus.c_str(), 1, true, "offline")) {
    Serial.println("[MQTT] Terhubung");
    mqtt.subscribe(tCmd.c_str(), 1);
    publishStr(tStatus, "online", true);
    publishInfo();
    publishState();
    publishHistory();
    publishTelemetry();
    logMsg("info", mqttEverConnected ? "MQTT tersambung kembali" : String("Boot selesai, firmware v") + FW_VERSION + " (" + resetReasonStr() + ")");
    mqttEverConnected = true;
  } else {
    Serial.printf("[MQTT] Gagal, rc=%d (coba lagi 5 dtk)\n", mqtt.state());
  }
}

// ---------------------------------------------------------------------
//  Tracking (logika asli)
// ---------------------------------------------------------------------
void bacaLdr() {
  valAtasKiri = analogRead(ldrAtasKiri);
  valAtasKanan = analogRead(ldrAtasKanan);
  valBawahKiri = analogRead(ldrBawahKiri);
  valBawahKanan = analogRead(ldrBawahKanan);
}

void langkahTracking() {
  if (cfg.ldrEn) bacaLdr();
  if (!cfg.autoMode || !cfg.ldrEn) return;

  // Hitung rata-rata cahaya tiap sisi
  int rataAtas = (valAtasKiri + valAtasKanan) / 2;
  int rataBawah = (valBawahKiri + valBawahKanan) / 2;
  int rataKiri = (valAtasKiri + valBawahKiri) / 2;
  int rataKanan = (valAtasKanan + valBawahKanan) / 2;

  // Gerak Atas-Bawah (Tilt) - terkunci di tiltMin..tiltMax (default 45-90)
  if (cfg.tiltEn && abs(rataAtas - rataBawah) > cfg.tol) {
    int arah = (rataAtas < rataBawah) ? -1 : 1;  // -1 = ke atas (menuju 45), +1 = ke bawah
    if (cfg.invTilt) arah = -arah;
    writeTilt(sudutTilt + arah);
  }

  // Gerak Kiri-Kanan (Pan)
  if (cfg.panEn && abs(rataKiri - rataKanan) > cfg.tol) {
    int arah = (rataKiri < rataKanan) ? -1 : 1;  // -1 = ke kiri, +1 = ke kanan
    if (cfg.invPan) arah = -arah;
    writePan(sudutPan + arah);
  }
}

void bacaDht() {
  if (!cfg.dhtEn) {
    dhtOk = false;
    return;
  }
  float h = dht.readHumidity();
  float t = dht.readTemperature();
  bool ok = !(isnan(h) || isnan(t));
  if (ok) {
    kelembaban = h;
    suhu = t;
  }
  if (ok != dhtOk) {
    if (!ok) logMsg("warn", "DHT11: GAGAL BACA! (Cek kabel D4/VCC/GND)");
  }
  dhtOk = ok;
}

void printSerial() {
  // Format sama dengan sketch asli
  Serial.print("LDR [AK:"); Serial.print(valAtasKiri);
  Serial.print(" | AKn:"); Serial.print(valAtasKanan);
  Serial.print(" | BK:"); Serial.print(valBawahKiri);
  Serial.print(" | BKn:"); Serial.print(valBawahKanan);
  Serial.print("] | Sudut [Pan:"); Serial.print(sudutPan);
  Serial.print(" | Tilt:"); Serial.print(sudutTilt);
  Serial.print("] || ");
  if (!cfg.dhtEn) {
    Serial.print("DHT11: OFF");
  } else if (!dhtOk) {
    Serial.print("DHT11: GAGAL BACA! (Cek kabel D4/VCC/GND)");
  } else {
    Serial.print("Suhu: "); Serial.print(suhu); Serial.print(" C | ");
    Serial.print("Lembab: "); Serial.print(kelembaban); Serial.print(" %");
  }
  Serial.print(" || ");
  Serial.print(cfg.autoMode ? "AUTO" : "MANUAL");
  Serial.print(" | WiFi:"); Serial.print(WiFi.status() == WL_CONNECTED ? WiFi.localIP().toString() : String("-"));
  Serial.print(" | MQTT:"); Serial.println(mqtt.connected() ? "OK" : "-");
}

// =====================================================================
//  SETUP
// =====================================================================
void setup() {
  Serial.begin(115200);
  delay(200);
  Serial.println();
  Serial.printf("=== SOLAR TRACKER v%s (TILT BAWAH DIKUNCI) ===\n", FW_VERSION);

  loadConfig();
  long now = uptimeSec();
  onAt[ON_PAN] = cfg.panEn ? now : -1;
  onAt[ON_TILT] = cfg.tiltEn ? now : -1;
  onAt[ON_AUTO] = cfg.autoMode ? now : -1;
  onAt[ON_DHT] = cfg.dhtEn ? now : -1;
  onAt[ON_LDR] = cfg.ldrEn ? now : -1;
  onAt[ON_OTA] = cfg.otaEn ? now : -1;

  // Mulai sensor DHT11 dan motor servo, posisikan ke titik awal aman
  dht.begin();
  analogReadResolution(12);
  sudutPan = constrain(HOME_PAN, cfg.panMin, cfg.panMax);
  sudutTilt = constrain(HOME_TILT, cfg.tiltMin, cfg.tiltMax);
  applyServoPower();
  resetHistory();

  // Topik MQTT
  tBase = String(TOPIC_BASE) + "/" + DEVICE_ID;
  tStatus = tBase + "/status";
  tTelemetry = tBase + "/telemetry";
  tState = tBase + "/state";
  tInfo = tBase + "/info";
  tHistory = tBase + "/history";
  tOta = tBase + "/ota";
  tLog = tBase + "/log";
  tCmd = tBase + "/cmd";
  char suffix[8];
  snprintf(suffix, sizeof(suffix), "%06llX", (unsigned long long)(ESP.getEfuseMac() & 0xFFFFFF));
  clientId = String(DEVICE_ID) + "-" + suffix;

#if MQTT_USE_TLS
  netClient.setInsecure();
#endif
  mqtt.setServer(MQTT_HOST, MQTT_PORT);
  mqtt.setCallback(onMqttMessage);
  mqtt.setBufferSize(2048);
  mqtt.setKeepAlive(30);
  mqtt.setSocketTimeout(5);

  // WiFi
  WiFi.mode(WIFI_STA);
  WiFi.setHostname(OTA_HOSTNAME);
  WiFi.setAutoReconnect(true);
  WiFi.begin(WIFI_SSID, WIFI_PASSWORD);
  Serial.printf("[WIFI] Menghubungkan ke \"%s\"", WIFI_SSID);
  unsigned long t0 = millis();
  while (WiFi.status() != WL_CONNECTED && millis() - t0 < 15000) {
    delay(250);
    Serial.print(".");
  }
  Serial.println();
  if (WiFi.status() == WL_CONNECTED) {
    Serial.printf("[WIFI] Terhubung, IP: %s, RSSI %d dBm\n", WiFi.localIP().toString().c_str(), WiFi.RSSI());
    startNetServices();
  } else {
    Serial.println("[WIFI] Belum terhubung - tracking tetap jalan, coba lagi di background");
  }
  tWifiRetry = millis();

  // Waktu (untuk rekap per jam)
  configTzTime(TZ_INFO, "pool.ntp.org", "time.google.com", "id.pool.ntp.org");

  Serial.println("=== SOLAR TRACKER SIAP ===");
}

// =====================================================================
//  LOOP (non-blocking)
// =====================================================================
void loop() {
  unsigned long now = millis();

  handleWifi();
  handleMqtt();
  if (netServicesStarted) {
    server.handleClient();
    if (cfg.otaEn) ArduinoOTA.handle();
  }

  // --- A & B. BACA LDR + GERAKKAN SERVO (tiap loopMs, asli 50 ms) ---
  if (now - tTrack >= (unsigned long)cfg.loopMs) {
    tTrack = now;
    langkahTracking();
  }

  // --- C. BACA DHT11 + SERIAL MONITOR (tiap dhtMs, asli 2 detik) ---
  if (now - tDht >= (unsigned long)cfg.dhtMs) {
    tDht = now;
    bacaDht();
    printSerial();
  }

  // --- D. KIRIM KE DASHBOARD ---
  if (now - tTelem >= TELEMETRY_MS) {
    tTelem = now;
    publishTelemetry();
  }
  if (now - tHistSample >= HIST_SAMPLE_MS) {
    tHistSample = now;
    sampleHistory();
  }
  if (now - tHistPub >= HIST_PUBLISH_MS) {
    tHistPub = now;
    publishHistory();
  }
  if (statePending) publishState();
  if (savePending && now - lastSaveRequest > 2000) saveConfigNow();

  // --- E. OTA & RESTART TERJADWAL ---
  if (pendingOtaUrl.length()) {
    String url = pendingOtaUrl;
    runCloudOta(url);
    pendingOtaUrl = "";
  }
  if (restartAt && (long)(now - restartAt) >= 0) {
    if (savePending) saveConfigNow();
    publishStr(tStatus, "offline", true);
    mqtt.loop();
    delay(200);
    ESP.restart();
  }
}
