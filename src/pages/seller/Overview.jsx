import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useLowStockAlert } from '../../hooks/useLowStockAlert.js';
import { LOW_STOCK_LIMIT, computeStats, filterOrdersByRange, presetRange, rangeSeries, recentOrders, statusCounts, toIsoDay, validateRange } from '../../services/sellerService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.ts';
import StatCard from '../../components/seller/StatCard.tsx';
import StatusBadge from '../../components/seller/StatusBadge.tsx';
import RevenueChart from '../../components/charts/RevenueChart.jsx';
import OrdersChart from '../../components/charts/OrdersChart.jsx';
import StatusDonut from '../../components/charts/StatusDonut.jsx';

export default function Overview() {
  const { mine, loadSample, clearSample } = useSeller();
  const { showToast } = useToast();
  const [preset, setPreset] = useState('6'); // '6' | '12' | 'custom'
  const [custom, setCustom] = useState(() => presetRange(3));
  const today = toIsoDay(new Date());

  // the period the charts show: a preset, or the dates typed in (falls back to 6 months while they are invalid)
  const rangeError = preset === 'custom' ? validateRange(custom.from, custom.to) : '';
  const active = preset === 'custom' && !rangeError ? custom : presetRange(preset === 'custom' ? 6 : Number(preset));

  const stats = useMemo(() => computeStats(mine.products, mine.orders), [mine]);
  const rangeOrders = useMemo(() => filterOrdersByRange(mine.orders, active.from, active.to), [mine.orders, active.from, active.to]);
  const series = useMemo(() => rangeSeries(mine.orders, active.from, active.to), [mine.orders, active.from, active.to]);
  const counts = useMemo(() => statusCounts(rangeOrders), [rangeOrders]);
  const recent = useMemo(() => recentOrders(mine.orders, 6), [mine.orders]);
  const restock = useMemo(() => mine.products.filter((p) => p.stock <= LOW_STOCK_LIMIT).sort((a, b) => a.stock - b.stock).slice(0, 5), [mine.products]);
  const hasSample = mine.products.some((p) => p.sample) || mine.orders.some((o) => o.sample);
  const isEmpty = mine.products.length === 0 && mine.orders.length === 0;

  useLowStockAlert(stats);

  return (
    <>
      {isEmpty && (
        <div className="demo-notice">
          <strong>Your store is empty.</strong>
          <span className="muted"> Add your first product with the camera, or load sample data to see how the dashboard looks.</span>
          <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 12 }}>
            <Link to="/seller/dashboard/products?add=1" className="button button-lime">📷 Add a product</Link>
            <button type="button" className="button button-outline" onClick={() => { loadSample(); showToast('Sample data loaded.'); }}>Load sample data</button>
          </div>
        </div>
      )}

      <div className="stat-grid">
        <StatCard icon="₹" label="Total revenue" value={formatCurrency(stats.revenue)} note="Excludes cancelled orders" />
        <StatCard icon="🧾" label="Total orders" value={stats.totalOrders} note={`${stats.cancelledOrders} cancelled`} />
        <StatCard icon="👥" label="Total customers" value={stats.customers} note="Unique buyers" />
        <StatCard icon="📦" label="Total products" value={stats.totalProducts} note={`${stats.lowStock} low · ${stats.outOfStock} out of stock`} />
      </div>

      {restock.length > 0 && (
        <section className="box restock" aria-labelledby="restock-title">
          <h4 id="restock-title">Needs restocking</h4>
          <ul>
            {restock.map((p) => (
              <li key={p.id}><span>{p.name}</span><StatusBadge status={p.stock <= 0 ? 'Out of stock' : 'Low stock'} /><b>{p.stock} left</b></li>
            ))}
          </ul>
          <Link to="/seller/dashboard/products" className="link-button">Manage stock</Link>
        </section>
      )}

      <div className="chart-toolbar">
        <h3>Performance <small className="muted">{formatDate(active.from)} – {formatDate(active.to)}</small></h3>
        <div className="chart-range">
          <label>Period <select value={preset} onChange={(e) => setPreset(e.target.value)} aria-label="Chart period">
            <option value="6">Last 6 months</option>
            <option value="12">Last 12 months</option>
            <option value="custom">Custom range</option>
          </select></label>
          {preset === 'custom' && (
            <>
              <label>From <input type="date" value={custom.from} max={custom.to || today} onChange={(e) => setCustom((c) => ({ ...c, from: e.target.value }))} aria-label="Chart start date" /></label>
              <label>To <input type="date" value={custom.to} min={custom.from} max={today} onChange={(e) => setCustom((c) => ({ ...c, to: e.target.value }))} aria-label="Chart end date" /></label>
            </>
          )}
        </div>
      </div>
      {rangeError && <p className="field-error" role="alert">{rangeError} Showing the last 6 months instead.</p>}
      <div className="chart-grid">
        <div className="box"><h4>Revenue</h4><RevenueChart data={series} /></div>
        <div className="box"><h4>Orders</h4><OrdersChart data={series} /></div>
        <div className="box"><h4>Orders by status</h4><StatusDonut counts={counts} /></div>
      </div>

      <section className="box" style={{ marginTop: 20 }} aria-labelledby="recent-title">
        <h3 id="recent-title">Recent transactions</h3>
        {recent.length === 0 ? <p className="empty-panel">No transactions yet.</p> : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Date</th><th>Amount</th><th>Status</th></tr></thead>
              <tbody>
                {recent.map((o) => (
                  <tr key={o.id}>
                    <td><Link to={`/seller/dashboard/orders/${encodeURIComponent(o.id)}`}><strong>{o.id}</strong></Link></td>
                    <td>{o.customerName}</td>
                    <td>{formatDate(o.date)}</td>
                    <td className={o.status === 'Cancelled' ? 'struck' : ''}>{formatCurrency(o.total)}</td>
                    <td><StatusBadge status={o.status} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {hasSample && (
          <p className="muted" style={{ marginTop: 14 }}>
            Some of this data is sample data. <button type="button" className="link-button" onClick={() => { clearSample(); showToast('Sample data removed.'); }}>Remove sample data</button>
          </p>
        )}
      </section>
    </>
  );
}
