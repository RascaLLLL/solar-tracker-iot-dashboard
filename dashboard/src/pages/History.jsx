import { FileDown } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import LineChart, { Legend } from '../components/LineChart';
import StatusPill from '../components/StatusPill';
import { lastHours } from '../components/UsageChart';
import { avg, fmtNum, fmtTime, lightPct } from '../lib/format';

function download(filename, text) {
  const blob = new Blob([text], { type: 'text/csv;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function History() {
  const { history, buffer, settings } = useDevice();
  const toL = (raw) => (raw == null ? null : lightPct(raw, settings.ldrInverted));

  const hours = lastHours(history, 24, (h) => h);
  const labels = hours.map((x) => x.label);
  const light24 = hours.map((x) => (history ? toL(history.light?.[x.value]) : null));
  const t24 = hours.map((x) => (history ? history.t?.[x.value] ?? null : null));
  const h24 = hours.map((x) => (history ? history.h?.[x.value] ?? null : null));

  const lightVals = light24.filter((v) => v != null);
  const tVals = t24.filter((v) => v != null);
  const hVals = h24.filter((v) => v != null);

  const live = buffer;
  const liveLabels = live.map((b) => fmtTime(b.ts));
  const liveSeries = [
    { key: 'light', label: 'Cahaya', color: '#e0a21b', unit: '%', values: live.map((b) => (b.ldr ? avg(b.ldr.map(toL)) : null)) },
    { key: 'temp', label: 'Suhu', color: '#111111', unit: '°C', axis: 'right', values: live.map((b) => b.t ?? null) },
  ];

  const s24Light = [{ key: 'l24', label: 'Cahaya rata-rata', color: '#e0a21b', unit: '%', values: light24 }];
  const s24Climate = [
    { key: 't24', label: 'Suhu', color: '#111111', unit: '°C', values: t24 },
    { key: 'h24', label: 'Kelembapan', color: '#6f9fd6', unit: '%', axis: 'right', values: h24 },
  ];

  const exportCsv = () => {
    const rows = [['jam', 'cahaya_pct', 'suhu_c', 'kelembapan_pct']];
    hours.forEach((x, i) => rows.push([x.label, fmtNum(light24[i], 1, ''), t24[i] ?? '', h24[i] ?? '']));
    rows.push([]);
    rows.push(['waktu', 'ldr_tl', 'ldr_tr', 'ldr_bl', 'ldr_br', 'pan', 'tilt', 'suhu_c', 'kelembapan_pct']);
    live.forEach((b) =>
      rows.push([new Date(b.ts).toISOString(), ...(b.ldr || ['', '', '', '']), b.pan ?? '', b.tilt ?? '', b.t ?? '', b.h ?? '']),
    );
    download(`solar-tracker-${settings.deviceId}-${new Date().toISOString().slice(0, 10)}.csv`, rows.map((r) => r.join(',')).join('\n'));
  };

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">History</h1>
          <p className="page-sub">
            Rekap per jam disimpan di ESP32 (24 jam terakhir{history?.clock === false ? ', jam relatif karena NTP belum sinkron' : ''}).
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <StatusPill />
          <button className="btn light" onClick={exportCsv} disabled={!history && !buffer.length}>
            <FileDown /> Export CSV
          </button>
        </div>
      </div>

      <div className="grid-4" style={{ marginBottom: 22 }}>
        <div className="card stat">
          <small>Rata-rata cahaya (24j)</small>
          <b>
            {fmtNum(avg(lightVals), 1)}
            <small>%</small>
          </b>
          <div className="sub">Puncak {lightVals.length ? fmtNum(Math.max(...lightVals), 0) : '--'}%</div>
        </div>
        <div className="card stat">
          <small>Suhu rata-rata</small>
          <b>
            {fmtNum(avg(tVals), 1)}
            <small>°C</small>
          </b>
          <div className="sub">
            Min {tVals.length ? fmtNum(Math.min(...tVals), 1) : '--'} · Maks {tVals.length ? fmtNum(Math.max(...tVals), 1) : '--'}
          </div>
        </div>
        <div className="card stat">
          <small>Kelembapan rata-rata</small>
          <b>
            {fmtNum(avg(hVals), 0)}
            <small>%</small>
          </b>
          <div className="sub">
            Min {hVals.length ? Math.min(...hVals) : '--'} · Maks {hVals.length ? Math.max(...hVals) : '--'}
          </div>
        </div>
        <div className="card stat">
          <small>Sampel live (sesi ini)</small>
          <b>{buffer.length}</b>
          <div className="sub">Maks 300 sampel (5 menit)</div>
        </div>
      </div>

      <div className="stack">
        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Live — cahaya & suhu</h3>
            <Legend series={liveSeries} />
          </div>
          <LineChart series={liveSeries} labels={liveLabels} yMin={0} yMax={100} maxLabels={6} />
        </div>
        <div className="grid-2">
          <div className="card">
            <div className="card-head">
              <h3 className="card-title">Intensitas cahaya per jam</h3>
              <Legend series={s24Light} />
            </div>
            <LineChart series={s24Light} labels={labels} yMin={0} yMax={100} maxLabels={6} />
          </div>
          <div className="card">
            <div className="card-head">
              <h3 className="card-title">Suhu & kelembapan per jam</h3>
              <Legend series={s24Climate} />
            </div>
            <LineChart series={s24Climate} labels={labels} yMinR={0} yMaxR={100} maxLabels={6} />
          </div>
        </div>
      </div>
    </>
  );
}
