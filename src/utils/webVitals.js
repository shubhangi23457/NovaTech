/**
 * Core Web Vitals without a library, using the browser's PerformanceObserver.
 *   LCP  Largest Contentful Paint  (good <= 2.5 s)   how fast the main content shows
 *   CLS  Cumulative Layout Shift   (good <= 0.1)     how much the page jumps around
 *   INP  Interaction to Next Paint (good <= 200 ms)  how quickly it reacts (worst interaction seen)
 *   FCP / TTFB are logged too. Results are in window.__NOVATECH_VITALS__ and printed when the tab is hidden.
 */
const LIMITS = { LCP: [2500, 4000], CLS: [0.1, 0.25], INP: [200, 500], FCP: [1800, 3000], TTFB: [800, 1800] };

export const rate = (name, value) => {
  const [good, poor] = LIMITS[name] || [Infinity, Infinity];
  return value <= good ? 'good' : value <= poor ? 'needs improvement' : 'poor';
};

export function reportWebVitals(log = (rows) => console.table(rows)) { // eslint-disable-line no-console
  if (typeof PerformanceObserver === 'undefined') return;
  const vitals = (window.__NOVATECH_VITALS__ = {});
  const watch = (type, onEntries, options = {}) => {
    try {
      new PerformanceObserver((list) => onEntries(list.getEntries())).observe({ type, buffered: true, ...options });
    } catch { /* this browser does not support that entry type */ }
  };

  watch('largest-contentful-paint', (entries) => { vitals.LCP = entries[entries.length - 1].startTime; });
  watch('paint', (entries) => { const fcp = entries.find((e) => e.name === 'first-contentful-paint'); if (fcp) vitals.FCP = fcp.startTime; });
  let cls = 0;
  watch('layout-shift', (entries) => { entries.forEach((e) => { if (!e.hadRecentInput) cls += e.value; }); vitals.CLS = cls; });
  watch('event', (entries) => { entries.forEach((e) => { vitals.INP = Math.max(vitals.INP || 0, e.duration); }); }, { durationThreshold: 40 });
  const nav = performance.getEntriesByType?.('navigation')?.[0];
  if (nav) vitals.TTFB = nav.responseStart;

  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState !== 'hidden') return;
    log(Object.entries(vitals).map(([metric, value]) => ({ metric, value: Math.round(value * 1000) / 1000, rating: rate(metric, value) })));
  });
}
