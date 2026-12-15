import { useState } from 'react';
import { ChevronUp, ChevronDown, ChevronLeft, ChevronRight, Home, Play } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import Toggle from '../components/Toggle';
import ControlSlider from '../components/ControlSlider';
import LineChart, { Legend } from '../components/LineChart';
import StatusPill from '../components/StatusPill';
import { LDR_META, ldrDeltas } from '../lib/protocol';
import { fmtNum, fmtTime, lightPct } from '../lib/format';

function Gauge({ value, min, max, from, to, cx, cy, r, vb, label, ends }) {
  // from/to: sudut layar (derajat, 0 = kanan, berlawanan jarum jam) untuk nilai 0 dan 180
  const ang = (v) => from + ((to - from) * v) / 180;
  const pt = (v, rr) => {
    const a = (ang(v) * Math.PI) / 180;
    return [cx + rr * Math.cos(a), cy - rr * Math.sin(a)];
  };
  const arc = (v0, v1, rr) => {
    const [x0, y0] = pt(v0, rr);
    const [x1, y1] = pt(v1, rr);
    const sweep = to < from ? 1 : 0;
    return `M${x0},${y0} A${rr},${rr} 0 0 ${sweep} ${x1},${y1}`;
  };
  const has = value != null;
  const v = has ? value : 90;
  const [nx, ny] = pt(v, r - 16);
  const ticks = [0, 45, 90, 135, 180];
  return (
    <div>
      <svg viewBox={vb} className="chart-svg" style={{ height: 160 }} role="img" aria-label={`${label} ${has ? value : '--'} derajat`}>
        <path d={arc(0, 180, r)} stroke="#efefef" strokeWidth="14" fill="none" strokeLinecap="round" />
        <path d={arc(min, max, r)} stroke="#d6d6d6" strokeWidth="14" fill="none" />
        {ticks.map((t) => {
          const [a, b] = pt(t, r + 11);
          const [c, d] = pt(t, r + 16);
          return <line key={t} x1={a} y1={b} x2={c} y2={d} stroke="#bbb" strokeWidth="1.5" />;
        })}
        {ends.map(([t, txt, anchor, dx, dy]) => {
          const [a, b] = pt(t, r + 22);
          return (
            <text key={t} x={a + dx} y={b + dy} textAnchor={anchor}>
              {txt}
            </text>
          );
        })}
        {has && (
          <>
            <line x1={cx} y1={cy} x2={nx} y2={ny} stroke="#111" strokeWidth="3.5" strokeLinecap="round" style={{ transition: 'all .3s' }} />
            <circle cx={nx} cy={ny} r="4" fill="#fff" stroke="#111" strokeWidth="2" style={{ transition: 'all .3s' }} />
          </>
        )}
        <circle cx={cx} cy={cy} r="7" fill="#111" />
      </svg>
      <div className="stat" style={{ textAlign: 'center' }}>
        <b>{has ? `${value}°` : '--°'}</b>
        <div className="sub">
          {label} · aman {min}°–{max}°
        </div>
      </div>
    </div>
  );
}

function Orientation({ pan, tilt, panMin, panMax, tiltMin, tiltMax }) {
  return (
    <div className="grid-2" style={{ gap: 16, alignItems: 'end' }}>
      {/* Pan: 0° kiri -> 180° kanan (setengah lingkaran atas) */}
      <Gauge
        value={pan}
        min={panMin}
        max={panMax}
        from={180}
        to={0}
        cx={120}
        cy={120}
        r={88}
        vb="0 0 240 132"
        label="Pan (kiri–kanan)"
        ends={[
          [0, '0°', 'middle', 0, 14],
          [180, '180°', 'middle', 0, 14],
        ]}
      />
      {/* Tilt: 0° tegak ke atas -> 90° datar -> 180° ke bawah (setengah lingkaran kanan) */}
      <Gauge
        value={tilt}
        min={tiltMin}
        max={tiltMax}
        from={90}
        to={-90}
        cx={30}
        cy={96}
        r={70}
        vb="0 0 140 192"
        label="Tilt (atas–bawah)"
        ends={[
          [0, '0°', 'start', 8, 4],
          [90, '90°', 'start', 0, 4],
          [180, '180°', 'start', 8, 4],
        ]}
      />
    </div>
  );
}

export default function Tracker() {
  const { telemetry, devState, setConfig, send, buffer, settings, online, conn } = useDevice();
  const [step, setStep] = useState(5);
  const ldr = telemetry?.ldr;
  const d = ldrDeltas(ldr);
  const can = online || conn.status === 'demo';

  const nudge = (dp, dt) => send({ nudge: { pan: dp * step, tilt: dt * step } });

  // Keputusan tracking menurut logika sketch
  let panHint = 'Diam (dalam toleransi)';
  let tiltHint = 'Diam (dalam toleransi)';
  if (d) {
    if (Math.abs(d.dPan) > devState.tol) {
      const left = d.kiri < d.kanan;
      panHint = (left !== devState.invPan ? 'Gerak ke KIRI' : 'Gerak ke KANAN') + ' (sudut ' + (left !== devState.invPan ? '−' : '+') + ')';
    }
    if (Math.abs(d.dTilt) > devState.tol) {
      const up = d.atas < d.bawah;
      tiltHint = (up !== devState.invTilt ? 'Gerak ke ATAS' : 'Gerak ke BAWAH') + ' (sudut ' + (up !== devState.invTilt ? '−' : '+') + ')';
    }
  }

  const live = buffer.slice(-120);
  const labels = live.map((b) => fmtTime(b.ts));
  const series = [
    { key: 'pan', label: 'Pan', color: '#111111', unit: '°', values: live.map((b) => b.pan ?? null) },
    { key: 'tilt', label: 'Tilt', color: '#6f9fd6', unit: '°', values: live.map((b) => b.tilt ?? null) },
  ];

  return (
    <>
      <div className="page-head">
        <div>
          <h1 className="page-title">Tracker</h1>
          <p className="page-sub">Pantau orientasi panel & kendalikan servo secara manual.</p>
        </div>
        <StatusPill />
      </div>

      <div className="grid-2">
        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Panel Orientation</h3>
            <span className={`tag ${devState.auto ? 'ok' : 'warn'}`}>{devState.auto ? 'AUTO TRACKING' : 'MANUAL'}</span>
          </div>
          <Orientation
            pan={telemetry?.pan}
            tilt={telemetry?.tilt}
            panMin={devState.panMin}
            panMax={devState.panMax}
            tiltMin={devState.tiltMin}
            tiltMax={devState.tiltMax}
          />
          <p className="muted" style={{ fontSize: 11.5, margin: '12px 0 0' }}>
            Area abu-abu = batas aman. Pan {devState.panMin}°–{devState.panMax}°, Tilt {devState.tiltMin}°–{devState.tiltMax}° (tilt bawah dikunci).
          </p>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Manual Control</h3>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 12 }}>
              Auto
              <Toggle on={devState.auto} label="Auto tracking" onChange={(v) => setConfig({ auto: v })} />
            </div>
          </div>
          <div className="grid-2" style={{ alignItems: 'center', gap: 18 }}>
            <div>
              <div className="joy">
                <span />
                <button disabled={!can || !devState.tiltEn} onClick={() => nudge(0, -1)} aria-label="Tilt ke atas">
                  <ChevronUp />
                </button>
                <span />
                <button disabled={!can || !devState.panEn} onClick={() => nudge(-1, 0)} aria-label="Pan ke kiri">
                  <ChevronLeft />
                </button>
                <button className="center" disabled={!can} onClick={() => send({ home: true })} aria-label="Posisi home" title="Home (pan 90°, tilt 75°)">
                  <Home />
                </button>
                <button disabled={!can || !devState.panEn} onClick={() => nudge(1, 0)} aria-label="Pan ke kanan">
                  <ChevronRight />
                </button>
                <span />
                <button disabled={!can || !devState.tiltEn} onClick={() => nudge(0, 1)} aria-label="Tilt ke bawah">
                  <ChevronDown />
                </button>
                <span />
              </div>
              <div style={{ display: 'flex', justifyContent: 'center', gap: 6, marginTop: 14 }}>
                {[1, 5, 10].map((s) => (
                  <button key={s} className={`btn sm ${step === s ? '' : 'light'}`} onClick={() => setStep(s)}>
                    {s}°
                  </button>
                ))}
              </div>
            </div>
            <div className="stack" style={{ gap: 16 }}>
              <ControlSlider
                variant="big"
                label="Pan"
                min={devState.panMin}
                max={devState.panMax}
                value={telemetry?.pan}
                disabled={!can || !devState.panEn}
                format={(v) => `${v}°`}
                onCommit={(v) => send({ move: { pan: v } })}
              />
              <ControlSlider
                variant="big"
                label="Tilt"
                min={devState.tiltMin}
                max={devState.tiltMax}
                value={telemetry?.tilt}
                disabled={!can || !devState.tiltEn}
                format={(v) => `${v}°`}
                onCommit={(v) => send({ move: { tilt: v } })}
              />
              <button className="btn" disabled={!can || devState.auto} onClick={() => setConfig({ auto: true })}>
                <Play /> Lanjutkan Auto Tracking
              </button>
            </div>
          </div>
          <p className="muted" style={{ fontSize: 11.5, margin: '14px 0 0' }}>
            Menggerakkan servo secara manual otomatis mematikan Auto Tracking.
          </p>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">LDR Light Map</h3>
            <span className="tag">toleransi {devState.tol}</span>
          </div>
          <div className="ldr-cross">
            {LDR_META.map((m, i) => {
              const pct = lightPct(ldr?.[i], settings.ldrInverted);
              const l = pct == null ? 92 : 18 + (pct / 100) * 78; // lightness
              return (
                <div
                  key={m.key}
                  className={`ldr-cell ${pct != null && l < 50 ? 'dark' : ''}`}
                  style={{ background: pct == null ? '#f3f3f3' : `hsl(42, ${pct > 5 ? 95 : 0}%, ${l}%)` }}
                >
                  <b>{fmtNum(pct)}%</b>
                  <small>{m.label}</small>
                  <small>raw {ldr?.[i] ?? '--'}</small>
                </div>
              );
            })}
          </div>
          <dl className="kv" style={{ marginTop: 16 }}>
            <dt>Rata atas / bawah</dt>
            <dd>
              {d ? `${d.atas} / ${d.bawah}` : '--'} <span className="muted">(Δ {d ? d.dTilt : '--'})</span>
            </dd>
            <dt>Rata kiri / kanan</dt>
            <dd>
              {d ? `${d.kiri} / ${d.kanan}` : '--'} <span className="muted">(Δ {d ? d.dPan : '--'})</span>
            </dd>
            <dt>Keputusan tilt</dt>
            <dd>{devState.auto ? tiltHint : 'Manual'}</dd>
            <dt>Keputusan pan</dt>
            <dd>{devState.auto ? panHint : 'Manual'}</dd>
          </dl>
        </div>

        <div className="card">
          <div className="card-head">
            <h3 className="card-title">Servo Movement (2 menit terakhir)</h3>
            <Legend series={series} />
          </div>
          <LineChart series={series} labels={labels} yMin={0} yMax={180} maxLabels={5} area={false} />
        </div>
      </div>
    </>
  );
}
