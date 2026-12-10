import { useEffect, useRef } from 'react';

/**
 * Calls `onLoadMore` when the returned ref's element scrolls near the viewport (IntersectionObserver).
 * Put the ref on an empty <div> below your list. Does nothing when `enabled` is false or there is
 * nothing more to load, and browsers without IntersectionObserver rely on the "Load more" button.
 */
export function useInfiniteScroll({ enabled, hasMore, onLoadMore, rootMargin = '400px' }) {
  const sentinelRef = useRef(null);
  const loadRef = useRef(onLoadMore);
  loadRef.current = onLoadMore; // always call the latest callback without re-creating the observer

  useEffect(() => {
    const el = sentinelRef.current;
    if (!enabled || !hasMore || !el || typeof IntersectionObserver === 'undefined') return undefined;
    const observer = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) loadRef.current();
    }, { rootMargin });
    observer.observe(el);
    return () => observer.disconnect();
  }, [enabled, hasMore, rootMargin]);

  return sentinelRef;
}
