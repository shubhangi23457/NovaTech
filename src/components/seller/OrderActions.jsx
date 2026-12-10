import { canCancel, nextStatuses } from '../../services/sellerService.js';

/** "Update status" menu + Cancel button for one order (used by the orders table and the order page). */
export default function OrderActions({ order, onStatus, onCancel }) {
  const next = nextStatuses(order.status);
  return (
    <div className="row-actions">
      <select aria-label={`Update status of order ${order.id}`} value="" disabled={!next.length} onChange={(e) => e.target.value && onStatus(order, e.target.value)}>
        <option value="">{next.length ? 'Update status…' : 'No changes'}</option>
        {next.map((s) => <option key={s} value={s}>{s}</option>)}
      </select>
      {canCancel(order.status) && <button type="button" className="button button-outline danger" onClick={() => onCancel(order)} aria-label={`Cancel order ${order.id}`}>Cancel</button>}
    </div>
  );
}
