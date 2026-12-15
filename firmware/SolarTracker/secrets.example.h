// =====================================================================
//  SALIN file ini menjadi "secrets.h" (di folder yang sama), lalu isi.
//  secrets.h sengaja di-.gitignore supaya password WiFi tidak ikut ke GitHub.
// =====================================================================
#pragma once

// ---------- WiFi (ESP32 hanya mendukung 2.4 GHz) ----------
#define WIFI_SSID      "NAMA_WIFI_KAMU"
#define WIFI_PASSWORD  "PASSWORD_WIFI_KAMU"

// ---------- MQTT broker ----------
// Default: broker publik gratis EMQX (tanpa akun). Dashboard memakai
// wss://broker.emqx.io:8084/mqtt -> host yang SAMA, beda port.
#define MQTT_HOST      "broker.emqx.io"
#define MQTT_PORT      1883          // 1883 = TCP biasa, 8883 = TLS
#define MQTT_USE_TLS   0             // 1 jika MQTT_PORT 8883 (mis. HiveMQ Cloud / EMQX Cloud)
#define MQTT_USER      ""            // kosongkan untuk broker publik
#define MQTT_PASS      ""

// Harus SAMA dengan "Topic base" & "Device ID" di halaman Setting dashboard.
// Ganti DEVICE_ID dengan nama unik (broker publik dipakai banyak orang!).
#define TOPIC_BASE     "solartracker"
#define DEVICE_ID      "zhr-solar-01"

// ---------- OTA lokal (Arduino IDE & halaman web http://IP-ESP32/) ----------
#define OTA_HOSTNAME   "solar-tracker"   // -> http://solar-tracker.local/
#define OTA_PASSWORD   "solar12345"      // GANTI! dipakai ArduinoOTA & login web (user: admin)

// ---------- Zona waktu untuk rekap per jam (format POSIX TZ) ----------
// WIB = "WIB-7", WITA = "WITA-8", WIT = "WIT-9"
#define TZ_INFO        "WIB-7"
