import { useMemo, useState } from 'react';
import { formatCurrency } from '../../utils/formatCurrency.js';
import Modal from '../Modal.jsx';

export default function BulkPriceModal({ open, onClose, products = [], onApply }) {
  const [mode, setMode] = useState('percent'); // 'percent' | 'fixed'
  const [amount, setAmount] = useState('10');
  const [direction, setDirection] = useState('decrease'); // 'decrease' | 'increase'

  const preview = useMemo(() => {
    const val = Number(amount);
    const sign = direction === 'decrease' ? -1 : 1;
    return products.map((p) => {
      const cur = Number(p.price);
      let next = cur;
      if (Number.isFinite(val) && val > 0) {
        next = mode === 'percent' ? Math.round(cur * (1 + (sign * val) / 100)) : Math.round(cur + sign * val);
      }
      return { id: p.id, name: p.name, current: cur, next, valid: next >= 1 };
    });
  }, [products, mode, amount, direction]);

  const allValid = preview.length > 0 && preview.every((p) => p.valid);

  const submit = (e) => {
    e.preventDefault();
    if (!allValid) return;
    onApply(preview.map((p) => ({ id: p.id, price: p.next })));
    onClose();
  };

  return (
    <Modal open={open} title={`Bulk Price Update (${products.length} selected)`} onClose={onClose}>
      <form onSubmit={submit} style={{ display: 'grid', gap: 14 }}>
        <div className="form-row">
          <div className="form-field">
            <label htmlFor="bulk-dir">Action</label>
            <select id="bulk-dir" value={direction} onChange={(e) => setDirection(e.target.value)}>
              <option value="decrease">Decrease prices</option>
              <option value="increase">Increase prices</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="bulk-mode">Type</label>
            <select id="bulk-mode" value={mode} onChange={(e) => setMode(e.target.value)}>
              <option value="percent">Percentage (%)</option>
              <option value="fixed">Fixed amount (₹)</option>
            </select>
          </div>
          <div className="form-field">
            <label htmlFor="bulk-amt">{mode === 'percent' ? 'Percent (%)' : 'Amount (₹)'}</label>
            <input id="bulk-amt" type="number" min="1" step="1" value={amount} onChange={(e) => setAmount(e.target.value)} />
          </div>
        </div>

        <div className="table-scroll" style={{ maxHeight: 240 }}>
          <table className="data-table">
            <thead><tr><th>Product</th><th>Current</th><th>New Price</th></tr></thead>
            <tbody>
              {preview.map((r) => (
                <tr key={r.id}>
                  <td>{r.name}</td>
                  <td>{formatCurrency(r.current)}</td>
                  <td style={{ color: r.valid ? 'inherit' : '#e63946', fontWeight: 700 }}>
                    {r.valid ? formatCurrency(r.next) : 'Invalid (≤ ₹0)'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="state-actions" style={{ justifyContent: 'flex-start' }}>
          <button type="submit" className="button button-lime" disabled={!allValid}>Apply price changes</button>
          <button type="button" className="button button-outline" onClick={onClose}>Cancel</button>
        </div>
      </form>
    </Modal>
  );
}
