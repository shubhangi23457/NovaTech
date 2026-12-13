import { useId, useState } from 'react';
import { formatCurrency } from '../utils/formatCurrency.js';
import { formatDate } from '../utils/formatDate.js';

/**
 * Interactive SVG price-history chart. Only plots real recorded checkpoints.
 */
export default function PriceHistoryChart({ points = [] }) {
  const titleId = useId();
  const [active, setActive] = useState(null);

  if (!points.length) {
    return <p className="muted">No historical price points recorded yet.</p>;
  }

  const w = 520;
  const h = 190;
  const pad = { t: 20, r: 20, b: 32, l: 64 };
  const innerW = w - pad.l - pad.r;
  const innerH = h - pad.t - pad.b;

  const prices = points.map((p) => Number(p.price));
  const min = Math.min(...prices);
  const max = Math.max(...prices);
  const span = Math.max(1, max - min);
  const yMin = Math.max(0, min - span * 0.15);
  const yMax = max + span * 0.15;

  const coords = points.map((p, i) => {
    const x = points.length === 1 ? pad.l + innerW / 2 : pad.l + (i / (points.length - 1)) * innerW;
    const y = pad.t + innerH - ((Number(p.price) - yMin) / Math.max(1, yMax - yMin)) * innerH;
    return { x, y, p };
  });

  const lineD = coords.map((c, i) => `${i === 0 ? 'M' : 'L'} ${c.x.toFixed(1)} ${c.y.toFixed(1)}`).join(' ');
  const focus = active != null ? coords[active] : coords[coords.length - 1];

  return (
    <figure className="chart" data-testid="price-history-chart">
      <svg viewBox={`0 0 ${w} ${h}`} role="img" aria-labelledby={titleId}>
        <title id={titleId}>Recorded price history ({points.length} checkpoint{points.length === 1 ? '' : 's'})</title>
        {[0, 0.5, 1].map((t) => {
          const y = pad.t + innerH * (1 - t);
          const val = Math.round(yMin + (yMax - yMin) * t);
          return (
            <g key={t}>
              <line x1={pad.l} y1={y} x2={w - pad.r} y2={y} className="chart-gridline" />
              <text x={pad.l - 8} y={y + 4} textAnchor="end" className="chart-axis">{formatCurrency(val)}</text>
            </g>
          );
        })}
        {coords.length > 1 && <path d={lineD} className="chart-line" />}
        {coords.map((c, i) => (
          <g key={`${c.p.recordedAt}-${i}`}>
            <circle
              cx={c.x}
              cy={c.y}
              r={active === i ? 6 : 4}
              className="chart-dot"
              tabIndex={0}
              aria-label={`${formatDate(c.p.recordedAt)}: ${formatCurrency(c.p.price)}`}
              onMouseEnter={() => setActive(i)}
              onMouseLeave={() => setActive(null)}
              onFocus={() => setActive(i)}
              onBlur={() => setActive(null)}
            />
          </g>
        ))}
        {focus && (
          <text x={pad.l} y={h - 8} className="chart-axis">
            {formatDate(focus.p.recordedAt)} · {formatCurrency(focus.p.price)} ({focus.p.source})
          </text>
        )}
      </svg>
    </figure>
  );
}
