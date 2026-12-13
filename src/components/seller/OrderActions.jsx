import { canCancel, nextTrackingStatuses } from '../../services/sellerService.js';

/** "Update status" menu + Cancel button for one order (6-stage tracking pipeline). */
export default function OrderActions({ order, onStatus, onCancel }) {
  const next = nextTrackingStatuses(order.status);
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
