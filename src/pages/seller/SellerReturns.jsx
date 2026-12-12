import { useMemo, useState } from 'react';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { usePlatformData } from '../../hooks/usePlatformData.js';
import { resolveReturnRequest } from '../../services/accountService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import { formatDate } from '../../utils/formatDate.js';
import EmptyState from '../../components/EmptyState.jsx';
import Modal from '../../components/Modal.jsx';

export default function SellerReturns() {
  const { sellerId, mine, adjustStock } = useSeller();
  const { data: platform } = usePlatformData();
  const { showToast } = useToast();
  const [rejecting, setRejecting] = useState(null);
  const [rejectReason, setRejectReason] = useState('');

  const myOrderIds = useMemo(() => new Set(mine.orders.map((o) => o.parentOrderId || o.id)), [mine.orders]);
  const returns = useMemo(
    () => (platform.returns || []).filter((r) => !r.sellerId || r.sellerId === sellerId || myOrderIds.has(r.orderId)),
    [platform.returns, sellerId, myOrderIds]
  );

  const approve = (ret) => {
    resolveReturnRequest(ret.id, { action: 'approve' });
    showToast(`Return #${ret.orderId} approved. Refund marked Processing.`);
  };

  const markRefunded = (ret) => {
    resolveReturnRequest(ret.id, { action: 'refund' });
    (ret.items || []).forEach((it) => {
      if (String(it.id || it.productId || '').startsWith('sp_')) {
        adjustStock(it.productId || it.id, Number(it.quantity || 1), 'Return/Cancel', `Refunded return #${ret.orderId}`);
      }
    });
    showToast(`Refund completed for #${ret.orderId} and stock restored.`);
  };

  const confirmReject = (e) => {
    e.preventDefault();
    if (!rejectReason.trim()) { showToast('Enter a rejection reason.'); return; }
    resolveReturnRequest(rejecting.id, { action: 'reject', rejectionReason: rejectReason.trim() });
    showToast(`Return #${rejecting.orderId} rejected.`);
    setRejecting(null);
    setRejectReason('');
  };

  return (
    <>
      <section className="box">
        <h3>Return &amp; Refund Management ({returns.length})</h3>
        <p className="muted" style={{ marginBottom: 16 }}>
          Review customer return requests, approve or reject with reasons, and update refund status.
        </p>

        {returns.length === 0 ? (
          <EmptyState title="No return requests yet" message="Customer return requests for your orders will appear here." />
        ) : (
          <div className="table-scroll">
            <table className="data-table" data-testid="returns-table">
              <thead>
                <tr><th>Order</th><th>Customer</th><th>Reason</th><th>Amount</th><th>Return Status</th><th>Refund Status</th><th>Actions</th></tr>
              </thead>
              <tbody>
                {returns.map((r) => (
                  <tr key={r.id}>
                    <td><strong>{r.orderId}</strong><div className="muted" style={{ fontSize: 11 }}>{formatDate(r.createdAt)}</div></td>
                    <td>{r.customerName}<div className="muted" style={{ fontSize: 11 }}>{r.customerEmail}</div></td>
                    <td>
                      {r.reason}
                      {r.rejectionReason && <div className="field-error" style={{ fontSize: 11 }}>Rejected: {r.rejectionReason}</div>}
                    </td>
                    <td>{formatCurrency(r.refundAmount)}</td>
                    <td><span className={`badge badge-${r.status === 'Rejected' ? 'cancelled' : r.status === 'Refunded' || r.status === 'Approved' ? 'delivered' : 'pending'}`}>{r.status}</span></td>
                    <td><span className="badge badge-processing">{r.refundStatus}</span></td>
                    <td>
                      <div className="row-actions">
                        {r.status === 'Requested' && (
                          <>
                            <button type="button" className="button button-lime" onClick={() => approve(r)}>Approve</button>
                            <button type="button" className="button button-outline danger" onClick={() => setRejecting(r)}>Reject</button>
                          </>
                        )}
                        {r.status === 'Approved' && r.refundStatus !== 'Refunded' && (
                          <button type="button" className="button button-lime" onClick={() => markRefunded(r)}>Mark Refunded</button>
                        )}
                        {(r.status === 'Rejected' || r.status === 'Refunded') && <span className="muted">Closed</span>}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>

      <Modal open={Boolean(rejecting)} title={`Reject return for ${rejecting?.orderId || ''}?`} onClose={() => setRejecting(null)}>
        <form onSubmit={confirmReject} style={{ display: 'grid', gap: 14 }}>
          <div className="form-field">
            <label htmlFor="rej-reason">Rejection reason (sent to customer)</label>
            <textarea id="rej-reason" rows={3} value={rejectReason} onChange={(e) => setRejectReason(e.target.value)} placeholder="e.g. Returned past 14-day window / missing original accessories" />
          </div>
          <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
            <button type="submit" className="button button-lime">Confirm Rejection</button>
            <button type="button" className="button button-outline" onClick={() => setRejecting(null)}>Cancel</button>
          </div>
        </form>
      </Modal>
    </>
  );
}
