import { useDevice } from '../context/DeviceContext';

const WIRING = [
  ['DHT11', 'DATA', 'GPIO 4', 'VCC 3.3V, GND'],
  ['Servo Pan (kiri-kanan)', 'Signal', 'GPIO 26', 'VCC 5V eksternal, GND bersama'],
  ['Servo Tilt (atas-bawah)', 'Signal', 'GPIO 13', 'VCC 5V eksternal, GND bersama'],
  ['LDR Atas Kiri', 'AO', 'GPIO 32', 'VCC 3.3V, GND'],
  ['LDR Atas Kanan', 'AO', 'GPIO 33', 'VCC 3.3V, GND'],
  ['LDR Bawah Kiri', 'AO', 'GPIO 34', 'VCC 3.3V, GND'],
  ['LDR Bawah Kanan', 'AO', 'GPIO 35', 'VCC 3.3V, GND'],
];

const FAQ = [
  [
    'Dashboard “Menunggu data dari perangkat” terus?',
    'Cek Serial Monitor (115200). Pastikan WiFi tersambung, MQTT “connected”, dan DEVICE_ID + TOPIC_BASE di secrets.h sama persis dengan halaman Setting.',
  ],
  ['Broker error / gagal konek?', 'Dashboard di Vercel (HTTPS) wajib memakai wss://. Default: wss://broker.emqx.io:8084/mqtt. ESP32 memakai TCP 1883 ke host yang sama.'],
  ['Servo bergetar terus?', 'Naikkan Tolerance di panel Controls (mis. 60–100) atau tambah Loop delay. Pastikan servo diberi catu 5V terpisah dengan GND bersama.'],
  ['Arah gerak terbalik?', 'Aktifkan “Invert pan” / “Invert tilt” di panel Controls. Tidak perlu upload ulang firmware.'],
  ['Persen cahaya terbalik (gelap = 100%)?', 'Matikan opsi “LDR: nilai kecil = terang” di halaman Setting.'],
  ['DHT11 GAGAL BACA?', 'Cek kabel DATA ke GPIO 4, VCC & GND. Modul DHT11 3 pin sudah punya resistor pull-up; sensor 4 pin butuh resistor 10k DATA→VCC.'],
  ['OTA gagal “HTTP error”?', 'URL harus bisa diakses publik (Vercel/GitHub). ESP32 tidak bisa mengunduh dari localhost. Cek ukuran .bin tidak melebihi ruang OTA kosong.'],
  ['Data history kosong setelah restart?', 'History per jam disimpan di RAM ESP32, jadi hilang saat restart dan terisi lagi otomatis.'],
];

export default function Support() {
  const { topics } = useDevice();
  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Support</h1>
          <p className="page-sub">Wiring, alur data, dan pemecahan masalah.</p>
        </div>
      </div>

      <div className="grid-2">
        <div className="card span-2">
          <div className="card-head">
            <h3 className="card-title">Wiring ESP32</h3>
            <span className="tag">sesuai sketch asli</span>
          </div>
          <div style={{ overflowX: 'auto' }}>
            <table className="table">
              <thead>
                <tr>
                  <th>Komponen</th>
                  <th>Pin modul</th>
                  <th>Pin ESP32</th>
                  <th>Catu daya</th>
                </tr>
              </thead>
              <tbody>
                {WIRING.map((r) => (
                  <tr key={r[0]}>
                    {r.map((c, i) => (
                      <td key={i} style={i === 2 ? { fontWeight: 600 } : undefined}>
                        {c}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Cara kerja</h3>
          </div>
          <ol className="steps">
            <li>ESP32 membaca 4 LDR & DHT11, menggerakkan servo persis seperti sketch asli (toleransi 50, tilt 45–90°, pan 10–170°).</li>
            <li>ESP32 mengirim data ke broker MQTT tiap 1 detik (topik telemetry).</li>
            <li>Dashboard (React, di Vercel) terhubung ke broker yang sama lewat WebSocket Secure dan menampilkan datanya.</li>
            <li>Toggle/slider di dashboard dikirim sebagai perintah JSON ke topik cmd, lalu disimpan ESP32 di flash (NVS).</li>
            <li>OTA: dashboard mengirim URL file .bin, ESP32 mengunduh lalu restart dengan firmware baru.</li>
          </ol>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Topik MQTT</h3>
          </div>
          <dl className="kv" style={{ fontSize: 11.5 }}>
            {[
              ['telemetry', 'ESP32 → data sensor tiap 1 dtk'],
              ['state', 'ESP32 → config (retained)'],
              ['info', 'ESP32 → info firmware (retained)'],
              ['history', 'ESP32 → rekap 24 jam (retained)'],
              ['status', 'online / offline (LWT)'],
              ['ota', 'ESP32 → progres OTA'],
              ['log', 'ESP32 → log kejadian'],
              ['cmd', 'Dashboard → perintah'],
              ['presets', 'Dashboard → preset (retained)'],
            ].map(([k, v]) => (
              <div key={k} style={{ display: 'contents' }}>
                <dt>
                  <span className="code">{topics[k]}</span>
                </dt>
                <dd style={{ fontWeight: 400, color: '#555', wordBreak: 'normal' }}>{v}</dd>
              </div>
            ))}
          </dl>
        </div>

        <div className="card span-2">
          <div className="card-head">
            <h3 className="card-title">FAQ & troubleshooting</h3>
          </div>
          <div className="grid-2" style={{ gap: 18 }}>
            {FAQ.map(([q, a]) => (
              <div key={q}>
                <b style={{ fontSize: 13 }}>{q}</b>
                <p style={{ fontSize: 12.5, color: '#555', margin: '5px 0 0', lineHeight: 1.55 }}>{a}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
