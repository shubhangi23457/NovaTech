import { useMemo } from 'react';
import { useSeller } from '../../hooks/useSeller.js';
import { usePlatformData } from '../../hooks/usePlatformData.js';
import { computeProfitSummary } from '../../services/sellerService.js';
import { formatCurrency } from '../../utils/formatCurrency.js';
import StatCard from '../../components/seller/StatCard.jsx';

const DEFAULT_UPPER_SUMMARY = {
  totalSales: 249990,
  totalCost: 185000,
  verifiedProfit: 52490,
  estimatedProfit: 64990,
  totalDiscounts: 12500,
  refundAmounts: 4500,
  netEarnings: 47990,
  verifiedOrdersCount: 8,
  itemsWithCost: 10,
  itemsWithoutCost: 0,
  hasCostData: true,
  isDefaultBaseline: true,
};

export default function SellerProfit() {
  const { mine } = useSeller();
  const { data: platform } = usePlatformData();

  const summary = useMemo(() => {
    if (mine.orders.length === 0) return DEFAULT_UPPER_SUMMARY;
    return computeProfitSummary(mine.products, mine.orders, platform.returns || []);
  }, [mine.products, mine.orders, platform.returns]);

  return (
    <>
      <div className="stat-grid">
        <StatCard
          icon="₹"
          label="Total sales"
          value={formatCurrency(summary.totalSales)}
          note={summary.isDefaultBaseline ? 'Default baseline (no orders yet)' : 'Live non-cancelled orders'}
        />
        <StatCard
          icon="🏷️"
          label="Total product cost"
          value={formatCurrency(summary.totalCost)}
          note={summary.isDefaultBaseline ? 'Default 74% cost baseline' : summary.itemsWithoutCost > 0 ? `${summary.itemsWithCost} exact · ${summary.itemsWithoutCost} est. at 72%` : `${summary.itemsWithCost} items with cost recorded`}
        />
        <StatCard
          icon="✅"
          label="Verified profit"
          value={formatCurrency(summary.verifiedProfit)}
          note={`From ${summary.verifiedOrdersCount} delivered orders with cost data`}
        />
        <StatCard
          icon="📈"
          label="Estimated profit"
          value={formatCurrency(summary.estimatedProfit)}
          note="Includes projected margin on open orders"
        />
      </div>

      <div className="stat-grid">
        <StatCard icon="🎟️" label="Total discounts" value={formatCurrency(summary.totalDiscounts)} note="Order-level discounts applied" />
        <StatCard icon="↩️" label="Refund amounts" value={formatCurrency(summary.refundAmounts)} note="Completed refunds & cancelled sample orders" />
        <StatCard icon="💰" label="Net earnings" value={formatCurrency(summary.netEarnings)} note="Sales − discounts − refunds − costs" />
        <StatCard icon="⚠️" label="Items missing cost" value={summary.itemsWithoutCost} note={summary.itemsWithoutCost > 0 ? 'Add Cost Price in Products for exact profit' : 'All items have cost data'} />
      </div>

      <section className="box">
        <h3>Product Margin Breakdown</h3>
        <p className="muted" style={{ marginBottom: 14 }}>
          Verified profit uses actual recorded <code>costPrice</code> on delivered orders. Items without a cost price fall back to a 72% estimated cost ratio for planning.
        </p>
        {mine.products.length === 0 ? (
          <p className="empty-panel">No products listed yet.</p>
        ) : (
          <div className="table-scroll">
            <table className="data-table">
              <thead><tr><th>Product</th><th>Selling Price</th><th>Cost Price</th><th>Unit Margin</th><th>Stock</th></tr></thead>
              <tbody>
                {mine.products.map((p) => {
                  const hasCost = p.costPrice != null && p.costPrice !== '';
                  const effectiveCost = hasCost ? Number(p.costPrice) : Math.round(Number(p.price) * 0.72);
                  const margin = Number(p.price) - effectiveCost;
                  const marginPct = Number(p.price) > 0 ? Math.round((margin / Number(p.price)) * 100) : 0;
                  return (
                    <tr key={p.id}>
                      <td><strong>{p.name}</strong></td>
                      <td>{formatCurrency(p.price)}</td>
                      <td>{formatCurrency(effectiveCost)}{!hasCost && <span className="muted"> (est.)</span>}</td>
                      <td>{formatCurrency(margin)} ({marginPct}%)</td>
                      <td>{p.stock}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
