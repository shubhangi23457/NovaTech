import { memo } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../hooks/useCart.js';
import { useWishlist } from '../hooks/useWishlist.js';
import { useCompare } from '../hooks/useCompare.js';
import { useToast } from '../hooks/useToast.js';
import { formatCurrency } from '../utils/formatCurrency.js';
import { CompareIcon, HeartIcon, StarIcon } from './Icons.jsx';
import { PLACEHOLDER_IMAGE, onSellerImageError } from '../utils/image.js';

export const onImageError = onSellerImageError; // swaps a broken image for the (base-path aware) placeholder

// memo: a card only re-renders when its own product changes, not when the whole grid does
function ProductCard({ product }) {
  const { addToCart } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { toggleCompare, isCompared } = useCompare();
  const { showToast } = useToast();
  const saved = isInWishlist(product.id);
  const compared = isCompared(product.id);

  const handleAdd = () => {
    const res = addToCart(product, 1);
    showToast(res.ok ? `${product.name} added to cart.` : res.reason === 'out-of-stock' ? 'Sorry, this item is out of stock.' : 'This product is unavailable.');
  };
  const handleWish = () => {
    const added = toggleWishlist(product);
    showToast(added ? 'Saved to your wishlist.' : 'Removed from your wishlist.');
  };
  const handleCompare = () => {
    const res = toggleCompare(product);
    if (!res.ok && res.reason === 'limit') showToast('You can compare up to 4 products at a time.');
    else if (res.ok) showToast(res.added ? `${product.name} added to compare.` : `${product.name} removed from compare.`);
  };

  const stockText = !product.inStock
    ? 'Out of stock'
    : product.stock != null && product.stock <= 5
      ? `Only ${product.stock} left`
      : 'In stock';

  return (
    <article className="product-card" data-testid="product-card">
      <button
        type="button"
        className={`product-wish wishlist-btn ${saved ? 'saved' : ''}`}
        onClick={handleWish}
        aria-pressed={saved}
        aria-label={saved ? `Remove ${product.name} from wishlist` : `Save ${product.name} to wishlist`}
      >
        <HeartIcon filled={saved} width="18" height="18" />
      </button>
      <button
        type="button"
        className={`product-compare-btn ${compared ? 'active' : ''}`}
        onClick={handleCompare}
        aria-pressed={compared}
        aria-label={compared ? `Remove ${product.name} from compare` : `Compare ${product.name}`}
        title={compared ? 'Remove from comparison' : 'Add to comparison'}
      >
        <CompareIcon width="15" height="15" />
      </button>
      <Link to={`/products/${product.id}`} className="product-image" aria-label={`View details for ${product.name}`}>
        <img src={product.image || PLACEHOLDER_IMAGE} alt={product.name} loading="lazy" decoding="async" onError={onImageError} />
        {(product.activeOffer || product.discount >= 10) && (
          <span className="product-label">{product.activeOffer ? product.activeOffer.label : `${product.discount}% OFF`}</span>
        )}
        <span className="quick-view">View Details ↗</span>
      </Link>
      <div className="product-info">
        <div className="product-meta">
          <small>{product.category}</small>
          {product.rating != null && (
            <span className="product-stars"><StarIcon /> <b>{product.rating.toFixed(1)}</b></span>
          )}
        </div>
        <h3><Link to={`/products/${product.id}`}>{product.name}</Link></h3>
        <div className={`card-stock ${product.inStock ? (product.stock != null && product.stock <= 5 ? 'low' : 'in') : 'out'}`}>
          {stockText}
        </div>
        <div className="price-row">
          <strong>{formatCurrency(product.price)}</strong>
          {product.oldPrice && <del>{formatCurrency(product.oldPrice)}</del>}
          <button
            type="button"
            className="card-cart add-to-cart"
            onClick={handleAdd}
            disabled={!product.inStock}
            aria-label={product.inStock ? `Add ${product.name} to cart` : `${product.name} is out of stock`}
          >
            +
          </button>
        </div>
      </div>
    </article>
  );
}

export default memo(ProductCard);
