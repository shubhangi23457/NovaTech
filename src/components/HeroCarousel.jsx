import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { useCart } from '../hooks/useCart.js';
import { useToast } from '../hooks/useToast.js';
import { formatCurrency } from '../utils/formatCurrency.js';
import { onImageError } from './ProductCard.jsx';

export const HERO_CAROUSEL_INTERVAL_MS = 4500;

/**
 * Auto-rotating hero carousel displaying 5-6 Deals of the Day.
 * Scrolls horizontally every 4.5 seconds and pauses on hover or focus.
 */
export default function HeroCarousel({ deals = [], loading = false }) {
  const { addToCart } = useCart();
  const { showToast } = useToast();
  const [activeIndex, setActiveIndex] = useState(0);
  const [paused, setPaused] = useState(false);

  const count = deals.length;

  useEffect(() => {
    if (activeIndex >= count && count > 0) {
      setActiveIndex(0);
    }
  }, [activeIndex, count]);

  const goTo = useCallback(
    (index) => {
      if (count <= 0) return;
      setActiveIndex(((index % count) + count) % count);
    },
    [count]
  );

  const next = useCallback(() => goTo(activeIndex + 1), [activeIndex, goTo]);
  const prev = useCallback(() => goTo(activeIndex - 1), [activeIndex, goTo]);

  useEffect(() => {
    if (loading || count <= 1 || paused) return undefined;
    const timer = setInterval(() => {
      setActiveIndex((current) => (current + 1) % count);
    }, HERO_CAROUSEL_INTERVAL_MS);
    return () => clearInterval(timer);
  }, [loading, count, paused]);

  const onKeyDown = (e) => {
    if (e.key === 'ArrowRight') {
      e.preventDefault();
      next();
    } else if (e.key === 'ArrowLeft') {
      e.preventDefault();
      prev();
    }
  };

  if (loading || count === 0) {
    return (
      <div className="hero-art hero-carousel tilt-surface" aria-label="Featured deals of the day">
        <div className="orb orb-one" aria-hidden="true" />
        <div className="orb orb-two" aria-hidden="true" />
        <div className="hero-grid" aria-hidden="true" />
        <div className="hero-label top-label"><span>01</span> DEALS OF THE DAY</div>
        <div className="hero-label bottom-label"><span>48H</span> DISPATCH</div>
        <div className="hero-product-card">
          <div className="hero-model">NOVA<br />TECH</div>
        </div>
      </div>
    );
  }

  const current = deals[activeIndex] || deals[0];
  const slideLabel = String(activeIndex + 1).padStart(2, '0');
  const totalLabel = String(count).padStart(2, '0');

  return (
    <div
      className="hero-art hero-carousel tilt-surface"
      role="region"
      aria-roledescription="carousel"
      aria-label="Deals of the Day"
      tabIndex={0}
      onKeyDown={onKeyDown}
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) {
          setPaused(false);
        }
      }}
    >
      <div className="orb orb-one" aria-hidden="true" />
      <div className="orb orb-two" aria-hidden="true" />
      <div className="hero-grid" aria-hidden="true" />

      <div className="hero-label top-label">
        <span>{slideLabel}/{totalLabel}</span> DEAL OF THE DAY
      </div>
      <div className="hero-status">
        <i></i> {current.inStock ? 'IN STOCK' : 'LIMITED'}
      </div>

      <div className="hero-carousel-viewport">
        <div
          className="hero-carousel-track"
          style={{ transform: `translateX(-${activeIndex * 100}%)` }}
          aria-live={paused ? 'polite' : 'off'}
        >
          {deals.map((deal, idx) => {
            const imgSrc = deal.images?.[0] || deal.image;
            const isActive = idx === activeIndex;
            return (
              <article
                key={deal.id}
                className="hero-carousel-slide"
                aria-roledescription="slide"
                aria-label={`Deal ${idx + 1} of ${count}: ${deal.name}`}
                aria-hidden={!isActive}
              >
                <div className="hero-model" aria-hidden="true">NOVA<br />TECH</div>
                <div className="hero-slide-media">
                  {imgSrc && (
                    <Link to={`/products/${deal.id}`} tabIndex={-1} className="hero-slide-media-link" aria-label={`View ${deal.name}`}>
                      <img
                        src={imgSrc}
                        alt={deal.name}
                        fetchpriority={idx === 0 ? 'high' : 'auto'}
                        decoding="async"
                        onError={onImageError}
                      />
                    </Link>
                  )}
                </div>

                <div className="hero-slide-footer">
                  <div className="hero-slide-info">
                    <div className="hero-slide-badges">
                      {deal.discount > 0 && (
                        <span className="hero-deal-badge">{deal.discount}% OFF</span>
                      )}
                      <span className="hero-deal-cat">{deal.category}</span>
                    </div>
                    <h2 className="hero-slide-title">
                      <Link to={`/products/${deal.id}`} tabIndex={isActive ? 0 : -1}>
                        {deal.name}
                      </Link>
                    </h2>
                    <div className="hero-slide-cta">
                      <Link
                        className="hero-deal-link"
                        to={`/products/${deal.id}`}
                        tabIndex={isActive ? 0 : -1}
                      >
                        View deal
                      </Link>
                      <button
                        type="button"
                        className="hero-deal-add"
                        tabIndex={isActive ? 0 : -1}
                        disabled={!deal.inStock}
                        onClick={() => {
                          const r = addToCart(deal, 1);
                          showToast(r.ok ? `Added ${deal.name} to cart.` : 'This item is unavailable.');
                        }}
                      >
                        {deal.inStock ? 'Add +' : 'Sold out'}
                      </button>
                    </div>
                  </div>

                  <div className="hero-price">
                    <span>{deal.oldPrice ? <del>{formatCurrency(deal.oldPrice)}</del> : 'deal price'}</span>
                    <strong>{formatCurrency(deal.price)}</strong>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </div>

      {count > 1 && (
        <>
          <button
            type="button"
            className="hero-carousel-arrow prev"
            onClick={prev}
            aria-label="Previous deal"
          >
            ‹
          </button>
          <button
            type="button"
            className="hero-carousel-arrow next"
            onClick={next}
            aria-label="Next deal"
          >
            ›
          </button>

          <div className="hero-carousel-controls">
            <div className="hero-carousel-dots" role="tablist" aria-label="Choose a deal">
              {deals.map((deal, idx) => (
                <button
                  key={deal.id}
                  type="button"
                  role="tab"
                  aria-selected={idx === activeIndex}
                  aria-label={`Show deal ${idx + 1}: ${deal.name}`}
                  className={`hero-carousel-dot ${idx === activeIndex ? 'active' : ''}`}
                  onClick={() => goTo(idx)}
                />
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
