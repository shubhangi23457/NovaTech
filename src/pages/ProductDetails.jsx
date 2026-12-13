import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { useProduct, useProducts } from '../hooks/useProducts.js';
import { useCart } from '../hooks/useCart.js';
import { useWishlist } from '../hooks/useWishlist.js';
import { useCompare } from '../hooks/useCompare.js';
import { useToast } from '../hooks/useToast.js';
import { useAuth } from '../hooks/useAuth.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useRecentlyViewed } from '../hooks/useRecentlyViewed.js';
import { usePlatformData } from '../hooks/usePlatformData.js';
import { evaluateAchievements } from '../services/accountService.js';
import { getSimilarProducts } from '../services/recommendationService.js';
import { getPriceAnalysis, getUserPriceAlerts, recordPriceObservation, removePriceAlert, savePriceAlert } from '../services/priceHistoryService.js';
import { addProductReview, getProductReviews, toggleReviewHelpful } from '../services/reviewService.js';
import { formatCurrency } from '../utils/formatCurrency.js';
import { formatDate } from '../utils/formatDate.js';
import { extractProductSpecs } from '../utils/specs.js';
import { MAX_QTY } from '../context/CartContext.jsx';
import LoadingSpinner from '../components/LoadingSpinner.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import EmptyState from '../components/EmptyState.jsx';
import ProductGrid from '../components/ProductGrid.jsx';
import PriceHistoryChart from '../components/PriceHistoryChart.jsx';
import { CompareIcon, HeartIcon, RefreshIcon, ShieldIcon, StarIcon, TruckIcon } from '../components/Icons.jsx';
import { onImageError } from '../components/ProductCard.jsx';
import { PLACEHOLDER_IMAGE, compressImageFile } from '../utils/image.js';

function Specs({ p }) {
  const s = extractProductSpecs(p);
  const rows = [
    ['Brand', p.brand],
    ['Category', p.category],
    ['SKU', p.sku],
    ['RAM', s.ram],
    ['Storage', s.storage],
    ['Processor', s.processor],
    ['Battery', s.battery],
    ['Display', s.display],
    ['Camera', s.camera],
    ['Weight', p.weight != null ? `${p.weight} g` : ''],
    ['Dimensions', p.dimensions ? `${p.dimensions.width} × ${p.dimensions.height} × ${p.dimensions.depth} cm` : ''],
    ['Warranty', s.warranty || p.warranty],
    ['Shipping', p.shipping],
    ['Returns', p.returnPolicy],
    ['Availability', p.availability || (p.inStock ? 'In Stock' : 'Out of Stock')],
  ].filter(([, v]) => v);
  if (!rows.length) return null;
  return (
    <div style={{ borderTop: '1px solid var(--line)', paddingTop: 20, marginTop: 20 }}>
      <h3>Product Specifications</h3>
      <table className="spec-table"><tbody>{rows.map(([k, v]) => <tr key={k}><td>{k}</td><td>{v}</td></tr>)}</tbody></table>
    </div>
  );
}

export default function ProductDetails() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { product, loading, error, refetch } = useProduct(id);
  const { products } = useProducts();
  const { addToCart } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { toggleCompare, isCompared } = useCompare();
  const { showToast } = useToast();
  const { user, isAuthenticated } = useAuth();
  const { trackView } = useRecentlyViewed();
  usePlatformData(); // re-render when reviews/priceHistory/alerts update

  const [qty, setQty] = useState(1);
  const [imgIndex, setImgIndex] = useState(0);
  const [selectedVariantId, setSelectedVariantId] = useState('');
  const [reviewSort, setReviewSort] = useState('newest');
  const [revRating, setRevRating] = useState(5);
  const [revTitle, setRevTitle] = useState('');
  const [revComment, setRevComment] = useState('');
  const [revImages, setRevImages] = useState([]);
  const [revError, setRevError] = useState('');
  const [alertPrice, setAlertPrice] = useState('');
  const revFileRef = useRef(null);

  useDocumentTitle(product ? product.name : error?.kind === 'notfound' ? 'Product not found' : 'Product');

  useEffect(() => {
    setQty(1);
    setImgIndex(0);
    setSelectedVariantId('');
    setRevError('');
    setRevTitle('');
    setRevComment('');
    setRevImages([]);
  }, [id]);

  useEffect(() => {
    if (!product) return;
    trackView(product);
    recordPriceObservation(product, 'viewed');
    setAlertPrice(String(Math.max(1, Math.round(product.price * 0.9))));
    if (product.variants?.length) {
      setSelectedVariantId((cur) => (product.variants.some((v) => v.id === cur) ? cur : product.variants[0].id));
    }
    if (user) evaluateAchievements(user.id, { explored: true });
  }, [product, user, trackView]);

  const variants = product?.variants || [];
  const activeVariant = useMemo(
    () => variants.find((v) => v.id === selectedVariantId) || null,
    [variants, selectedVariantId]
  );

  const effectivePrice = activeVariant && Number(activeVariant.price) > 0 ? Number(activeVariant.price) : product?.price;
  const effectiveStock = activeVariant ? Number(activeVariant.stock) : product?.stock;
  const effectiveInStock = activeVariant ? effectiveStock > 0 : product?.inStock;
  const displayImages = useMemo(() => {
    if (!product) return [];
    const base = product.images || [];
    if (activeVariant?.image && !base.includes(activeVariant.image)) return [activeVariant.image, ...base];
    return base;
  }, [product, activeVariant]);

  const priceAnalysis = useMemo(
    () => (product ? getPriceAnalysis(product.id, effectivePrice) : null),
    [product, effectivePrice]
  );
  const existingAlert = useMemo(
    () => (user && product ? getUserPriceAlerts(user.id).find((a) => a.productId === product.id) : null),
    [user, product]
  );
  const reviewData = useMemo(
    () => (product ? getProductReviews(product.id, product.reviews, user?.id, reviewSort) : null),
    [product, user, reviewSort]
  );
  const similar = useMemo(
    () => (product ? getSimilarProducts({ product, products, limit: 4 }) : []),
    [products, product]
  );

  if (loading) return <div className="section-wrap product-page-wrap"><LoadingSpinner label="Loading product…" /></div>;
  if (error?.kind === 'notfound') {
    return (
      <div className="section-wrap product-page-wrap">
        <EmptyState title="Product not found" message="The requested item could not be located in our catalog.">
          <Link to="/products" className="button button-lime">Back to catalog</Link>
        </EmptyState>
      </div>
    );
  }
  if (error) return <div className="section-wrap product-page-wrap"><ErrorMessage title="We couldn’t load this product" message={error.message} onRetry={refetch} /></div>;

  const saved = isInWishlist(product.id);
  const compared = isCompared(product.id);

  const add = () => {
    const r = addToCart(product, qty, activeVariant);
    showToast(r.ok ? `${qty} × ${product.name} added to cart.` : 'Sorry, this item is out of stock.');
    return r.ok;
  };

  const onReviewImages = async (e) => {
    const files = [...(e.target.files || [])].slice(0, 3 - revImages.length);
    e.target.value = '';
    for (const file of files) {
      try {
        const url = await compressImageFile(file);
        setRevImages((prev) => [...prev, url].slice(0, 3));
      } catch (err) {
        setRevError(err.message);
      }
    }
  };

  const submitReview = (e) => {
    e.preventDefault();
    setRevError('');
    const res = addProductReview(product.id, user, {
      rating: revRating,
      title: revTitle,
      comment: revComment,
      images: revImages,
    });
    if (!res.ok) {
      setRevError(res.error);
      return;
    }
    setRevTitle('');
    setRevComment('');
    setRevImages([]);
    showToast('Thank you! Your review has been posted.');
  };

  const handleSetAlert = (e) => {
    e.preventDefault();
    if (!isAuthenticated) { navigate('/login'); return; }
    const savedAlert = savePriceAlert(user.id, { ...product, price: effectivePrice }, alertPrice);
    if (!savedAlert) { showToast('Enter a valid target price.'); return; }
    showToast(`Price alert set for ${formatCurrency(savedAlert.targetPrice)}.`);
  };

  const shownRating = reviewData?.averageRating ?? product.rating;
  const shownCount = reviewData?.total ?? product.reviews.length;

  return (
    <div className="section-wrap product-page-wrap">
      <div className="product-detail-layout">
        <div className="product-gallery">
          <div className="product-gallery-mobile-actions mobile-only">
            <button
              type="button"
              className={`circle-button wishlist-btn ${saved ? 'saved' : ''}`}
              aria-pressed={saved}
              aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'}
              onClick={() => showToast(toggleWishlist(product) ? 'Saved to your wishlist.' : 'Removed from your wishlist.')}
            >
              <HeartIcon filled={saved} width="18" height="18" />
            </button>
            <button
              type="button"
              className={`circle-button ${compared ? 'chip-on' : ''}`}
              aria-pressed={compared}
              aria-label={compared ? 'Remove from comparison' : 'Add to comparison'}
              onClick={() => {
                const res = toggleCompare(product);
                if (!res.ok && res.reason === 'limit') showToast('You can compare up to 4 products.');
                else if (res.ok) showToast(res.added ? 'Added to comparison.' : 'Removed from comparison.');
              }}
            >
              <CompareIcon width="16" height="16" />
            </button>
          </div>
          <img
            src={activeVariant?.image && imgIndex === 0 ? activeVariant.image : (displayImages[imgIndex] || product.image || PLACEHOLDER_IMAGE)}
            alt={product.name}
            onError={onImageError}
          />
          {displayImages.length > 1 && (
            <div className="gallery-thumbs">
              {displayImages.slice(0, 6).map((src, i) => (
                <button key={`${src}-${i}`} type="button" className={i === imgIndex ? 'active' : ''} onClick={() => setImgIndex(i)} aria-label={`Show image ${i + 1}`} aria-pressed={i === imgIndex}>
                  <img src={src} alt="" loading="lazy" onError={onImageError} />
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="product-detail-info">
          <p className="eyebrow"><span></span> {product.category}{product.brand ? ` · ${product.brand}` : ''}</p>
          <h1>{product.name}</h1>
          {shownRating != null && (
            <div className="rating" style={{ marginBottom: 16 }}>
              <StarIcon /> <b>{Number(shownRating).toFixed(1)}</b> <small>({shownCount} customer review{shownCount === 1 ? '' : 's'})</small>
            </div>
          )}
          <div className="price-line">
            <strong>{formatCurrency(effectivePrice)}</strong>
            {product.oldPrice && <del>{formatCurrency(product.oldPrice)}</del>}
            {product.discount > 0 && <mark>{product.activeOffer ? product.activeOffer.label : `${product.discount}% OFF`}</mark>}
          </div>
          <p className="muted" style={{ lineHeight: 1.7, fontSize: 14 }}>{product.description}</p>
          <p className={`stock-note ${effectiveInStock ? 'in' : 'out'}`}>
            {effectiveInStock ? (effectiveStock != null && effectiveStock <= 10 ? `Only ${effectiveStock} left in stock` : 'In stock') : 'Out of stock'}
          </p>

          {variants.length > 0 && (
            <div className="variant-picker" aria-label="Product variants">
              <strong style={{ fontSize: 12 }}>Select Configuration:</strong>
              <div className="chip-row" style={{ marginTop: 8 }}>
                {variants.map((v) => {
                  const label = [v.color, v.ram, v.storage, v.size].filter(Boolean).join(' / ') || v.label || 'Option';
                  const active = v.id === activeVariant?.id;
                  return (
                    <button
                      key={v.id}
                      type="button"
                      className={`chip ${active ? 'chip-on' : ''}`}
                      aria-pressed={active}
                      onClick={() => { setSelectedVariantId(v.id); setImgIndex(0); }}
                    >
                      {label} · {formatCurrency(v.price)}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="product-perks mobile-only">
            <div><TruckIcon /> <span>{product.shipping || 'Free express delivery on orders above ₹999'}</span></div>
            <div><ShieldIcon /> <span>{product.warranty || '1 Year Official Manufacturer Warranty'}</span></div>
            <div><RefreshIcon /> <span>{product.returnPolicy || '14 Days Easy Replacement & Return'}</span></div>
          </div>

          <div className="product-detail-actions" style={{ display: 'flex', alignItems: 'center', gap: 12, margin: '24px 0', flexWrap: 'wrap' }}>
            <div className="qty-control product-action-qty" style={{ height: 42 }}>
              <button type="button" onClick={() => setQty((q) => Math.max(1, q - 1))} aria-label="Decrease quantity" style={{ width: 36, height: '100%', fontSize: 18 }}>−</button>
              <span style={{ width: 40, fontSize: 14 }} aria-live="polite">{qty}</span>
              <button type="button" onClick={() => setQty((q) => Math.min(MAX_QTY, q + 1))} aria-label="Increase quantity" style={{ width: 36, height: '100%', fontSize: 18 }}>+</button>
            </div>
            <button type="button" className="button button-lime product-action-add" disabled={!effectiveInStock} onClick={add} style={{ flex: 1, minWidth: 140 }}>Add to Cart <span>+</span></button>
            <button type="button" className="button button-dark product-action-buy" disabled={!effectiveInStock} onClick={() => { if (add()) navigate('/checkout'); }}>Buy Now</button>
            <button type="button" className={`circle-button wishlist-btn product-action-wish ${saved ? 'saved' : ''}`} aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => showToast(toggleWishlist(product) ? 'Saved to your wishlist.' : 'Removed from your wishlist.')}>
              <HeartIcon filled={saved} width="18" height="18" />
            </button>
            <button
              type="button"
              className={`button button-outline product-action-compare ${compared ? 'chip-on' : ''}`}
              aria-pressed={compared}
              onClick={() => {
                const res = toggleCompare(product);
                if (!res.ok && res.reason === 'limit') showToast('You can compare up to 4 products.');
                else if (res.ok) showToast(res.added ? 'Added to comparison.' : 'Removed from comparison.');
              }}
            >
              <CompareIcon width="16" height="16" /> {compared ? 'Comparing' : 'Compare'}
            </button>
          </div>

          <Specs p={product} />
        </div>
      </div>

      {/* Price History, Drop Predictor & Price Alert */}
      {priceAnalysis && (
        <section className="box" style={{ marginTop: 40 }} aria-labelledby="price-history-title">
          <div className="section-heading" style={{ marginBottom: 14 }}>
            <div>
              <p className="eyebrow"><span></span> Price tracker</p>
              <h2 id="price-history-title" style={{ fontSize: 22 }}>Price History &amp; Drop Predictor</h2>
            </div>
            <span className="badge badge-processing">{priceAnalysis.signal}</span>
          </div>

          <div className="price-summary-strip">
            <div><small className="muted">Current Price</small><strong>{formatCurrency(priceAnalysis.currentPrice ?? effectivePrice)}</strong></div>
            <div><small className="muted">Previous Recorded</small><strong>{priceAnalysis.previousPrice != null ? formatCurrency(priceAnalysis.previousPrice) : 'No prior change'}</strong></div>
            {priceAnalysis.sufficientData && (
              <>
                <div><small className="muted">Lowest Recorded</small><strong>{formatCurrency(priceAnalysis.minPrice)}</strong></div>
                <div><small className="muted">Average Price</small><strong>{formatCurrency(priceAnalysis.avgPrice)}</strong></div>
              </>
            )}
          </div>

          <p className="muted" style={{ marginTop: 10 }}>{priceAnalysis.message}</p>
          <PriceHistoryChart points={priceAnalysis.points} />

          <form className="price-alert-form" onSubmit={handleSetAlert}>
            <label htmlFor="price-alert-input" style={{ fontWeight: 700, fontSize: 13 }}>
              Price Drop Alert (notify me at ₹):
            </label>
            <input
              id="price-alert-input"
              type="number"
              min="1"
              value={alertPrice}
              onChange={(e) => setAlertPrice(e.target.value)}
            />
            <button type="submit" className="button button-outline" style={{ minHeight: 40 }}>
              {existingAlert ? 'Update Alert' : 'Set Price Alert'}
            </button>
            {existingAlert && (
              <button
                type="button"
                className="link-button"
                onClick={() => { removePriceAlert(user.id, product.id); showToast('Price alert removed.'); }}
              >
                Remove active alert ({formatCurrency(existingAlert.targetPrice)})
              </button>
            )}
          </form>
        </section>
      )}

      {/* Advanced Product Reviews */}
      <section style={{ marginTop: 50 }} aria-labelledby="reviews-title">
        <div className="section-heading" style={{ marginBottom: 20 }}>
          <div>
            <p className="eyebrow"><span></span> Verified feedback</p>
            <h2 id="reviews-title">Customer Reviews ({shownCount})</h2>
          </div>
          <select aria-label="Sort reviews" value={reviewSort} onChange={(e) => setReviewSort(e.target.value)} className="sort-select">
            <option value="newest">Newest first</option>
            <option value="oldest">Oldest first</option>
            <option value="highest">Highest rated</option>
            <option value="lowest">Lowest rated</option>
          </select>
        </div>

        <div className="reviews-summary-grid">
          <div className="box rating-overview-box">
            <div className="rating-big">{shownRating != null ? Number(shownRating).toFixed(1) : '—'}</div>
            <div className="muted">{shownCount} rating{shownCount === 1 ? '' : 's'}</div>
            <div className="rating-bars">
              {[5, 4, 3, 2, 1].map((star) => {
                const count = reviewData?.distribution?.[star] || 0;
                const pct = shownCount ? Math.round((count / shownCount) * 100) : 0;
                return (
                  <div key={star} className="rating-bar-row">
                    <span>{star}★</span>
                    <div className="rating-bar-track"><div className="rating-bar-fill" style={{ width: `${pct}%` }} /></div>
                    <small>{count}</small>
                  </div>
                );
              })}
            </div>
          </div>

          <div className="box">
            <h3>Write a Review</h3>
            {!isAuthenticated ? (
              <p className="muted">Please <Link to="/login" style={{ textDecoration: 'underline', fontWeight: 700 }}>sign in</Link> to submit a review.</p>
            ) : reviewData?.userAlreadyReviewed ? (
              <p className="muted">You have already reviewed this product. Thank you for your feedback!</p>
            ) : (
              <form className="form-stack" onSubmit={submitReview} noValidate style={{ marginTop: 12 }}>
                {revError && <div className="form-alert" role="alert">{revError}</div>}
                <div className="form-row">
                  <div className="form-field">
                    <label htmlFor="rev-rating">Rating</label>
                    <select id="rev-rating" value={revRating} onChange={(e) => setRevRating(Number(e.target.value))}>
                      {[5, 4, 3, 2, 1].map((n) => <option key={n} value={n}>{n} Star{n > 1 ? 's' : ''}</option>)}
                    </select>
                  </div>
                  <div className="form-field">
                    <label htmlFor="rev-title">Headline (optional)</label>
                    <input id="rev-title" value={revTitle} onChange={(e) => setRevTitle(e.target.value)} placeholder="Summarize your experience" />
                  </div>
                </div>
                <div className="form-field">
                  <label htmlFor="rev-comment">Review</label>
                  <textarea id="rev-comment" rows={3} value={revComment} onChange={(e) => setRevComment(e.target.value)} placeholder="Share performance, build quality, battery life…" />
                </div>
                <div>
                  <button type="button" className="button button-outline" onClick={() => revFileRef.current?.click()} disabled={revImages.length >= 3} style={{ minHeight: 36, fontSize: 12 }}>
                    + Upload review photos ({revImages.length}/3)
                  </button>
                  <input ref={revFileRef} type="file" accept="image/*" multiple hidden onChange={onReviewImages} />
                  {revImages.length > 0 && (
                    <div className="photo-strip" style={{ marginTop: 10 }}>
                      {revImages.map((src, i) => (
                        <div key={i} className="photo-thumb" style={{ width: 64, height: 64 }}>
                          <img src={src} alt={`Review upload ${i + 1}`} />
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <button type="submit" className="button button-lime" style={{ alignSelf: 'flex-start' }}>Submit Review</button>
              </form>
            )}
          </div>
        </div>

        {reviewData?.reviews?.length > 0 ? (
          <ul className="review-list" style={{ marginTop: 20 }}>
            {reviewData.reviews.map((r) => (
              <li key={r.id} className="review">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <div>
                    <strong>{r.reviewerName || 'Buyer'}</strong>{' '}
                    <span className="muted">· {r.rating}/5 ★</span>{' '}
                    {r.verifiedPurchase && <span className="badge badge-delivered">Verified Purchase</span>}
                  </div>
                  <small className="muted">{formatDate(r.createdAt)}</small>
                </div>
                {r.title && <div style={{ fontWeight: 700, marginTop: 6 }}>{r.title}</div>}
                <p>{r.comment}</p>
                {Array.isArray(r.images) && r.images.length > 0 && (
                  <div className="review-photos">
                    {r.images.map((src, idx) => <img key={idx} src={src} alt="Customer review photo" />)}
                  </div>
                )}
                {!r.isBaseline && (
                  <div style={{ marginTop: 10 }}>
                    <button
                      type="button"
                      className={`chip ${r.votedHelpful ? 'chip-on' : ''}`}
                      onClick={() => {
                        const res = toggleReviewHelpful(product.id, r.id, user?.id);
                        if (!res.ok) showToast(res.error);
                      }}
                    >
                      Helpful ({r.helpfulCount || 0})
                    </button>
                  </div>
                )}
              </li>
            ))}
          </ul>
        ) : (
          <p className="muted" style={{ marginTop: 16 }}>No customer reviews yet. Be the first to review this product.</p>
        )}
      </section>

      {similar.length > 0 && (
        <section style={{ marginTop: 60 }}>
          <div className="section-heading"><h2>Similar Products</h2></div>
          <ProductGrid products={similar} />
        </section>
      )}
    </div>
  );
}
