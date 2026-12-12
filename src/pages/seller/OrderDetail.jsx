import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { useDocumentTitle } from '../../hooks/useDocumentTitle.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.js';
import { TRACKING_STAGES, trackingStepOf } from '../../services/sellerService.js';
import EmptyState from '../../components/EmptyState.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';
import OrderActions from '../../components/seller/OrderActions.jsx';
import CancelOrderModal from '../../components/seller/CancelOrderModal.jsx';

/** One order in detail. The id comes from the URL (/seller/dashboard/orders/:id), a dynamic route param. */
export default function OrderDetail() {
  const { id } = useParams();
  const { mine, setOrderStatus, cancelOrder } = useSeller();
  const { showToast } = useToast();
  const [toCancel, setToCancel] = useState(null);
  const order = mine.orders.find((o) => o.id === id);
  useDocumentTitle(order ? `Order ${order.id}` : 'Order not found');

  if (!order) {
    return (
      <EmptyState title="Order not found" message="This order does not exist, or it belongs to another seller.">
        <Link to="/seller/dashboard/orders" className="button button-lime">Back to orders</Link>
      </EmptyState>
    );
  }

  const cancelled = order.status === 'Cancelled';
  const step = trackingStepOf(order.status) - 1;
  const units = order.items.reduce((n, i) => n + i.quantity, 0);

  return (
    <>
      <p className="search-breadcrumb"><Link to="/seller/dashboard/orders">‹ All orders</Link></p>
      <div className="order-detail-head">
        <div>
          <h3 style={{ marginBottom: 4 }}>Order {order.id}</h3>
          <p className="muted">Placed on {formatDate(order.date)} · Paid via {order.payment}</p>
        </div>
        <StatusBadge status={order.status} />
      </div>

      <ol className={`order-timeline ${cancelled ? 'is-cancelled' : ''}`} aria-label="Order progress">
        {TRACKING_STAGES.map((label, i) => (
          <li key={label} className={!cancelled && i <= step ? 'done' : ''} aria-current={!cancelled && i === step ? 'step' : undefined}>
            <span className="dot" aria-hidden="true">{!cancelled && i <= step ? '✓' : i + 1}</span>{label}
          </li>
        ))}
      </ol>
      {cancelled && <p className="form-alert" role="status">This order was cancelled. The items went back into stock and it is not counted in your revenue.</p>}

      <div className="detail-grid">
        <section className="box" aria-labelledby="cust-title">
          <h4 id="cust-title">Customer</h4>
          <p><strong>{order.customerName}</strong></p>
          <p className="muted">{order.customerEmail || 'No email on file'}</p>
        </section>
        <section className="box" aria-labelledby="manage-title">
          <h4 id="manage-title">Manage</h4>
          <OrderActions order={order} onStatus={(o, next) => { setOrderStatus(o.id, next); showToast(`Order ${o.id} marked ${next}.`); }} onCancel={setToCancel} />
        </section>
      </div>

      <section className="box" aria-labelledby="items-title">
        <h4 id="items-title">Items ({units})</h4>
        <div className="table-scroll">
          <table className="data-table">
            <thead><tr><th>Product</th><th>Price</th><th>Qty</th><th>Line total</th></tr></thead>
            <tbody>
              {order.items.map((i) => (
                <tr key={i.productId}><td>{i.name}</td><td>{formatCurrency(i.price)}</td><td>{i.quantity}</td><td>{formatCurrency(i.price * i.quantity)}</td></tr>
              ))}
            </tbody>
            <tfoot><tr><th colSpan={3} style={{ textAlign: 'right' }}>Order total</th><th className={cancelled ? 'struck' : ''}>{formatCurrency(order.total)}</th></tr></tfoot>
          </table>
        </div>
      </section>

      <CancelOrderModal
        order={toCancel}
        onClose={() => setToCancel(null)}
        onConfirm={(o) => { cancelOrder(o.id); showToast(`Order ${o.id} cancelled and stock restored.`); setToCancel(null); }}
      />
    </>
  );
}
