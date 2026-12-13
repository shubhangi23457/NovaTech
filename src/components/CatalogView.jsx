import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useProducts } from '../hooks/useProducts.js';
import { useCatalogFilters } from '../hooks/useCatalogFilters.js';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js';
import { useStoredState } from '../hooks/useStoredState.js';
import { useMediaQuery } from '../hooks/useMediaQuery.js';
import { activeFilterChips, applyCatalogQuery, facetOptions, removeChip } from '../utils/productUtils.js';
import { FilterIcon, GridIcon, ListIcon } from './Icons.jsx';
import SearchBar from './SearchBar.jsx';
import FilterSidebar from './FilterSidebar.jsx';
import SortDropdown from './SortDropdown.jsx';
import Pagination from './Pagination.jsx';
import ProductGrid from './ProductGrid.jsx';
import ProductSkeleton from './ProductSkeleton.jsx';
import ErrorMessage from './ErrorMessage.jsx';
import EmptyState from './EmptyState.jsx';

const PAGE_SIZE = 12;

/** Shared catalog browser: search + filters + sort + pagination, all stored in the URL. */
export default function CatalogView({ heading, eyebrow }) {
  const { products, loading, error, refetch } = useProducts();
  const { filters, update, clearAll } = useCatalogFilters();

  const results = useMemo(() => applyCatalogQuery(products, filters), [products, filters]);
  const totalPages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const page = Math.min(filters.page, totalPages);
  const [viewMode, setViewMode] = useStoredState('novatech-catalog-view', 'pages', (v) => (v === 'scroll' ? 'scroll' : 'pages'));
  const infinite = viewMode === 'scroll';
  const [shown, setShown] = useState(PAGE_SIZE); // how many products "infinite scroll" has revealed so far
  useEffect(() => setShown(PAGE_SIZE), [results]); // a new search/filter starts again from the top
  const hasMore = infinite && shown < results.length;
  const loadMore = useCallback(() => setShown((n) => n + PAGE_SIZE), []);
  const sentinelRef = useInfiniteScroll({ enabled: infinite && !loading && !error, hasMore, onLoadMore: loadMore });
  const visible = infinite ? results.slice(0, shown) : results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const chips = activeFilterChips(filters);

  // Filter panel: open by default on wide screens, closed (a drawer) on phones. It can always be closed again.
  const isWide = useMediaQuery('(min-width: 1024px)');
  const { pathname } = useLocation();
  const [mobileLayout, setMobileLayout] = useState(() => (pathname === '/search' ? 'list' : 'grid'));
  useEffect(() => {
    setMobileLayout(pathname === '/search' ? 'list' : 'grid');
  }, [pathname]);
  const quickCategories = useMemo(() => facetOptions(products, { ...filters, categories: [] }, 'categories').slice(0, 5), [products, filters]);
  const [filtersOpen, setFiltersOpen] = useState(isWide);
  useEffect(() => setFiltersOpen(isWide), [isWide]);
  const toggleRef = useRef(null);
  const closeFilters = useCallback(() => { setFiltersOpen(false); toggleRef.current?.focus(); }, []);
  const onSearch = useCallback((q) => update({ q }), [update]);

  return (
    <div className="search-page section-wrap">
      <div className="search-page-header">
        <p className="search-breadcrumb"><Link to="/">Home</Link> <span>›</span> <span>{filters.q ? 'Search results' : heading}</span></p>
        <p className="eyebrow"><span></span> {eyebrow}</p>
        <h1>{filters.q ? <>Results for “{filters.q}”</> : heading}</h1>
        {!loading && !error && (
          <p className="search-result-count" aria-live="polite">
            {results.length} {results.length === 1 ? 'product' : 'products'} found
          </p>
        )}
        <SearchBar value={filters.q} onSearch={onSearch} />
      </div>

      {error ? (
        <ErrorMessage title="We couldn’t load the products" message={error.message} onRetry={refetch} />
      ) : (
        <div className={`search-page-layout ${filtersOpen ? '' : 'filters-closed'}`}>
          {loading ? (
            <aside className="search-sidebar" aria-hidden="true"><div className="skeleton skeleton-side" /></aside>
          ) : (
            <FilterSidebar
              products={products} filters={filters} onChange={update} onClear={clearAll}
              open={filtersOpen} onClose={closeFilters} modal={!isWide} resultCount={results.length} activeCount={chips.length}
            />
          )}

          <div className="search-results-area">
            <div className="search-results-topbar">
              {!loading && (
                <button type="button" ref={toggleRef} className="filters-toggle" onClick={() => setFiltersOpen((o) => !o)} aria-expanded={filtersOpen} aria-controls="catalog-filters">
                  <FilterIcon /> {isWide ? (filtersOpen ? 'Hide filters' : 'Show filters') : 'Filters'}
                  {chips.length > 0 && <span className="filters-count" aria-label={`${chips.length} active`}>{chips.length}</span>}
                </button>
              )}
              <SortDropdown value={filters.sort} onChange={(sort) => update({ sort })} products={products} />
              <div className="view-toggle" role="group" aria-label="How to browse results">
                <button type="button" className={infinite ? '' : 'active'} aria-pressed={!infinite} onClick={() => setViewMode('pages')}>Pages</button>
                <button type="button" className={infinite ? 'active' : ''} aria-pressed={infinite} onClick={() => setViewMode('scroll')}>Infinite scroll</button>
              </div>
              <div className="mobile-layout-toggle mobile-only" role="group" aria-label="Card layout">
                <button type="button" className={mobileLayout === 'list' ? 'active' : ''} aria-pressed={mobileLayout === 'list'} aria-label="List view" onClick={() => setMobileLayout('list')}><ListIcon /></button>
                <button type="button" className={mobileLayout === 'grid' ? 'active' : ''} aria-pressed={mobileLayout === 'grid'} aria-label="Grid view" onClick={() => setMobileLayout('grid')}><GridIcon width="16" height="16" /></button>
              </div>
            </div>

            {!loading && (
              <div className="mobile-quick-filters mobile-only" aria-label="Quick filters">
                <button
                  type="button"
                  className={`chip ${filters.discount === '10' ? 'chip-on' : ''}`}
                  onClick={() => update({ discount: filters.discount === '10' ? '' : '10' })}
                >
                  10%+ Off
                </button>
                <button
                  type="button"
                  className={`chip ${filters.rating === '4' ? 'chip-on' : ''}`}
                  onClick={() => update({ rating: filters.rating === '4' ? '' : '4' })}
                >
                  4★ &amp; up
                </button>
                <button
                  type="button"
                  className={`chip ${filters.inStock ? 'chip-on' : ''}`}
                  onClick={() => update({ inStock: !filters.inStock })}
                >
                  In Stock
                </button>
                {quickCategories.map(({ value }) => {
                  const active = filters.categories.includes(value);
                  return (
                    <button
                      key={value}
                      type="button"
                      className={`chip ${active ? 'chip-on' : ''}`}
                      onClick={() => update({ categories: active ? filters.categories.filter((c) => c !== value) : [...filters.categories, value] })}
                    >
                      {value}
                    </button>
                  );
                })}
              </div>
            )}

            {chips.length > 0 && (
              <div className="active-filters" aria-label="Active filters">
                {chips.map((c) => (
                  <button key={c.key} type="button" className="chip" onClick={() => update(removeChip(filters, c.key))}>
                    {c.label} <span aria-hidden="true">×</span><span className="sr-only"> remove filter</span>
                  </button>
                ))}
                <button type="button" className="chip chip-clear" onClick={clearAll}>Clear all</button>
              </div>
            )}

            {loading ? (
              <ProductSkeleton count={8} />
            ) : visible.length === 0 ? (
              <EmptyState
                title="No results found"
                message={filters.q ? `Nothing matched “${filters.q}” with your current filters. Try different keywords or remove a filter.` : 'No products match your filters.'}
              >
                <button type="button" className="button button-lime" onClick={clearAll}>Clear filters</button>
                {filters.q && <button type="button" className="button button-outline" onClick={() => update({ q: '' })}>Reset search</button>}
              </EmptyState>
            ) : (
              <>
                <ProductGrid products={visible} className={`product-grid catalog-grid ${mobileLayout === 'list' ? 'mobile-list-view' : ''}`} />
                {infinite ? (
                  <div className="load-more">
                    <div ref={sentinelRef} aria-hidden="true" />
                    {hasMore
                      ? <button type="button" className="button button-outline" onClick={loadMore}>Load more products</button>
                      : <p className="muted" role="status">You have seen all {results.length} products.</p>}
                  </div>
                ) : (
                  <Pagination page={page} totalPages={totalPages} onChange={(p) => { update({ page: p }, { keepPage: true, replace: false }); window.scrollTo({ top: 0, behavior: 'smooth' }); }} />
                )}
              </>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
