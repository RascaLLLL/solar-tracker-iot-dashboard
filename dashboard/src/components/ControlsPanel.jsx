import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { MoreVertical } from 'lucide-react';
import Toggle from './Toggle';
import ControlSlider from './ControlSlider';
import { useDevice } from '../context/DeviceContext';

const TABS = ['All', 'Tracker', 'Motor', 'Sensor'];

const TOGGLES = [
  { key: 'auto', label: 'Auto tracking', tab: 'Tracker' },
  { key: 'invPan', label: 'Invert pan', tab: 'Tracker' },
  { key: 'invTilt', label: 'Invert tilt', tab: 'Tracker' },
  { key: 'panEn', label: 'Pan motor', tab: 'Motor' },
  { key: 'tiltEn', label: 'Tilt motor', tab: 'Motor' },
  { key: 'ldrEn', label: 'LDR sensor', tab: 'Sensor' },
  { key: 'dhtEn', label: 'DHT11 sensor', tab: 'Sensor' },
  { key: 'otaEn', label: 'OTA update', tab: 'Sensor' },
];

export default function ControlsPanel() {
  const { devState, telemetry, setConfig, send } = useDevice();
  const [tab, setTab] = useState('All');
  const nav = useNavigate();

  const sliders = [
    { key: 'tol', label: 'Tolerance', min: 0, max: 400, tab: 'Tracker', value: devState.tol, fmt: (v) => v },
    { key: 'loopMs', label: 'Loop delay', min: 10, max: 500, step: 5, tab: 'Tracker', value: devState.loopMs, fmt: (v) => `${v}ms` },
    {
      key: 'pan',
      label: 'Pan angle',
      min: devState.panMin,
      max: devState.panMax,
      tab: 'Motor',
      value: telemetry?.pan,
      fmt: (v) => `${v}°`,
      commit: (v) => send({ move: { pan: v } }),
      disabled: !devState.panEn,
    },
    {
      key: 'tilt',
      label: 'Tilt angle',
      min: devState.tiltMin,
      max: devState.tiltMax,
      tab: 'Motor',
      value: telemetry?.tilt,
      fmt: (v) => `${v}°`,
      commit: (v) => send({ move: { tilt: v } }),
      disabled: !devState.tiltEn,
    },
    { key: 'panMin', label: 'Pan min', min: 0, max: 180, tab: 'Motor', value: devState.panMin, fmt: (v) => `${v}°` },
    { key: 'panMax', label: 'Pan max', min: 0, max: 180, tab: 'Motor', value: devState.panMax, fmt: (v) => `${v}°` },
    { key: 'tiltMin', label: 'Tilt min', min: 0, max: 180, tab: 'Motor', value: devState.tiltMin, fmt: (v) => `${v}°` },
    { key: 'tiltMax', label: 'Tilt max', min: 0, max: 180, tab: 'Motor', value: devState.tiltMax, fmt: (v) => `${v}°` },
    { key: 'dhtMs', label: 'DHT interval', min: 1000, max: 10000, step: 500, tab: 'Sensor', value: devState.dhtMs, fmt: (v) => `${(v / 1000).toFixed(1)}s` },
  ];

  const showT = TOGGLES.filter((t) => tab === 'All' || t.tab === tab);
  const showS = sliders.filter((s) => tab === 'All' || s.tab === tab);

  return (
    <div className="card">
      <div className="card-head">
        <span className="caps">Controls</span>
        <div className="tabs" role="tablist">
          {TABS.map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
              {t}
            </button>
          ))}
        </div>
        <button className="kebab" title="Buka halaman Tracker" aria-label="Buka halaman Tracker" onClick={() => nav('/tracker')}>
          <MoreVertical />
        </button>
      </div>
      <div className="ctl-grid">
        <div className="ctl-col">
          {showT.map((t) => (
            <div className="ctl-row" key={t.key}>
              <label>{t.label}</label>
              <Toggle size="sm" on={!!devState[t.key]} label={t.label} onChange={(v) => setConfig({ [t.key]: v })} />
            </div>
          ))}
        </div>
        <div className="ctl-col">
          {showS.map((s) => (
            <ControlSlider
              key={s.key}
              label={s.label}
              min={s.min}
              max={s.max}
              step={s.step}
              value={s.value}
              disabled={s.disabled}
              format={s.fmt}
              onCommit={s.commit || ((v) => setConfig({ [s.key]: v }))}
            />
          ))}
        </div>
      </div>
    </div>
  );
}
