import { useMemo, useState } from 'react';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDebounce } from '../../hooks/useDebounce.js';
import { ORDER_STATUSES, canCancel, nextStatuses } from '../../services/sellerService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.js';
import EmptyState from '../../components/EmptyState.jsx';
import Modal from '../../components/Modal.jsx';
import Pagination from '../../components/Pagination.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';

const PAGE_SIZE = 8;
const SORTS = {
  newest: (a, b) => b.date.localeCompare(a.date),
  oldest: (a, b) => a.date.localeCompare(b.date),
  'total-desc': (a, b) => b.total - a.total,
};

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

  const changeStatus = (order, next) => {
    if (!next) return;
    setOrderStatus(order.id, next);
    showToast(`Order ${order.id} marked ${next}.`);
  };
  const confirmCancel = () => {
    cancelOrder(toCancel.id);
    showToast(`Order ${toCancel.id} cancelled and stock restored.`);
    setToCancel(null);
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
                {visible.map((o) => {
                  const next = nextStatuses(o.status);
                  return (
                    <tr key={o.id}>
                      <td><strong>{o.id}</strong><div className="muted" style={{ fontSize: 11 }}>{formatDate(o.date)} · {o.payment}</div></td>
                      <td>{o.customerName}<div className="muted" style={{ fontSize: 11 }}>{o.customerEmail}</div></td>
                      <td>{o.items.map((i) => <div key={i.productId} style={{ fontSize: 12 }}>{i.name} × {i.quantity}</div>)}</td>
                      <td className={o.status === 'Cancelled' ? 'struck' : ''}>{formatCurrency(o.total)}</td>
                      <td><StatusBadge status={o.status} /></td>
                      <td><div className="row-actions">
                        <select aria-label={`Update status of order ${o.id}`} value="" disabled={!next.length} onChange={(e) => changeStatus(o, e.target.value)}>
                          <option value="">{next.length ? 'Update status…' : 'No changes'}</option>
                          {next.map((s) => <option key={s} value={s}>{s}</option>)}
                        </select>
                        {canCancel(o.status) && <button type="button" className="button button-outline danger" onClick={() => setToCancel(o)} aria-label={`Cancel order ${o.id}`}>Cancel</button>}
                      </div></td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          <Pagination page={safePage} totalPages={totalPages} onChange={setPage} />
        </>
      )}

      <Modal open={Boolean(toCancel)} title="Cancel this order?" onClose={() => setToCancel(null)}>
        <p className="muted">Order <strong>{toCancel?.id}</strong> for {toCancel?.customerName} ({toCancel && formatCurrency(toCancel.total)}) will be cancelled, removed from your revenue, and the items go back into stock.</p>
        <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 20 }}>
          <button type="button" className="button button-outline" onClick={() => setToCancel(null)}>Keep order</button>
          <button type="button" className="button button-lime" onClick={confirmCancel}>Yes, cancel order</button>
        </div>
      </Modal>
    </>
  );
}
