import { MoveHorizontal, MoveVertical, SunMedium, ScanLine, Thermometer, Wifi } from 'lucide-react';
import Toggle from './Toggle';
import { useDevice } from '../context/DeviceContext';
import { avg, fmtDuration, fmtNum, lightPct } from '../lib/format';

export default function DeviceCards() {
  const { telemetry, devState, uptime, online, settings, setConfig } = useDevice();
  const tm = telemetry || {};
  const light = tm.ldr ? avg(tm.ldr.map((v) => lightPct(v, settings.ldrInverted))) : null;

  const cards = [
    { key: 'panEn', onKey: 'pan', name: 'Pan Servo', icon: MoveHorizontal, value: tm.pan != null ? `${tm.pan}°` : '--°' },
    { key: 'tiltEn', onKey: 'tilt', name: 'Tilt Servo', icon: MoveVertical, value: tm.tilt != null ? `${tm.tilt}°` : '--°' },
    { key: 'auto', onKey: 'auto', name: 'Auto Tracking', icon: SunMedium, value: devState.auto ? 'Auto' : 'Manual' },
    { key: 'ldrEn', onKey: 'ldr', name: 'LDR Array', icon: ScanLine, value: `${fmtNum(light)}%` },
    { key: 'dhtEn', onKey: 'dht', name: 'DHT11 Sensor', icon: Thermometer, value: `${fmtNum(tm.t, 1)}°C` },
    { key: 'otaEn', onKey: 'ota', name: 'WiFi & OTA', icon: Wifi, value: tm.rssi != null ? `${tm.rssi}dBm` : '--dBm' },
  ];

  return (
    <div className="devices">
      {cards.map((c) => {
        const enabled = !!devState[c.key];
        const since = devState.on?.[c.onKey];
        let sub;
        if (!online) sub = 'Device offline';
        else if (!enabled) sub = c.key === 'auto' ? 'Manual control' : 'Turned off';
        else if (since != null && uptime != null) sub = `Active for ${fmtDuration(uptime - since)}`;
        else sub = 'Active';
        const Icon = c.icon;
        return (
          <div className="cell" key={c.key}>
            <div className={`dev-card ${enabled && online ? '' : 'off'}`}>
              <div className="top">
                <span className="ico">
                  <Icon />
                </span>
                <Toggle on={enabled} label={`${c.name} on/off`} onChange={(v) => setConfig({ [c.key]: v })} />
              </div>
              <div className="bottom">
                <div style={{ minWidth: 0 }}>
                  <h3>{c.name}</h3>
                  <p>{sub}</p>
                </div>
                <div className="val">
                  <i />
                  <span>{c.value}</span>
                </div>
              </div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
