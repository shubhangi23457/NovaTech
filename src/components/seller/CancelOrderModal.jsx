import { formatCurrency } from '../../utils/formatCurrency.js';
import Modal from '../Modal.jsx';

/** Confirmation dialog before cancelling an order. Pass `order={null}` to keep it closed. */
export default function CancelOrderModal({ order, onClose, onConfirm }) {
  return (
    <Modal open={Boolean(order)} title="Cancel this order?" onClose={onClose}>
      <p className="muted">Order <strong>{order?.id}</strong> for {order?.customerName} ({order && formatCurrency(order.total)}) will be cancelled, removed from your revenue, and the items go back into stock.</p>
      <div className="state-actions" style={{ justifyContent: 'flex-start', marginTop: 20 }}>
        <button type="button" className="button button-outline" onClick={onClose}>Keep order</button>
        <button type="button" className="button button-lime" onClick={() => onConfirm(order)}>Yes, cancel order</button>
      </div>
    </Modal>
  );
}
