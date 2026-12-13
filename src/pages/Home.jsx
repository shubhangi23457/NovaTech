import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useProducts } from '../hooks/useProducts.js';
import { useAuth } from '../hooks/useAuth.js';
import { useCart } from '../hooks/useCart.js';
import { useWishlist } from '../hooks/useWishlist.js';
import { useToast } from '../hooks/useToast.js';
import { useDocumentTitle } from '../hooks/useDocumentTitle.js';
import { useRecentlyViewed } from '../hooks/useRecentlyViewed.js';
import { usePlatformData } from '../hooks/usePlatformData.js';
import { getOrders } from '../services/accountService.js';
import { getPersonalizedRecommendations } from '../services/recommendationService.js';
import { collectAllCustomerOrders } from '../services/reportService.js';
import { updatePlatformData } from '../services/platformStore.js';
import { sortProducts } from '../utils/productUtils.js';
import { formatCurrency } from '../utils/formatCurrency.js';
import { validateNewsletter } from '../utils/validation.js';
import ProductGrid from '../components/ProductGrid.jsx';
import ProductSkeleton from '../components/ProductSkeleton.jsx';
import HeroCarousel from '../components/HeroCarousel.jsx';
import ErrorMessage from '../components/ErrorMessage.jsx';
import FormInput from '../components/FormInput.jsx';
import { GridIcon, HeartIcon, StarIcon, TagIcon } from '../components/Icons.jsx';
import { onImageError } from '../components/ProductCard.jsx';
import { PLACEHOLDER_IMAGE } from '../utils/image.js';

function useCountdownToMidnight() {
  const calc = () => {
    const now = new Date();
    const end = new Date(now); end.setHours(24, 0, 0, 0);
    const s = Math.max(0, Math.floor((end - now) / 1000));
    return { h: Math.floor(s / 3600), m: Math.floor((s % 3600) / 60), s: s % 60 };
  };
  const [t, setT] = useState(calc);
  useEffect(() => {
    const id = setInterval(() => setT(calc()), 1000);
    return () => clearInterval(id);
  }, []);
  return t;
}
const pad = (n) => String(n).padStart(2, '0');

function DealSpotlight({ product, campaign }) {
  const { addToCart } = useCart();
  const { toggleWishlist, isInWishlist } = useWishlist();
  const { showToast } = useToast();
  const t = useCountdownToMidnight();
  const saved = isInWishlist(product.id);
  return (
    <section className="deal-section" id="deals" aria-labelledby="deal-title">
      <div className="section-wrap deal-inner">
        <div className="deal-visual">
          <div className="deal-sticker">FLASH<br />SALE<br />DROP</div>
          <span className="floating-chip">{product.discount}% OFF</span>
          <img src={product.images[0] || product.image} alt={product.name} loading="lazy" decoding="async" onError={onImageError} />
        </div>
        <div className="deal-copy">
          <p className="eyebrow lime"><span></span> {campaign ? campaign.title : 'Flash Sale · Limited stock'}</p>
          <div className="countdown" role="timer" aria-label="Time remaining">
            <div><b>{pad(t.h)}</b><span>hrs</span></div><i>:</i>
            <div><b>{pad(t.m)}</b><span>min</span></div><i>:</i>
            <div><b>{pad(t.s)}</b><span>sec</span></div>
          </div>
          <p className="product-kicker">{product.category.toUpperCase()}</p>
          <h2 id="deal-title">{product.name}</h2>
          {product.rating != null && <div className="rating"><StarIcon /> <b>{product.rating.toFixed(1)}</b> <small>({product.reviews.length || 'verified'} reviews)</small></div>}
          <p className="deal-description">{campaign?.subtitle || product.description}</p>
          <div className="price-line">
            <strong>{formatCurrency(product.price)}</strong>
            {product.oldPrice && <del>{formatCurrency(product.oldPrice)}</del>}
            <mark>{product.discount}% OFF</mark>
          </div>
          <div className="deal-actions">
            <button type="button" className="button button-lime add-to-cart" onClick={() => { const r = addToCart(product, 1); showToast(r.ok ? 'Added to cart.' : 'This item is unavailable.'); }}>Add to cart <span>+</span></button>
            <Link className="button button-outline" to={`/products/${product.id}`}>View specs</Link>
            <button type="button" className={`circle-button wishlist-btn ${saved ? 'saved' : ''}`} aria-pressed={saved} aria-label={saved ? 'Remove from wishlist' : 'Save to wishlist'} onClick={() => toggleWishlist(product)}>
              <HeartIcon filled={saved} width="18" height="18" />
            </button>
          </div>
        </div>
      </div>
    </section>
  );
}

function Newsletter() {
  const { showToast } = useToast();
  const [email, setEmail] = useState('');
  const [errors, setErrors] = useState({});
  const submit = (e) => {
    e.preventDefault();
    const errs = validateNewsletter({ email });
    setErrors(errs);
    if (Object.keys(errs).length) return;
    const clean = email.trim().toLowerCase();
    updatePlatformData((d) => ({
      ...d,
      newsletter: [
        { email: clean, subscribedAt: new Date().toISOString() },
        ...(d.newsletter || []).filter((x) => x.email !== clean),
      ],
    }));
    showToast('Subscribed to NovaTech deal drops & offers!');
    setEmail('');
  };
  return (
    <section className="newsletter section-wrap" aria-labelledby="newsletter-title">
      <div>
        <p className="eyebrow"><span></span> On the signal</p>
        <h2 id="newsletter-title">Good things are<br /><em>on their way.</em></h2>
      </div>
      <form className="newsletter-form" onSubmit={submit} noValidate>
        <FormInput id="newsletter-email" type="email" label="Email address" placeholder="Your email address" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} error={errors.email} />
        <button className="button button-lime" type="submit">Subscribe <span></span></button>
        <p>New drops, private offers, zero noise. Unsubscribe anytime.</p>
      </form>
    </section>
  );
}

export default function Home() {
  useDocumentTitle('');
  const { user } = useAuth();
  const { products, loading, error, refetch } = useProducts();
  const { items: wishlist } = useWishlist();
  const { items: recentlyViewed } = useRecentlyViewed();
  const { data: platform } = usePlatformData();
  const countdown = useCountdownToMidnight();

  const activeCampaigns = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    return (platform.campaigns || []).filter((c) => c.active && (!c.startAt || c.startAt <= today) && (!c.endAt || c.endAt >= today));
  }, [platform.campaigns]);

  const flashCampaign = activeCampaigns.find((c) => c.type === 'flash_sale') || null;
  const bannerCampaign = activeCampaigns.find((c) => c.bannerText) || null;

  const userOrders = useMemo(() => (user?.id ? getOrders(user.id) : []), [user?.id, platform]);

  const { deals, heroDeals, spotlight, trending, bestSellers, recommended, specialOffers, latest, categories, mobileCats, brands } = useMemo(() => {
    const discounted = sortProducts(products.filter((p) => p.discount > 0), 'discount');
    const newest = sortProducts(products, products.some((p) => p.createdAt) ? 'newest' : 'featured');
    const topRated = sortProducts(products.filter((p) => p.inStock), 'rating');

    // Pick up to 6 Deals of the Day for the hero carousel (prioritizing in-stock discounted items).
    const heroDealIds = new Set();
    const heroDealsList = [];
    for (const p of [...discounted.filter((x) => x.inStock), ...discounted, ...topRated, ...newest]) {
      if (heroDealsList.length >= 6) break;
      if (!heroDealIds.has(p.id)) {
        heroDealIds.add(p.id);
        heroDealsList.push(p);
      }
    }

    // Compute real best-seller counts from recorded orders; supplement with top-rated in-stock items
    const salesCounts = new Map();
    collectAllCustomerOrders().filter((o) => o.status !== 'Cancelled').forEach((o) => {
      (o.items || []).forEach((it) => {
        const pid = String(it.productId || it.id || '');
        if (pid) salesCounts.set(pid, (salesCounts.get(pid) || 0) + Number(it.quantity || 1));
      });
    });
    const best = [...products]
      .sort((a, b) => (salesCounts.get(b.id) || 0) - (salesCounts.get(a.id) || 0) || (b.rating || 0) - (a.rating || 0))
      .slice(0, 4);

    const recs = getPersonalizedRecommendations({
      products,
      recentlyViewed,
      wishlist,
      orders: userOrders,
      limit: 4,
    });

    const cats = [...new Set(products.map((p) => p.category))].slice(0, 4)
      .map((c) => ({ name: c, count: products.filter((p) => p.category === c).length }));

    const mobileCatMap = new Map();
    products.forEach((p) => {
      if (!p.category) return;
      if (!mobileCatMap.has(p.category)) {
        mobileCatMap.set(p.category, { name: p.category, image: p.image || p.images?.[0] || '' });
      }
    });
    const mobileCatsList = [...mobileCatMap.values()];

    const brandCounts = new Map();
    products.forEach((p) => { if (p.brand) brandCounts.set(p.brand, (brandCounts.get(p.brand) || 0) + 1); });
    const brandList = [...brandCounts.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 8)
      .map(([name, count]) => ({ name, count }));

    return {
      deals: discounted.slice(0, 4),
      heroDeals: heroDealsList,
      spotlight: discounted[0],
      trending: topRated.slice(0, 4),
      bestSellers: best,
      recommended: recs,
      specialOffers: discounted.filter((p) => p.discount >= 12 || p.activeOffer).slice(0, 4),
      latest: newest.slice(0, 8),
      categories: cats,
      mobileCats: mobileCatsList,
      brands: brandList,
    };
  }, [products, recentlyViewed, wishlist, userOrders]);

  return (
    <>
      <section className="hero section-wrap" aria-labelledby="hero-title">
        <div className="hero-copy">
          <p className="eyebrow"><span></span> The future, delivered</p>
          <h1 id="hero-title">Technology that<br /><em>moves with you.</em></h1>
          <p className="hero-text">Discover handpicked premium electronics built for modern life — exceptional performance, refined design, and lasting quality.</p>
          <div className="hero-cta">
            <Link className="button button-lime" to="/products">Explore premium drops <span></span></Link>
            <Link className="text-link" to="/products?sort=discount">See limited offers <span></span></Link>
          </div>
          <div className="trust-row" aria-label="Store benefits">
            <div><strong>48hr</strong><span>express dispatch</span></div>
            <div><strong>2-year</strong><span>easy warranty</span></div>
            <div><strong>4.9/5</strong><span>from 12k+ reviews</span></div>
          </div>
          <div className="hero-highlights">
            <span>Concierge support, 24/7</span><span>Handpicked premium launches</span><span>Secure checkout and fast fulfillment</span>
          </div>
        </div>
        <HeroCarousel deals={heroDeals} loading={loading} />
      </section>

      <section className="announce-bar" aria-label="Current promotion">
        <div>
          {bannerCampaign
            ? `${bannerCampaign.bannerText} · ${bannerCampaign.bannerText} · `
            : 'END OF SEASON EVENT · UP TO 40% OFF · FREE EXPRESS DELIVERY · NO COST EMI AVAILABLE · '}
        </div>
      </section>

      {mobileCats.length > 0 && (
        <section className="section-wrap mobile-cat-strip mobile-only" aria-label="Quick categories">
          <div className="mobile-cat-scroll">
            <Link to="/categories" className="mobile-cat-item">
              <span className="mobile-cat-circle mobile-cat-icon"><GridIcon width="20" height="20" /></span>
              <small>All</small>
            </Link>
            <Link to="/products?sort=discount" className="mobile-cat-item">
              <span className="mobile-cat-circle mobile-cat-icon mobile-cat-deals"><TagIcon width="20" height="20" /></span>
              <small>Deals</small>
            </Link>
            {mobileCats.map((c) => (
              <Link key={c.name} to={`/products?category=${encodeURIComponent(c.name)}`} className="mobile-cat-item">
                <span className="mobile-cat-circle">
                  <img src={c.image || PLACEHOLDER_IMAGE} alt="" loading="lazy" onError={onImageError} />
                </span>
                <small>{c.name.replace('Mobile Accessories', 'Accessories')}</small>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section className="section-wrap premium-showcase" aria-labelledby="premium-title">
        <div className="section-heading"><div>
          <p className="eyebrow"><span></span> Know more about our products</p>
          <h2 id="premium-title">The advantage of choosing NovaTech.</h2>
        </div></div>
        <div className="premium-grid">
          <article className="premium-card"><strong>Curated luxury</strong><p>Only products that blend performance, design, and reliability make it into our collection.</p></article>
          <article className="premium-card"><strong>Priority delivery</strong><p>Express shipping and premium support ensure your gear arrives faster and ready to go.</p></article>
          <article className="premium-card"><strong>Exclusive access</strong><p>Early-release offers, limited drops, and private previews for our most dedicated customers.</p></article>
        </div>
      </section>

      {error ? (
        <section className="section-wrap"><ErrorMessage title="We couldn’t load the catalog" message={error.message} onRetry={refetch} /></section>
      ) : (
        <>
          <section className="section-wrap offers-showcase" id="offers" aria-labelledby="offers-title">
            <div className="section-heading">
              <div>
                <p className="eyebrow"><span></span> Flash Sale · Ends in {pad(countdown.h)}:{pad(countdown.m)}:{pad(countdown.s)}</p>
                <h2 id="offers-title">{flashCampaign ? flashCampaign.title : 'Flash Sale & Limited Drops'}</h2>
              </div>
              <Link className="text-link" to="/products?sort=discount">View all deals <span></span></Link>
            </div>
            {loading ? <ProductSkeleton count={4} /> : <ProductGrid products={deals} />}
          </section>

          {!loading && recommended.length > 0 && (
            <section className="section-wrap offers-showcase" aria-labelledby="rec-title">
              <div className="section-heading">
                <div>
                  <p className="eyebrow"><span></span> Personalized AI picks</p>
                  <h2 id="rec-title">Recommended For You</h2>
                </div>
                <Link className="text-link" to="/products">Explore all <span></span></Link>
              </div>
              <ProductGrid products={recommended} />
            </section>
          )}

          {!loading && recentlyViewed.length > 0 && (
            <section className="section-wrap offers-showcase" aria-labelledby="recent-viewed-title">
              <div className="section-heading">
                <div>
                  <p className="eyebrow"><span></span> Continue browsing</p>
                  <h2 id="recent-viewed-title">Recently Viewed Products</h2>
                </div>
                <Link className="text-link" to="/products">Catalog <span></span></Link>
              </div>
              <ProductGrid products={recentlyViewed.slice(0, 4)} />
            </section>
          )}

          {!loading && categories.length > 0 && (
            <section className="section-wrap collections" id="categories" aria-labelledby="categories-title">
              <div className="section-heading">
                <div><p className="eyebrow"><span></span> Shop by collection</p><h2 id="categories-title">Find your frequency.</h2></div>
                <Link className="text-link" to="/products">View all products <span></span></Link>
              </div>
              <div className="category-grid">
                {categories.map((c, i) => (
                  <Link key={c.name} className={`category-card cat-${'abcd'[i]}`} to={`/products?category=${encodeURIComponent(c.name)}`}>
                    <span>{c.name}</span><small>{c.count} items <i></i></small>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {!loading && spotlight && <DealSpotlight product={spotlight} campaign={flashCampaign} />}

          {!loading && trending.length > 0 && (
            <section className="section-wrap offers-showcase" aria-labelledby="trending-title">
              <div className="section-heading">
                <div><p className="eyebrow"><span></span> Highest rated</p><h2 id="trending-title">Trending Products</h2></div>
                <Link className="text-link" to="/products?sort=rating">See top rated <span></span></Link>
              </div>
              <ProductGrid products={trending} />
            </section>
          )}

          {!loading && bestSellers.length > 0 && (
            <section className="section-wrap offers-showcase" aria-labelledby="best-title">
              <div className="section-heading">
                <div><p className="eyebrow"><span></span> Customer favorites</p><h2 id="best-title">Best-Selling Products</h2></div>
                <Link className="text-link" to="/products">Shop all <span></span></Link>
              </div>
              <ProductGrid products={bestSellers} />
            </section>
          )}

          {!loading && specialOffers.length > 0 && (
            <section className="section-wrap offers-showcase" aria-labelledby="special-title">
              <div className="section-heading">
                <div><p className="eyebrow"><span></span> Curated markdowns</p><h2 id="special-title">Special Offers</h2></div>
                <Link className="text-link" to="/products?sort=discount">All offers <span></span></Link>
              </div>
              <ProductGrid products={specialOffers} />
            </section>
          )}

          {!loading && brands.length > 0 && (
            <section className="section-wrap offers-showcase" aria-labelledby="brands-title">
              <div className="section-heading">
                <div><p className="eyebrow"><span></span> Official partners</p><h2 id="brands-title">Featured Brands</h2></div>
              </div>
              <div className="brand-strip">
                {brands.map((b) => (
                  <Link key={b.name} to={`/products?brand=${encodeURIComponent(b.name)}`} className="brand-pill">
                    <strong>{b.name}</strong>
                    <small>{b.count} item{b.count === 1 ? '' : 's'}</small>
                  </Link>
                ))}
              </div>
            </section>
          )}

          <section className="section-wrap products-section" id="shop" aria-labelledby="products-title">
            <div className="section-heading product-heading">
              <div><p className="eyebrow"><span></span> Curated essentials</p><h2 id="products-title">Recently Added Products</h2></div>
              <Link className="text-link" to="/products">Browse &amp; filter all <span></span></Link>
            </div>
            {loading ? <ProductSkeleton count={8} /> : <ProductGrid products={latest} />}
            <div className="center"><Link className="button button-outline" to="/products">Load more gear <span></span></Link></div>
          </section>
        </>
      )}

      <section className="section-wrap service-strip" aria-label="Shopping benefits">
        <article><span className="service-icon"></span><div><h3>Free express delivery</h3><p>On all orders above ₹999</p></div></article>
        <article><span className="service-icon"></span><div><h3>14-day easy returns</h3><p>Risk-free replacement guarantee</p></div></article>
        <article><span className="service-icon"></span><div><h3>Pay your way</h3><p>UPI, Credit/Debit, EMI &amp; COD</p></div></article>
        <article><span className="service-icon"></span><div><h3>Genuine warranty</h3><p>100% verified authentic tech</p></div></article>
      </section>

      <Newsletter />
    </>
  );
}
