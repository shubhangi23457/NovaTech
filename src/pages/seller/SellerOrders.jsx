import { memo, useCallback, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { ORDER_STATUSES, toIsoDay } from '../../services/sellerService.js';
import { downloadTextFile, ordersToCsv } from '../../utils/csv.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.js';
import EmptyState from '../../components/EmptyState.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';
import OrderActions from '../../components/seller/OrderActions.jsx';
import CancelOrderModal from '../../components/seller/CancelOrderModal.jsx';

const PAGE_SIZE = 8;
const SORTS = {
  newest: (a, b) => b.date.localeCompare(a.date),
  oldest: (a, b) => a.date.localeCompare(b.date),
  'total-desc': (a, b) => b.total - a.total,
};

// memo: changing one order's status re-renders that row only
const OrderRow = memo(function OrderRow({ order: o, onStatus, onCancel }) {
  return (
    <tr>
      <td>
        <Link to={`/seller/dashboard/orders/${encodeURIComponent(o.id)}`} aria-label={`View order ${o.id}`}><strong>{o.id}</strong></Link>
        <div className="muted" style={{ fontSize: 11 }}>{formatDate(o.date)} · {o.payment}</div>
      </td>
      <td>{o.customerName}<div className="muted" style={{ fontSize: 11 }}>{o.customerEmail}</div></td>
      <td>{o.items.map((i) => <div key={i.productId} style={{ fontSize: 12 }}>{i.name} × {i.quantity}</div>)}</td>
      <td className={o.status === 'Cancelled' ? 'struck' : ''}>{formatCurrency(o.total)}</td>
      <td><StatusBadge status={o.status} /></td>
      <td><OrderActions order={o} onStatus={onStatus} onCancel={onCancel} /></td>
    </tr>
  );
});

export default function SellerOrders() {
  const { mine, setOrderStatus, cancelOrder } = useSeller();
  const { showToast } = useToast();
  const [status, setStatus] = useState('All');
  const [q, setQ] = useState('');
  const [sort, setSort] = useState('newest');
  const [page, setPage] = useState(1);
  const [toCancel, setToCancel] = useState(null);
  const dq = useDebounce(q, 250).trim().toLowerCase();

  const counts = useMemo(() => Object.fromEntries(ORDER_STATUSES.map((s) => [s, mine.orders.filter((o) => o.status === s).length])), [mine.orders]);
  const rows = useMemo(() => mine.orders
    .filter((o) => (status === 'All' || o.status === status) && (!dq || `${o.id} ${o.customerName}`.toLowerCase().includes(dq)))
    .sort(SORTS[sort]), [mine.orders, status, dq, sort]);
  const totalPages = Math.max(1, Math.ceil(rows.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const visible = rows.slice((safePage - 1) * PAGE_SIZE, safePage * PAGE_SIZE);

  const changeStatus = useCallback((order, next) => {
    setOrderStatus(order.id, next);
    showToast(`Order ${order.id} marked ${next}.`);
  }, [setOrderStatus, showToast]);
  const requestCancel = useCallback((order) => setToCancel(order), []);
  const confirmCancel = (order) => {
    cancelOrder(order.id);
    showToast(`Order ${order.id} cancelled and stock restored.`);
    setToCancel(null);
  };

  // exports exactly what the filters currently show (all pages, not just the visible page)
  const exportCsv = () => {
    downloadTextFile(`novatech-orders-${toIsoDay(new Date())}.csv`, ordersToCsv(rows));
    showToast(`Exported ${rows.length} order${rows.length === 1 ? '' : 's'} to CSV.`);
  };

  return (
    <>
      <div className="chip-row" role="group" aria-label="Filter orders by status">
        {['All', ...ORDER_STATUSES].map((s) => (
          <button key={s} type="button" className={`chip ${status === s ? 'chip-on' : ''}`} aria-pressed={status === s} onClick={() => { setStatus(s); setPage(1); }}>
            {s} <small>{s === 'All' ? mine.orders.length : counts[s]}</small>
          </button>
        ))}
      </div>
      <div className="seller-toolbar">
        <div className="catalog-search">
          <input type="search" placeholder="Search by order ID or customer" aria-label="Search orders" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} />
        </div>
        <select aria-label="Sort orders" value={sort} onChange={(e) => setSort(e.target.value)}>
          <option value="newest">Newest first</option>
          <option value="oldest">Oldest first</option>
          <option value="total-desc">Highest amount</option>
        </select>
        <button type="button" className="button button-outline" onClick={exportCsv} disabled={rows.length === 0}>⬇ Export CSV</button>
      </div>

      {mine.orders.length === 0 ? (
        <EmptyState title="No orders yet" message="Orders for your products will appear here as shoppers buy them." />
      ) : rows.length === 0 ? (
        <EmptyState title="No orders match" message="Try another status or search." />
      ) : (
        <>
          <p className="muted" aria-live="polite">{rows.length} order{rows.length === 1 ? '' : 's'}</p>
          <div className="table-scroll">
            <table className="data-table" data-testid="orders-table">
              <thead><tr><th>Order</th><th>Customer</th><th>Items</th><th>Total</th><th>Status</th><th>Manage</th></tr></thead>
              <tbody>
                {visible.map((o) => <OrderRow key={o.id} order={o} onStatus={changeStatus} onCancel={requestCancel} />)}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
        </>
      )}

      <CancelOrderModal order={toCancel} onClose={() => setToCancel(null)} onConfirm={confirmCancel} />
    </>
  );
}
