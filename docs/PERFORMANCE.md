# Performance and Core Web Vitals

## What is already done
- Route-level code splitting (`React.lazy`): cart, checkout, account, orders and the whole seller dashboard are separate chunks.
- `memo` on `ProductCard` and the seller table rows; `useMemo`/`useCallback` for derived lists and handlers.
- Images: `loading="lazy"`, `decoding="async"`, compressed seller photos (max 720 px JPEG).
- `preconnect` to `dummyjson.com` and `dns-prefetch` to its image CDN in `index.html`.
- Service worker caches built files forever (hashed names) and falls back to cached pages/API when offline.
- Retry with back-off so one slow request does not break a page.

## Measure it (needs a browser, so run these yourself)
```bash
npm run build && npm run preview     # production build on http://localhost:4173
npm run lighthouse                   # writes docs/lighthouse-report.html (needs Chrome; uses npx lighthouse)
```
or Chrome DevTools -> Lighthouse -> Mobile -> Analyze.
Live vitals: open the site with `?vitals` (or `npm run dev`), switch tabs, and read the table in the console (LCP, CLS, INP, FCP, TTFB).

## Targets and your results (fill in before the viva)
| Metric | Good | Before | After |
|---|---|---|---|
| Performance score | 90+ |  |  |
| LCP | <= 2.5 s |  |  |
| CLS | <= 0.1 |  |  |
| INP | <= 200 ms |  |  |
| Accessibility score | 95+ |  |  |

## Ideas if a score is low
- LCP: set `fetchpriority="high"` on the hero image; serve smaller images.
- CLS: give every image `width` and `height` (or `aspect-ratio`).
- Unused JS: check `npm run build` chunk sizes; lazy-load more pages.
