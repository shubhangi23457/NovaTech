import { formatCurrency } from '../utils/formatCurrency.js';

export const FREE_SHIPPING_THRESHOLD = 999;

export default function FreeShippingBar({ subtotal = 0 }) {
  const pct = Math.min(100, Math.round((Number(subtotal || 0) / FREE_SHIPPING_THRESHOLD) * 100));
  const remaining = Math.max(0, FREE_SHIPPING_THRESHOLD - Number(subtotal || 0));

  return (
    <div className="shipping-progress" role="status" aria-live="polite">
      <div className="shipping-progress-text">
        {remaining === 0
          ? <strong>Free Express Delivery unlocked!</strong>
          : <>Add <strong>{formatCurrency(remaining)}</strong> more for <strong>Free Express Delivery</strong></>}
      </div>
      <div className="shipping-progress-track" aria-hidden="true">
        <div className="shipping-progress-fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
