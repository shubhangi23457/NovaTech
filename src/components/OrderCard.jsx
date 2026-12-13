import { useState } from 'react';
import { formatCurrency } from '../utils/formatCurrency.js';
import { ORDER_TRACKING_STAGES } from '../services/accountService.js';
import { onImageError } from './ProductCard.jsx';
import { PLACEHOLDER_IMAGE } from '../utils/image.js';

function resolveStep(order) {
  if (typeof order.trackingStep === 'number' && order.trackingStep >= 1) {
    // Map legacy 4-step orders smoothly if status indicates later stages
    if (order.status === 'Delivered') return 6;
    if (order.status === 'Shipped') return Math.max(4, order.trackingStep);
    return Math.min(6, order.trackingStep);
  }
  const idx = ORDER_TRACKING_STAGES.indexOf(order.status);
  return idx === -1 ? 1 : idx + 1;
}

export default function OrderCard({ order, onReturn }) {
  const [showHistory, setShowHistory] = useState(false);
  const [reason, setReason] = useState('Defect / Replacement');
  const cancelled = order.status === 'Cancelled';
  const step = resolveStep(order);
  const history = Array.isArray(order.trackingHistory) ? order.trackingHistory : [];

  return (
    <div className="order-card order-box" data-testid="order-card">
      <div className="order-head">
        <div>
          <strong style={{ fontSize: 16 }}>Order #{order.id}</strong>
          <div className="muted" style={{ fontSize: 11 }}>
            Placed on {order.date}
            {order.estimatedDelivery && !cancelled && <> · Est. delivery: <strong>{order.estimatedDelivery}</strong></>}
            {' '}· Paid via {order.paymentMethod}
            {order.transactionId && <> ({order.transactionId})</>}
          </div>
          <div className="muted" style={{ fontSize: 11 }}>Deliver to: {order.address}</div>
        </div>
        <span className="product-label" style={{ fontSize: 10, position: 'static' }}>{order.status}</span>
      </div>

      {!cancelled && (
        <ol className="order-stepper order-stepper-6" aria-label="Order progress">
          {ORDER_TRACKING_STAGES.map((label, i) => (
            <li key={label} className={`step-node ${step >= i + 1 ? 'completed' : ''}`}>
              <div className="circle">{step >= i + 1 ? '✓' : i + 1}</div><span>{label}</span>
            </li>
          ))}
        </ol>
      )}

      {history.length > 0 && (
        <div style={{ marginTop: 10 }}>
          <button type="button" className="link-button" onClick={() => setShowHistory((s) => !s)}>
            {showHistory ? 'Hide tracking timeline' : `View tracking history (${history.length})`}
          </button>
          {showHistory && (
            <ul className="tracking-history-list">
              {history.map((ev, idx) => (
                <li key={`${ev.stage}-${idx}`}>
                  <strong>{ev.stage}</strong> — <span className="muted">{ev.note}</span>
                  <small className="muted"> ({String(ev.at || '').slice(0, 16).replace('T', ' ')})</small>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <div style={{ marginBlock: '20px 14px' }}>
        {order.items.map((item) => (
          <div key={`${item.id}-${item.variantId || ''}`} className="order-line">
            <img src={item.image || PLACEHOLDER_IMAGE} alt="" onError={onImageError} />
            <div style={{ flex: 1 }}>
              <strong style={{ fontSize: 13 }}>{item.name}</strong>
              <div className="muted" style={{ fontSize: 11 }}>Quantity: {item.quantity} × {formatCurrency(item.price)}</div>
            </div>
            <strong>{formatCurrency(item.price * item.quantity)}</strong>
          </div>
        ))}
      </div>

      {order.discount > 0 && (
        <div className="muted" style={{ fontSize: 12, marginBottom: 8 }}>
          Coupon {order.couponCode ? `(${order.couponCode}) ` : ''}saved <strong>{formatCurrency(order.discount)}</strong>
        </div>
      )}

      <div className="order-foot">
        <div>Total Paid: <strong style={{ fontSize: 18 }}>{formatCurrency(order.total)}</strong></div>
        {order.returnInfo ? (
          <div className="return-note">
            Return: {order.returnInfo.status} · Refund: {order.returnInfo.refundStatus}
            {order.returnInfo.rejectionReason && ` (${order.returnInfo.rejectionReason})`}
          </div>
        ) : order.returnRequested ? (
          <div className="return-note">✓ Return requested — pickup pending</div>
        ) : onReturn && !cancelled && (
          <div className="row-actions">
            <select aria-label={`Return reason for ${order.id}`} value={reason} onChange={(e) => setReason(e.target.value)} style={{ height: 40, padding: '0 10px', borderRadius: 6, border: '1px solid var(--line)', background: 'var(--paper)' }}>
              <option value="Defect / Replacement">Defect / Replacement</option>
              <option value="Wrong item received">Wrong item received</option>
              <option value="Damaged in transit">Damaged in transit</option>
              <option value="No longer needed">No longer needed</option>
            </select>
            <button type="button" className="button button-outline" onClick={() => onReturn(order.id, reason)}>Return / Replace Item</button>
          </div>
        )}
      </div>
    </div>
  );
}
