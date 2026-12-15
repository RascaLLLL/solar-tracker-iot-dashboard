import { useMemo, useState } from 'react';
import { ChevronDown, SunMedium, Thermometer } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { avg, fmtDuration, fmtNum, lightPct } from '../lib/format';

/** Ambil 12 jam terakhir dari history perangkat (berakhir di jam sekarang). */
export function lastHours(history, n, pick) {
  if (!history) return [];
  const cur = history.cur ?? new Date().getHours();
  const out = [];
  for (let i = n - 1; i >= 0; i--) {
    const h = (cur - i + 24) % 24;
    const label = history.clock === false ? (i === 0 ? 'now' : `-${i}h`) : `${String(h).padStart(2, '0')}:00`;
    out.push({ label, value: pick(h) });
  }
  return out;
}

export default function UsageChart() {
  const { history, buffer, settings, uptime } = useDevice();
  const [metric, setMetric] = useState('light'); // light | temp
  const [range, setRange] = useState('today'); // today | live
  const [hover, setHover] = useState(null);

  const toLight = (raw) => (raw == null ? null : lightPct(raw, settings.ldrInverted));

  const data = useMemo(() => {
    if (range === 'today') {
      return lastHours(history, 12, (h) =>
        metric === 'light' ? toLight(history.light?.[h]) : history.t?.[h] ?? null,
      );
    }
    // Live: 12 bar, masing-masing rata-rata 10 detik terakhir
    const out = [];
    const nowTs = Date.now();
    for (let i = 11; i >= 0; i--) {
      const from = nowTs - (i + 1) * 10000;
      const to = nowTs - i * 10000;
      const seg = buffer.filter((b) => b.ts > from && b.ts <= to);
      const v =
        metric === 'light'
          ? avg(seg.map((b) => (b.ldr ? avg(b.ldr.map(toLight)) : null)))
          : avg(seg.map((b) => b.t));
      out.push({ label: i === 0 ? 'now' : `-${i * 10}s`, value: v });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [range, metric, history, buffer, settings.ldrInverted]);

  const vals = data.map((d) => d.value).filter((v) => v != null);
  const max = metric === 'light' ? 100 : Math.max(40, ...vals.map((v) => Math.ceil(v / 5) * 5));
  const unit = metric === 'light' ? '%' : '°C';

  // Ringkasan di atas grafik
  let totalA;
  let totalB;
  if (metric === 'light') {
    const dayVals = history?.light ? history.light.filter((v) => v != null).map(toLight) : [];
    totalA = { label: range === 'today' ? 'Avg light today' : 'Avg light 2 min', value: `${fmtNum(avg(range === 'today' ? dayVals : vals), 1)}%` };
    totalB = { label: 'Uptime', value: fmtDuration(uptime) };
  } else {
    const dayT = history?.t ? history.t.filter((v) => v != null) : [];
    const src = range === 'today' ? dayT : vals;
    totalA = { label: 'Avg temperature', value: `${fmtNum(avg(src), 1)}°C` };
    totalB = { label: 'Peak', value: src.length ? `${fmtNum(Math.max(...src), 1)}°C` : '--' };
  }

  const lastIdx = (() => {
    for (let i = data.length - 1; i >= 0; i--) if (data[i].value != null) return i;
    return data.length - 1;
  })();
  const active = hover ?? lastIdx;

  return (
    <div className="card">
      <div className="card-head">
        <h3 className="card-title">{metric === 'light' ? 'Light Intensity' : 'Temperature Trend'}</h3>
        <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <button
            className={`icon-sq ${metric === 'light' ? '' : 'ghost'}`}
            title="Intensitas cahaya"
            aria-label="Tampilkan intensitas cahaya"
            onClick={() => setMetric('light')}
          >
            <SunMedium />
          </button>
          <button
            className={`icon-sq ${metric === 'temp' ? '' : 'ghost'}`}
            title="Suhu"
            aria-label="Tampilkan suhu"
            onClick={() => setMetric('temp')}
          >
            <Thermometer />
          </button>
          <label className="select-pill">
            <select value={range} onChange={(e) => setRange(e.target.value)} aria-label="Rentang waktu">
              <option value="today">Today</option>
              <option value="live">Live</option>
            </select>
            <ChevronDown />
          </label>
        </div>
      </div>

      <div className="totals">
        <div>
          <small>{totalA.label}</small>
          <b>{totalA.value}</b>
        </div>
        <div>
          <small>{totalB.label}</small>
          <b>{totalB.value}</b>
        </div>
      </div>

      <div className="bars" onMouseLeave={() => setHover(null)}>
        {data.length === 0
          ? Array.from({ length: 12 }).map((_, i) => <div key={i} className="bar empty" style={{ height: '8%' }} />)
          : data.map((d, i) => {
              const h = d.value == null ? 8 : Math.max(4, Math.min(100, (d.value / max) * 100));
              const isHl = i === active && d.value != null;
              return (
                <div
                  key={i}
                  className={`bar ${d.value == null ? 'empty' : ''} ${isHl ? 'hl' : ''}`}
                  style={{ height: `${h}%` }}
                  onMouseEnter={() => setHover(i)}
                  onClick={() => setHover(i)}
                  title={`${d.label}: ${d.value == null ? 'tidak ada data' : fmtNum(d.value, 1) + unit}`}
                >
                  {isHl && <span className="tip">{fmtNum(d.value, metric === 'light' ? 0 : 1)}{unit}</span>}
                </div>
              );
            })}
      </div>
      <div className="bar-labels">
        {(data.length ? data : Array.from({ length: 12 }, () => ({ label: '--' }))).map((d, i) => (
          <span key={i}>{d.label}</span>
        ))}
      </div>
    </div>
  );
}
