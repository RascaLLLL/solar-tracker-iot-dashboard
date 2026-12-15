import { useEffect, useRef, useState } from 'react';

/**
 * Slider yang menampilkan nilai lokal saat digeser dan baru mengirim
 * perintah (onCommit) setelah user berhenti menggeser ~250 ms.
 */
export default function ControlSlider({
  label,
  value,
  min,
  max,
  step = 1,
  onCommit,
  format = (v) => v,
  disabled,
  variant = 'mini',
}) {
  const [local, setLocal] = useState(value ?? min);
  const dragging = useRef(false);
  const timer = useRef(null);

  useEffect(() => {
    if (!dragging.current && value != null) setLocal(value);
  }, [value]);

  useEffect(() => () => clearTimeout(timer.current), []);

  const commit = (v) => {
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      dragging.current = false;
      if (v !== value) onCommit?.(v);
    }, 250);
  };

  const pct = ((local - min) / (max - min || 1)) * 100;
  const input = (
    <input
      type="range"
      className={variant === 'big' ? 'big-range' : 'mini-range'}
      min={min}
      max={max}
      step={step}
      value={local}
      disabled={disabled}
      aria-label={label}
      style={{ '--p': `${pct}%` }}
      onChange={(e) => {
        dragging.current = true;
        const v = Number(e.target.value);
        setLocal(v);
        commit(v);
      }}
    />
  );

  if (variant === 'big') {
    return (
      <div>
        <div className="range-head">
          <span>{label}</span>
          <b>{format(local)}</b>
        </div>
        {input}
        <div className="range-foot">
          <span>{format(min)}</span>
          <span>{format(max)}</span>
        </div>
      </div>
    );
  }

  return (
    <div className="ctl-row slider">
      <label title={label}>{label}</label>
      {input}
      <span className="num">{format(local)}</span>
    </div>
  );
}
