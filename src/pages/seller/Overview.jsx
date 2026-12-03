import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { computeStats, monthlySeries, recentOrders, statusCounts } from '../../services/sellerService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.js';
import StatCard from '../../components/seller/StatCard.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';
import RevenueChart from '../../components/charts/RevenueChart.jsx';
import OrdersChart from '../../components/charts/OrdersChart.jsx';
import StatusDonut from '../../components/charts/StatusDonut.jsx';

export default function Overview() {
  const { mine, loadSample, clearSample } = useSeller();
  const { showToast } = useToast();
  const [months, setMonths] = useState(6);

  const stats = useMemo(() => computeStats(mine.products, mine.orders), [mine]);
  const series = useMemo(() => monthlySeries(mine.orders, months), [mine.orders, months]);
  const counts = useMemo(() => statusCounts(mine.orders), [mine.orders]);
  const recent = useMemo(() => recentOrders(mine.orders, 6), [mine.orders]);
  const hasSample = mine.products.some((p) => p.sample) || mine.orders.some((o) => o.sample);
  const isEmpty = mine.products.length === 0 && mine.orders.length === 0;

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

      <div className="chart-toolbar">
        <h3>Performance</h3>
        <label className="chart-range">Show <select value={months} onChange={(e) => setMonths(Number(e.target.value))} aria-label="Chart period">
          <option value={6}>last 6 months</option>
          <option value={12}>last 12 months</option>
        </select></label>
      </div>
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
                    <td><strong>{o.id}</strong></td>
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
