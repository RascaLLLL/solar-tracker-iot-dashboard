import { useLayoutEffect, useMemo, useRef, useState } from 'react';

/**
 * Grafik garis SVG ringan.
 * series: [{ key, label, color, values: (number|null)[], unit, axis: 'left'|'right' }]
 * labels: string[] (panjang sama dengan values)
 */
export default function LineChart({ series, labels, height = 210, yMin, yMax, yMinR, yMaxR, maxLabels = 8, area = true }) {
  const wrapRef = useRef(null);
  const [W, setW] = useState(640);
  useLayoutEffect(() => {
    const el = wrapRef.current;
    if (!el) return undefined;
    const update = () => setW(Math.max(240, Math.round(el.clientWidth)));
    update();
    const ro = new ResizeObserver(update);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const H = height;
  const P = { l: 36, r: series.some((s) => s.axis === 'right') ? 36 : 12, t: 12, b: 24 };
  const iw = W - P.l - P.r;
  const ih = H - P.t - P.b;
  const n = labels.length;
  const [hover, setHover] = useState(null);

  const range = (axis, lo, hi) => {
    const vals = series.filter((s) => (s.axis || 'left') === axis).flatMap((s) => s.values.filter((v) => v != null));
    if (!vals.length) return [lo ?? 0, hi ?? 100];
    let a = lo ?? Math.min(...vals);
    let b = hi ?? Math.max(...vals);
    if (a === b) {
      a -= 1;
      b += 1;
    }
    const pad = (b - a) * 0.12;
    return [lo ?? Math.floor(a - pad), hi ?? Math.ceil(b + pad)];
  };
  const [l0, l1] = useMemo(() => range('left', yMin, yMax), [series, yMin, yMax]); // eslint-disable-line
  const [r0, r1] = useMemo(() => range('right', yMinR, yMaxR), [series, yMinR, yMaxR]); // eslint-disable-line

  const x = (i) => P.l + (n <= 1 ? iw / 2 : (i / (n - 1)) * iw);
  const y = (v, axis) => {
    const [a, b] = axis === 'right' ? [r0, r1] : [l0, l1];
    return P.t + ih - ((v - a) / (b - a || 1)) * ih;
  };

  const paths = series.map((s) => {
    let d = '';
    let pen = false;
    const segs = [];
    let cur = [];
    s.values.forEach((v, i) => {
      if (v == null) {
        pen = false;
        if (cur.length) segs.push(cur);
        cur = [];
        return;
      }
      const px = x(i);
      const py = y(v, s.axis);
      d += `${pen ? 'L' : 'M'}${px.toFixed(1)},${py.toFixed(1)} `;
      cur.push([px, py]);
      pen = true;
    });
    if (cur.length) segs.push(cur);
    const areas = segs
      .filter((sg) => sg.length > 1)
      .map((sg) => `M${sg[0][0]},${P.t + ih} ` + sg.map(([a, b]) => `L${a},${b}`).join(' ') + ` L${sg[sg.length - 1][0]},${P.t + ih} Z`);
    return { ...s, d, areas };
  });

  const gridY = 4;
  const step = Math.max(1, Math.ceil(n / Math.max(2, Math.min(maxLabels, Math.floor(W / 80)))));
  const hasData = series.some((s) => s.values.some((v) => v != null));

  const onMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    const px = ((e.clientX - rect.left) / rect.width) * W;
    const i = Math.round(((px - P.l) / iw) * (n - 1));
    setHover(i >= 0 && i < n ? i : null);
  };

  return (
    <div ref={wrapRef} style={{ position: 'relative' }}>
      <svg className="chart-svg" viewBox={`0 0 ${W} ${H}`} onMouseMove={onMove} onMouseLeave={() => setHover(null)}>
        <defs>
          {series.map((s) => (
            <linearGradient key={s.key} id={`lg-${s.key}`} x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor={s.color} stopOpacity="0.18" />
              <stop offset="1" stopColor={s.color} stopOpacity="0" />
            </linearGradient>
          ))}
        </defs>
        {Array.from({ length: gridY + 1 }).map((_, i) => {
          const yy = P.t + (i / gridY) * ih;
          const lv = l1 - (i / gridY) * (l1 - l0);
          const rv = r1 - (i / gridY) * (r1 - r0);
          return (
            <g key={i}>
              <line x1={P.l} x2={W - P.r} y1={yy} y2={yy} stroke="#eee" />
              <text x={P.l - 6} y={yy + 3} textAnchor="end">
                {Math.round(lv)}
              </text>
              {P.r > 20 && (
                <text x={W - P.r + 6} y={yy + 3} textAnchor="start">
                  {Math.round(rv)}
                </text>
              )}
            </g>
          );
        })}
        {labels.map((lb, i) =>
          i % step === 0 || i === n - 1 ? (
            <text key={i} x={x(i)} y={H - 6} textAnchor="middle">
              {lb}
            </text>
          ) : null,
        )}
        {area && paths.map((p) => p.areas.map((a, k) => <path key={p.key + k} d={a} fill={`url(#lg-${p.key})`} />))}
        {paths.map((p) => (
          <path key={p.key} d={p.d} fill="none" stroke={p.color} strokeWidth="2" strokeLinejoin="round" strokeLinecap="round" />
        ))}
        {hover != null && (
          <g>
            <line x1={x(hover)} x2={x(hover)} y1={P.t} y2={P.t + ih} stroke="#111" strokeOpacity="0.25" strokeDasharray="3 3" />
            {series.map((s) =>
              s.values[hover] != null ? <circle key={s.key} cx={x(hover)} cy={y(s.values[hover], s.axis)} r="4" fill="#fff" stroke={s.color} strokeWidth="2" /> : null,
            )}
          </g>
        )}
        {!hasData && (
          <text x={W / 2} y={H / 2} textAnchor="middle" style={{ fontSize: 13 }}>
            Belum ada data
          </text>
        )}
      </svg>
      {hover != null && hasData && (
        <div
          style={{
            position: 'absolute',
            top: 4,
            left: `${(x(hover) / W) * 100}%`,
            transform: `translateX(${x(hover) > W * 0.7 ? '-105%' : '8px'})`,
            background: '#111',
            color: '#fff',
            borderRadius: 8,
            padding: '6px 9px',
            fontSize: 11,
            pointerEvents: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          <div style={{ opacity: 0.7, marginBottom: 2 }}>{labels[hover]}</div>
          {series.map((s) => (
            <div key={s.key}>
              <span style={{ display: 'inline-block', width: 8, height: 8, borderRadius: 4, background: s.color, marginRight: 6 }} />
              {s.label}: <b>{s.values[hover] == null ? '--' : `${Number(s.values[hover]).toFixed(1)}${s.unit || ''}`}</b>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function Legend({ series }) {
  return (
    <div className="legend">
      {series.map((s) => (
        <span key={s.key}>
          <i style={{ background: s.color }} />
          {s.label}
        </span>
      ))}
    </div>
  );
}
