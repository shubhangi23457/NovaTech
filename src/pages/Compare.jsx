import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCompare } from '../hooks/useCompare.js';
import { useCart } from '../hooks/useCart.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { formatCurrency } from '../utils/formatCurrency.js';
import { extractProductSpecs } from '../utils/specs.js';
import { PLACEHOLDER_IMAGE } from '../utils/image.js';
import { onImageError } from '../components/ProductCard.jsx';
import EmptyState from '../components/EmptyState.jsx';

export default function Compare() {
  useDocumentTitle('Compare products');
  const { items, removeFromCompare, clearCompare } = useCompare();
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const [highlightDiffs, setHighlightDiffs] = useState(true);

  const specRows = useMemo(() => {
    const parsed = items.map((p) => ({ p, s: extractProductSpecs(p) }));
    const defs = [
      ['Price', ({ p }) => formatCurrency(p.price)],
      ['Discount', ({ p }) => (p.discount > 0 ? `${p.discount}% OFF` : '—')],
      ['Rating', ({ p }) => (p.rating != null ? `${p.rating.toFixed(1)} ★` : 'Not rated')],
      ['Brand', ({ p }) => p.brand || '—'],
      ['Category', ({ p }) => p.category || '—'],
      ['Availability', ({ p }) => (p.inStock ? (p.stock != null ? `In Stock (${p.stock})` : 'In Stock') : 'Out of Stock')],
      ['RAM', ({ s }) => s.ram || '—'],
      ['Storage', ({ s }) => s.storage || '—'],
      ['Processor', ({ s }) => s.processor || '—'],
      ['Battery', ({ s }) => s.battery || '—'],
      ['Display', ({ s }) => s.display || '—'],
      ['Camera', ({ s }) => s.camera || '—'],
      ['Weight', ({ p }) => (p.weight != null ? `${p.weight} g` : '—')],
      ['Dimensions', ({ p }) => (p.dimensions ? `${p.dimensions.width} × ${p.dimensions.height} × ${p.dimensions.depth} cm` : '—')],
      ['Warranty', ({ p, s }) => s.warranty || p.warranty || '—'],
    ];

    return defs
      .map(([label, getter]) => {
        const values = parsed.map(getter);
        const hasAnyData = values.some((v) => v && v !== '—' && v !== 'Not rated');
        if (!hasAnyData) return null;
        const unique = new Set(values.map((v) => String(v)));
        return { label, values, differs: items.length >= 2 && unique.size > 1 };
      })
      .filter(Boolean);
  }, [items]);

  return (
    <div className="section-wrap product-page-wrap">
      <div className="section-heading" style={{ marginBottom: 24 }}>
        <div>
          <p className="eyebrow"><span></span> Side-by-side specs</p>
          <h2>Compare Products ({items.length}/4)</h2>
        </div>
        {items.length > 0 && (
          <div className="state-actions">
            <label className="inline-check" style={{ marginTop: 0 }}>
              <input type="checkbox" checked={highlightDiffs} onChange={(e) => setHighlightDiffs(e.target.checked)} />
              Highlight differences
            </label>
            <button type="button" className="button button-outline" onClick={() => { clearCompare(); showToast('Comparison list cleared.'); }}>
              Clear all
            </button>
          </div>
        )}
      </div>

      {items.length === 0 ? (
        <EmptyState title="No products selected for comparison" message="Click the compare icon on 2 to 4 products in the catalog to inspect specs side by side.">
          <Link to="/products" className="button button-lime">Browse products <span></span></Link>
        </EmptyState>
      ) : (
        <>
          {items.length === 1 && (
            <div className="demo-notice" style={{ marginBottom: 20 }}>
              <strong>Select at least 1 more product</strong>
              <span className="muted"> Add 1 to 3 more items from the <Link to="/products" style={{ textDecoration: 'underline', fontWeight: 700 }}>catalog</Link> to compare specs side by side.</span>
            </div>
          )}

          <div className="table-scroll compare-wrap">
            <table className="data-table compare-table" data-testid="compare-table">
              <thead>
                <tr>
                  <th>Specification</th>
                  {items.map((p) => (
                    <th key={p.id} className="compare-col-head">
                      <div className="compare-head-card">
                        <Link to={`/products/${p.id}`}>
                          <img src={p.image || p.images?.[0] || PLACEHOLDER_IMAGE} alt={p.name} onError={onImageError} />
                        </Link>
                        <Link to={`/products/${p.id}`} className="compare-title">{p.name}</Link>
                        <div className="compare-head-actions">
                          <button
                            type="button"
                            className="button button-lime"
                            disabled={!p.inStock}
                            onClick={() => { const r = addToCart(p, 1); showToast(r.ok ? `${p.name} added to cart.` : 'Out of stock.'); }}
                          >
                            {p.inStock ? 'Add to cart' : 'Out of stock'}
                          </button>
                          <button
                            type="button"
                            className="button button-outline"
                            onClick={() => removeFromCompare(p.id)}
                            aria-label={`Remove ${p.name} from comparison`}
                          >
                            Remove
                          </button>
                        </div>
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {specRows.map((row) => (
                  <tr key={row.label} className={highlightDiffs && row.differs ? 'compare-diff-row' : ''}>
                    <th>{row.label}{highlightDiffs && row.differs && <span className="diff-dot" title="Differs across products">•</span>}</th>
                    {row.values.map((val, idx) => (
                      <td key={`${row.label}-${items[idx].id}`}>{val}</td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
