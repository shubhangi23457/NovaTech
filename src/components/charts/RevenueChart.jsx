import { useMemo, useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { compactInr, niceMax } from './chartUtils.js';

const W = 640, H = 260, PAD = { top: 16, right: 16, bottom: 30, left: 52 };
const IW = W - PAD.left - PAD.right, IH = H - PAD.top - PAD.bottom;

/** Area + line chart of revenue per month. Plain SVG: no chart library needed. */
export default function RevenueChart({ data }) {
  const [active, setActive] = useState(null);

  const { points, ticks, max } = useMemo(() => {
    const top = niceMax(Math.max(0, ...data.map((d) => d.revenue)));
    const stepX = data.length > 1 ? IW / (data.length - 1) : 0;
    const pts = data.map((d, i) => ({ ...d, x: PAD.left + (data.length > 1 ? i * stepX : IW / 2), y: PAD.top + IH - (d.revenue / top) * IH }));
    return { points: pts, ticks: [0, 0.25, 0.5, 0.75, 1].map((f) => ({ v: top * f, y: PAD.top + IH - f * IH })), max: top };
  }, [data]);

  const line = points.map((p, i) => `${i ? 'L' : 'M'}${p.x.toFixed(1)},${p.y.toFixed(1)}`).join(' ');
  const area = points.length ? `${line} L${points[points.length - 1].x.toFixed(1)},${PAD.top + IH} L${points[0].x.toFixed(1)},${PAD.top + IH} Z` : '';
  const total = data.reduce((s, d) => s + d.revenue, 0);
  const shown = active != null ? points[active] : null;

  return (
    <figure className="chart" data-testid="revenue-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Revenue per month, total ${formatCurrency(total)}. Highest axis value ${compactInr(max)}.`} onMouseLeave={() => setActive(null)}>
        <defs>
          <linearGradient id="rev-fill" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="var(--chart-1)" stopOpacity="0.35" />
            <stop offset="100%" stopColor="var(--chart-1)" stopOpacity="0.02" />
          </linearGradient>
        </defs>
        {ticks.map((t) => (
          <g key={t.y}>
            <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y} className="chart-gridline" />
            <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" className="chart-axis">{compactInr(t.v)}</text>
          </g>
        ))}
        {area && <path d={area} fill="url(#rev-fill)" />}
        {line && <path d={line} className="chart-line" />}
        {points.map((p, i) => (
          <g key={p.key}>
            <text x={p.x} y={H - 8} textAnchor="middle" className="chart-axis">{p.label}</text>
            <circle cx={p.x} cy={p.y} r={active === i ? 6 : 4} className="chart-dot" />
            {/* big invisible hit area: hover, tap or keyboard focus shows the value */}
            <rect x={p.x - (IW / Math.max(points.length, 1)) / 2} y={PAD.top} width={IW / Math.max(points.length, 1)} height={IH} fill="transparent" tabIndex={0}
              aria-label={`${p.label}: ${formatCurrency(p.revenue)} revenue`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
          </g>
        ))}
        {shown && (
          <g className="chart-tip" pointerEvents="none">
            <rect x={Math.min(Math.max(shown.x - 60, 4), W - 124)} y={Math.max(shown.y - 46, 2)} width="120" height="36" rx="6" />
            <text x={Math.min(Math.max(shown.x, 64), W - 64)} y={Math.max(shown.y - 30, 18)} textAnchor="middle">{shown.label}</text>
            <text x={Math.min(Math.max(shown.x, 64), W - 64)} y={Math.max(shown.y - 16, 32)} textAnchor="middle" className="chart-tip-val">{formatCurrency(shown.revenue)}</text>
          </g>
        )}
      </svg>
      {/* screen-reader / no-JS-chart fallback with the exact numbers */}
      <table className="sr-only">
        <caption>Revenue per month</caption>
        <thead><tr><th>Month</th><th>Revenue</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.key}><td>{d.label}</td><td>{formatCurrency(d.revenue)}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
