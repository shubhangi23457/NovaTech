import { useMemo } from 'react';
import { Link } from 'react-router-dom';
import { useProducts } from '../hooks/useProducts.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { CATALOG_CATEGORIES } from '../services/productService.js';
import { formatCategory } from '../utils/categories.js';
import { PLACEHOLDER_IMAGE } from '../utils/image.js';
import { onImageError } from '../components/ProductCard.jsx';
import { ChevronRightIcon, GridIcon } from '../components/Icons.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';

export default function Categories() {
  useDocumentTitle('Categories');
  const { products, loading, error, refetch } = useProducts();

  const categories = useMemo(() => {
    const map = new Map();
    const fallbackNames = [...new Set(CATALOG_CATEGORIES.map(formatCategory))];
    for (const name of fallbackNames) {
      map.set(name, { name, count: 0, image: '' });
    }
    for (const p of products) {
      const name = p.category || 'Other';
      const entry = map.get(name) || { name, count: 0, image: '' };
      entry.count += 1;
      if (!entry.image && (p.image || p.images?.[0])) {
        entry.image = p.image || p.images[0];
      }
      map.set(name, entry);
    }
    return [...map.values()].filter((c) => products.length === 0 || c.count > 0);
  }, [products]);

  return (
    <div className="section-wrap categories-page-wrap">
      <div className="section-heading categories-page-head">
        <div>
          <p className="eyebrow"><span></span> Browse catalog</p>
          <h1>Categories</h1>
        </div>
        <Link className="text-link" to="/products">All products <span></span></Link>
      </div>

      {error ? (
        <ErrorMessage title="Could not load categories" message={error.message} onRetry={refetch} />
      ) : (
        <div className="categories-list" role="list">
          <Link to="/products" className="categories-list-row" role="listitem">
            <span className="categories-row-thumb categories-row-all" aria-hidden="true">
              <GridIcon width="22" height="22" />
            </span>
            <span className="categories-row-meta">
              <strong>All Electronics</strong>
              <small>{loading ? 'Loading…' : `${products.length} products`}</small>
            </span>
            <ChevronRightIcon className="categories-row-chevron" />
          </Link>

          {categories.map((cat) => (
            <Link
              key={cat.name}
              to={`/products?category=${encodeURIComponent(cat.name)}`}
              className="categories-list-row"
              role="listitem"
            >
              <span className="categories-row-thumb">
                <img
                  src={cat.image || PLACEHOLDER_IMAGE}
                  alt=""
                  loading="lazy"
                  onError={onImageError}
                />
              </span>
              <span className="categories-row-meta">
                <strong>{cat.name}</strong>
                <small>{loading ? 'Loading…' : `${cat.count} ${cat.count === 1 ? 'item' : 'items'}`}</small>
              </span>
              <ChevronRightIcon className="categories-row-chevron" />
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
