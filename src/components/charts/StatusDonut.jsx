const COLORS = {
  Pending: '#f6b51d',
  'Order Confirmed': '#06b6d4',
  Processing: '#3b82f6',
  Packed: '#6366f1',
  Shipped: '#8b5cf6',
  'Out for Delivery': '#ec4899',
  Delivered: '#4d9a00',
  Cancelled: '#e63946',
};
const FALLBACK_COLOR = '#64748b';
const R = 52, C = 2 * Math.PI * R;

/** Donut chart of orders by status, with a legend that carries the exact numbers. */
export default function StatusDonut({ counts }) {
  const total = counts.reduce((s, c) => s + c.count, 0);
  let offset = 0;
  return (
    <figure className="chart donut" data-testid="status-chart">
      <svg viewBox="0 0 140 140" role="img" aria-label={`Orders by status, ${total} in total`}>
        <circle cx="70" cy="70" r={R} fill="none" className="donut-track" strokeWidth="18" />
        {total > 0 && counts.filter((c) => c.count > 0).map((c) => {
          const len = (c.count / total) * C;
          const color = COLORS[c.status] || FALLBACK_COLOR;
          const el = <circle key={c.status} cx="70" cy="70" r={R} fill="none" stroke={color} strokeWidth="18" strokeDasharray={`${len} ${C - len}`} strokeDashoffset={-offset} transform="rotate(-90 70 70)" />;
          offset += len;
          return el;
        })}
        <text x="70" y="68" textAnchor="middle" className="donut-total">{total}</text>
        <text x="70" y="84" textAnchor="middle" className="chart-axis">orders</text>
      </svg>
      <ul className="donut-legend">
        {counts.map((c) => (
          <li key={c.status}><span className="swatch" style={{ background: COLORS[c.status] || FALLBACK_COLOR }} aria-hidden="true" />{c.status}<b>{c.count}</b></li>
        ))}
      </ul>
    </figure>
  );
}
