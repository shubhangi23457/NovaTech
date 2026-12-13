import { useMemo, useState } from 'react';
import { useSeller } from '../../hooks/useSeller.js';
import { useToast } from '../../hooks/useToast.js';
import { usePlatformData } from '../../hooks/usePlatformData.js';
import { LOW_STOCK_LIMIT } from '../../services/sellerService.js';
import { formatDate } from '../../utils/formatDate.js';
import EmptyState from '../../components/EmptyState.jsx';
import StatusBadge from '../../components/seller/StatusBadge.jsx';

export default function SellerInventory() {
  const { mine, sellerId, adjustStock } = useSeller();
  const { data: platform } = usePlatformData();
  const { showToast } = useToast();

  const [productId, setProductId] = useState(() => mine.products[0]?.id || '');
  const [delta, setDelta] = useState('5');
  const [reason, setReason] = useState('Addition');
  const [note, setNote] = useState('');
  const [filterReason, setFilterReason] = useState('All');

  const lowStockProducts = useMemo(
    () => mine.products.filter((p) => Number(p.stock) <= LOW_STOCK_LIMIT).sort((a, b) => a.stock - b.stock),
    [mine.products]
  );

  const logs = useMemo(
    () => (platform.inventoryLogs || []).filter((l) => l.sellerId === sellerId && (filterReason === 'All' || l.reason === filterReason)),
    [platform.inventoryLogs, sellerId, filterReason]
  );

  const submitAdjustment = (e) => {
    e.preventDefault();
    const targetId = productId || mine.products[0]?.id;
    const qty = Math.trunc(Number(delta));
    if (!targetId || !Number.isFinite(qty) || qty === 0) {
      showToast('Select a product and enter a non-zero quantity change.');
      return;
    }
    const signed = reason === 'Reduction' ? -Math.abs(qty) : reason === 'Addition' ? Math.abs(qty) : qty;
    if (adjustStock(targetId, signed, reason, note.trim() || 'Manual inventory adjustment')) {
      showToast('Inventory updated and logged.');
      setNote('');
    }
  };

  return (
    <>
      {lowStockProducts.length > 0 && (
        <section className="box restock" aria-labelledby="inv-warn-title">
          <h3 id="inv-warn-title">Low Stock &amp; Out-of-Stock Warnings ({lowStockProducts.length})</h3>
          <ul>
            {lowStockProducts.map((p) => (
              <li key={p.id}>
                <span>{p.name}</span>
                <StatusBadge status={p.stock <= 0 ? 'Out of stock' : 'Low stock'} />
                <b>{p.stock} units left</b>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section className="box" aria-labelledby="inv-adj-title">
        <h3 id="inv-adj-title">Manual Stock Adjustment</h3>
        {mine.products.length === 0 ? (
          <p className="muted">Add a product first to manage inventory.</p>
        ) : (
          <form onSubmit={submitAdjustment} className="form-row" style={{ alignItems: 'end', marginTop: 12 }}>
            <div className="form-field">
              <label htmlFor="inv-prod">Product</label>
              <select id="inv-prod" value={productId || mine.products[0]?.id || ''} onChange={(e) => setProductId(e.target.value)}>
                {mine.products.map((p) => (
                  <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>
                ))}
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="inv-reason">Movement Type</label>
              <select id="inv-reason" value={reason} onChange={(e) => setReason(e.target.value)}>
                <option value="Addition">Stock Addition (+)</option>
                <option value="Reduction">Stock Reduction (−)</option>
                <option value="Manual Adjustment">Manual Adjustment (+/-)</option>
              </select>
            </div>
            <div className="form-field">
              <label htmlFor="inv-qty">Quantity</label>
              <input id="inv-qty" type="number" step="1" value={delta} onChange={(e) => setDelta(e.target.value)} />
            </div>
            <div className="form-field">
              <label htmlFor="inv-note">Note (optional)</label>
              <input id="inv-note" value={note} onChange={(e) => setNote(e.target.value)} placeholder="Restock shipment / audit" />
            </div>
            <button type="submit" className="button button-lime">Update Stock</button>
          </form>
        )}
      </section>

      <section className="box" aria-labelledby="inv-log-title">
        <div className="section-heading" style={{ marginBottom: 14 }}>
          <h3 id="inv-log-title">Inventory Movement History ({logs.length})</h3>
          <div className="chip-row">
            {['All', 'Addition', 'Reduction', 'Sale', 'Return/Cancel', 'Manual Adjustment'].map((r) => (
              <button key={r} type="button" className={`chip ${filterReason === r ? 'chip-on' : ''}`} onClick={() => setFilterReason(r)}>{r}</button>
            ))}
          </div>
        </div>

        {logs.length === 0 ? (
          <EmptyState title="No inventory movements recorded yet" message="Stock additions, reductions, sales, and cancellations will be tracked here." />
        ) : (
          <div className="table-scroll">
            <table className="data-table" data-testid="inventory-logs-table">
              <thead>
                <tr><th>Date</th><th>Product</th><th>Reason</th><th>Change</th><th>Previous → New</th><th>Note</th></tr>
              </thead>
              <tbody>
                {logs.map((l) => (
                  <tr key={l.id}>
                    <td>{formatDate(l.createdAt)}</td>
                    <td><strong>{l.productName || l.productId}</strong></td>
                    <td><span className="badge badge-processing">{l.reason}</span></td>
                    <td style={{ fontWeight: 700, color: l.changeQty >= 0 ? '#2a9d4b' : '#e63946' }}>
                      {l.changeQty > 0 ? `+${l.changeQty}` : l.changeQty}
                    </td>
                    <td>{l.previousStock} → <strong>{l.newStock}</strong></td>
                    <td className="muted">{l.note || l.referenceId || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
