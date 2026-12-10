import { useMemo, useState } from 'react';
import { niceMax } from './chartUtils.ts';

const W = 640, H = 260, PAD = { top: 16, right: 16, bottom: 30, left: 36 };
const IW = W - PAD.left - PAD.right, IH = H - PAD.top - PAD.bottom;

/** Bar chart of orders placed per month. */
export default function OrdersChart({ data }) {
  const [active, setActive] = useState(null);
  const { bars, ticks } = useMemo(() => {
    const top = Math.max(4, niceMax(Math.max(0, ...data.map((d) => d.orders))));
    const slot = IW / Math.max(data.length, 1);
    const bw = Math.min(40, slot * 0.6);
    return {
      bars: data.map((d, i) => { const h = (d.orders / top) * IH; return { ...d, x: PAD.left + slot * i + (slot - bw) / 2, w: bw, h, y: PAD.top + IH - h, cx: PAD.left + slot * i + slot / 2 }; }),
      ticks: [0, 0.5, 1].map((f) => ({ v: Math.round(top * f), y: PAD.top + IH - f * IH })),
    };
  }, [data]);
  const total = data.reduce((s, d) => s + d.orders, 0);

  return (
    <figure className="chart" data-testid="orders-chart">
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Orders per month, ${total} orders in total.`} onMouseLeave={() => setActive(null)}>
        {ticks.map((t) => (
          <g key={t.y}>
            <line x1={PAD.left} x2={W - PAD.right} y1={t.y} y2={t.y} className="chart-gridline" />
            <text x={PAD.left - 8} y={t.y + 4} textAnchor="end" className="chart-axis">{t.v}</text>
          </g>
        ))}
        {bars.map((b, i) => (
          <g key={b.key}>
            <rect x={b.x} y={b.y} width={b.w} height={Math.max(b.h, 0)} rx="4" className={`chart-bar ${active === i ? 'active' : ''}`} tabIndex={0}
              aria-label={`${b.label}: ${b.orders} orders`} onMouseEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} />
            <text x={b.cx} y={H - 8} textAnchor="middle" className="chart-axis">{b.label}</text>
            {(b.orders > 0 && (active === i || data.length <= 6)) && <text x={b.cx} y={b.y - 5} textAnchor="middle" className="chart-bar-val">{b.orders}</text>}
          </g>
        ))}
      </svg>
      <table className="sr-only">
        <caption>Orders per month</caption>
        <thead><tr><th>Month</th><th>Orders</th></tr></thead>
        <tbody>{data.map((d) => <tr key={d.key}><td>{d.label}</td><td>{d.orders}</td></tr>)}</tbody>
      </table>
    </figure>
  );
}
