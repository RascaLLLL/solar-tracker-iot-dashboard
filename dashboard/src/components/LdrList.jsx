import { ArrowUpLeft, ArrowUpRight, ArrowDownLeft, ArrowDownRight } from 'lucide-react';
import { useDevice } from '../context/DeviceContext';
import { LDR_META } from '../lib/protocol';
import { fmtNum, lightPct } from '../lib/format';

const ICONS = [ArrowUpLeft, ArrowUpRight, ArrowDownLeft, ArrowDownRight];

export default function LdrList() {
  const { telemetry, settings, devState } = useDevice();
  const ldr = telemetry?.ldr;

  return (
    <div className="card">
      <div className="card-head">
        <h3 className="card-title">LDR Sensor Readings</h3>
        <span className="tag">{devState.ldrEn ? 'ADC 12-bit' : 'Disabled'}</span>
      </div>
      <div className="list">
        {LDR_META.map((m, i) => {
          const raw = ldr?.[i];
          const pct = lightPct(raw, settings.ldrInverted);
          const Icon = ICONS[i];
          return (
            <div className="list-item" key={m.key}>
              <span className="icon-box">
                <Icon />
              </span>
              <div className="txt">
                <b>{m.name}</b>
                <small>
                  GPIO {m.pin} · {m.label}
                </small>
                <div className="meter">
                  <i style={{ width: `${pct ?? 0}%` }} />
                </div>
              </div>
              <div className="amt">
                {fmtNum(pct)}%<small>raw {raw ?? '--'}</small>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
