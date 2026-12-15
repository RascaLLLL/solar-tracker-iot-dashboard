import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  MoreVertical,
  Thermometer,
  Flame,
  Droplets,
  Leaf,
  Snowflake,
  SunMedium,
  MoveHorizontal,
  MoveVertical,
} from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { dewPoint, fmtNum, heatIndex } from '../lib/format';
import { humAlertValue } from '../lib/settings';
import { ldrDeltas } from '../lib/protocol';

const MIN = 0;
const MAX = 50;
const SPAN = 120; // derajat ke kiri/kanan dari atas

const polar = (cx, cy, r, deg) => {
  const a = (deg * Math.PI) / 180;
  return [cx + r * Math.sin(a), cy - r * Math.cos(a)];
};

function arcPath(cx, cy, r, a0, a1) {
  const [x0, y0] = polar(cx, cy, r, a0);
  const [x1, y1] = polar(cx, cy, r, a1);
  const large = a1 - a0 > 180 ? 1 : 0;
  return `M ${x0} ${y0} A ${r} ${r} 0 ${large} 1 ${x1} ${y1}`;
}

function Dial({ value, label, Icon }) {
  const cx = 130;
  const cy = 130;
  const has = value != null && !Number.isNaN(value);
  const v = has ? Math.max(MIN, Math.min(MAX, value)) : MIN;
  const ang = -SPAN + ((v - MIN) / (MAX - MIN)) * SPAN * 2;
  const ticks = [];
  const N = 40;
  for (let i = 0; i <= N; i++) {
    const a = -SPAN + (i / N) * SPAN * 2;
    const long = i % 5 === 0;
    const [x0, y0] = polar(cx, cy, long ? 108 : 112, a);
    const [x1, y1] = polar(cx, cy, 121, a);
    const lit = has && a <= ang + 0.01;
    ticks.push(
      <line
        key={i}
        x1={x0}
        y1={y0}
        x2={x1}
        y2={y1}
        stroke={lit ? '#7a7a7a' : '#d3d3d3'}
        strokeWidth={long ? 1.6 : 1.1}
        strokeLinecap="round"
      />,
    );
  }
  const [lx, ly] = polar(cx, cy, 128, -SPAN - 6);
  const [rx, ry] = polar(cx, cy, 128, SPAN + 6);

  return (
    <svg className="dial" viewBox="0 0 260 250" role="img" aria-label={`${label} ${has ? value.toFixed(1) : '--'} derajat`}>
      <defs>
        <linearGradient id="knobOuter" x1="0.15" y1="0.1" x2="0.85" y2="0.95">
          <stop offset="0" stopColor="#ffffff" />
          <stop offset="1" stopColor="#cfcfcf" />
        </linearGradient>
        <linearGradient id="knobInner" x1="0.2" y1="0.1" x2="0.8" y2="0.95">
          <stop offset="0" stopColor="#e4e4e4" />
          <stop offset="1" stopColor="#fbfbfb" />
        </linearGradient>
        <filter id="knobShadow" x="-30%" y="-30%" width="160%" height="160%">
          <feDropShadow dx="0" dy="10" stdDeviation="9" floodColor="#000" floodOpacity="0.18" />
        </filter>
        <filter id="innerShadow" x="-20%" y="-20%" width="140%" height="140%">
          <feDropShadow dx="0" dy="2" stdDeviation="2" floodColor="#000" floodOpacity="0.12" />
        </filter>
      </defs>

      {ticks}
      <text x={lx} y={ly + 4} textAnchor="end" fontSize="9" fill="#c4c4c4">
        {MIN}°
      </text>
      <text x={rx} y={ry + 4} textAnchor="start" fontSize="9" fill="#c4c4c4">
        {MAX}°
      </text>

      <circle cx={cx} cy={cy} r="92" fill="url(#knobOuter)" filter="url(#knobShadow)" />
      <circle cx={cx} cy={cy} r="92" fill="none" stroke="#ffffff" strokeWidth="1.5" />
      <path d={arcPath(cx, cy, 81, -SPAN, SPAN)} stroke="#e2e2e2" strokeWidth="6" fill="none" strokeLinecap="round" />
      {has && (
        <path
          d={arcPath(cx, cy, 81, -SPAN, Math.max(-SPAN + 0.5, ang))}
          stroke="#3b3b3b"
          strokeWidth="6"
          fill="none"
          strokeLinecap="round"
          style={{ transition: 'all .6s ease' }}
        />
      )}
      <circle cx={cx} cy={cy} r="70" fill="url(#knobInner)" filter="url(#innerShadow)" />
      <circle cx={cx} cy={cy} r="70" fill="none" stroke="#ffffff" strokeOpacity="0.9" strokeWidth="1" />

      <text x={cx} y={cy - 18} textAnchor="middle" fontSize="11.5" fontWeight="500" letterSpacing="0.5" fill="#8c8c8c">
        {label}
      </text>
      <text x={cx + 1} y={cy + 23} textAnchor="middle" fontSize="38" fontWeight="700" fill="#ffffff">
        {has ? fmtNum(value, value >= 100 || value <= -10 ? 0 : 1).replace(/\.0$/, '') : '--'}
      </text>
      <text x={cx} y={cy + 22} textAnchor="middle" fontSize="38" fontWeight="700" fill="#a9a9a9">
        {has ? fmtNum(value, value >= 100 || value <= -10 ? 0 : 1).replace(/\.0$/, '') : '--'}
      </text>
      <Icon x={cx - 11} y={cy + 34} width={22} height={22} color="#222" strokeWidth={2} />
    </svg>
  );
}

const MODES = [
  { key: 'temp', label: 'Temp', icon: Thermometer },
  { key: 'feels', label: 'Feels', icon: Flame },
  { key: 'dew', label: 'Dew', icon: Droplets },
];

const HUM_OPTS = [
  { v: 'auto', label: 'Auto' },
  { v: 70, label: '70%' },
  { v: 85, label: '85%' },
];

export default function ClimatePanel() {
  const { telemetry, settings, updateSettings, devState, toast } = useDevice();
  const [mode, setMode] = useState('temp');
  const nav = useNavigate();
  const t = telemetry?.t ?? null;
  const h = telemetry?.h ?? null;

  let value = t;
  let label = 'NO DATA';
  let Icon = Leaf;
  if (mode === 'temp' && t != null) {
    if (t < 22) {
      label = 'COOL';
      Icon = Snowflake;
    } else if (t < 28) {
      label = 'COMFORT';
      Icon = Leaf;
    } else if (t < 33) {
      label = 'WARM';
      Icon = SunMedium;
    } else {
      label = 'HOT';
      Icon = Flame;
    }
  } else if (mode === 'feels') {
    value = heatIndex(t, h);
    label = 'FEELS LIKE';
    Icon = Flame;
  } else if (mode === 'dew') {
    value = dewPoint(t, h);
    label = 'DEW POINT';
    Icon = Droplets;
  }
  if (value == null) label = devState.dhtEn ? 'NO DATA' : 'DHT OFF';

  const humLim = humAlertValue(settings.humAlert);
  const hp = h == null ? 0 : Math.max(0, Math.min(100, h));

  // Kualitas tracking: selisih sisi LDR dibanding toleransi
  const d = ldrDeltas(telemetry?.ldr);
  const tol = devState.tol || 1;
  const judge = (delta, angle, min, max) => {
    if (delta == null) return '--';
    if (Math.abs(delta) <= tol) return 'Aligned';
    if (angle != null && (angle <= min || angle >= max)) return 'At limit';
    return devState.auto ? 'Adjusting' : 'Off-target';
  };
  const panStatus = judge(d?.dPan, telemetry?.pan, devState.panMin, devState.panMax);
  const tiltStatus = judge(d?.dTilt, telemetry?.tilt, devState.tiltMin, devState.tiltMax);
  let quality = '--';
  if (d) {
    const worst = Math.max(Math.abs(d.dPan), Math.abs(d.dTilt));
    quality = worst <= tol ? 'Good' : worst <= tol * 3 ? 'Fair' : 'Poor';
  }

  return (
    <aside className="side-panel">
      <div className="sp-a">
        <div className="head">
          <h2>Temperature</h2>
          <button className="icon-btn" title="Lihat riwayat" aria-label="Lihat riwayat suhu" onClick={() => nav('/history')}>
            <MoreVertical style={{ width: 18, height: 18, color: '#111' }} />
          </button>
        </div>
        <div className="dial-wrap">
          <Dial value={value} label={label} Icon={Icon} />
        </div>
        <div className="mode-row">
          {MODES.map((m) => (
            <button key={m.key} className={`mode-btn ${mode === m.key ? 'active' : ''}`} onClick={() => setMode(m.key)} aria-pressed={mode === m.key}>
              <m.icon />
              <span>{m.label}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="sp-b">
        <div className="side-row">
          <h3>Humidity</h3>
          <b>{h != null ? `${Math.round(h)}%` : '--%'}</b>
        </div>
        <div className="hum-bar" role="meter" aria-valuemin={0} aria-valuemax={100} aria-valuenow={h ?? 0} aria-label="Kelembapan">
          <div className="fill" style={{ width: `${hp}%` }} />
          <div className="mark" style={{ left: `${humLim}%` }} title={`Batas alert ${humLim}%`} />
          <div className="knob" style={{ left: `${Math.max(3, Math.min(97, hp))}%` }} />
        </div>
        <div className="chip-row">
          {HUM_OPTS.map((o) => (
            <button
              key={o.v}
              className={`chip ${settings.humAlert === o.v ? 'active' : ''}`}
              onClick={() => {
                updateSettings({ humAlert: o.v });
                toast(`Batas alert kelembapan: ${humAlertValue(o.v)}%`, 'success');
              }}
            >
              {o.label}
            </button>
          ))}
        </div>
        <div className="chip-cap">Batas notifikasi kelembapan (Auto = 80%)</div>

        <div className="side-row">
          <h3>Tracking</h3>
          <b>{quality}</b>
        </div>
        <div className="aq-grid">
          <div className="aq">
            <div className="r1">
              <MoveHorizontal />
              <b>{panStatus}</b>
            </div>
            <div className="r2">
              <span>Pan Δ</span>
              <strong>
                {d ? Math.abs(d.dPan) : '--'}
                <small>adc</small>
              </strong>
            </div>
          </div>
          <div className="aq">
            <div className="r1">
              <MoveVertical />
              <b>{tiltStatus}</b>
            </div>
            <div className="r2">
              <span>Tilt Δ</span>
              <strong>
                {d ? Math.abs(d.dTilt) : '--'}
                <small>adc</small>
              </strong>
            </div>
          </div>
        </div>
      </div>
    </aside>
  );
}
