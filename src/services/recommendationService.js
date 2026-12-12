const COMPLEMENTARY = {
  Smartphones: ['Mobile Accessories', 'Watches'],
  Laptops: ['Mobile Accessories', 'Tablets'],
  Tablets: ['Mobile Accessories', 'Laptops'],
  Watches: ['Smartphones', 'Mobile Accessories'],
  'Mobile Accessories': ['Smartphones', 'Laptops'],
};

/**
 * Generates personalized product recommendations from browsing history, wishlist, and order history.
 * Returns objects shaped `{ ...product, reason }`.
 */
export function getPersonalizedRecommendations({ products = [], recentlyViewed = [], wishlist = [], orders = [], limit = 8 } = {}) {
  if (!products.length) return [];

  const catWeight = new Map();
  const brandWeight = new Map();
  const purchasedIds = new Set();
  const viewedIds = new Set(recentlyViewed.map((p) => p.id));

  const addAffinity = (item, weight) => {
    if (!item) return;
    if (item.category) catWeight.set(item.category, (catWeight.get(item.category) || 0) + weight);
    if (item.brand) brandWeight.set(item.brand, (brandWeight.get(item.brand) || 0) + weight);
  };

  recentlyViewed.forEach((p, idx) => addAffinity(p, Math.max(1, 5 - idx * 0.4)));
  wishlist.forEach((p) => addAffinity(p, 4));
  orders.filter((o) => o && o.status !== 'Cancelled').forEach((o) => {
    (o.items || []).forEach((item) => {
      purchasedIds.add(String(item.id));
      const full = products.find((p) => p.id === String(item.id));
      if (full) {
        addAffinity(full, 2);
        (COMPLEMENTARY[full.category] || []).forEach((comp) => {
          catWeight.set(comp, (catWeight.get(comp) || 0) + 3.5);
        });
      }
    });
  });

  const hasSignals = catWeight.size > 0 || brandWeight.size > 0;

  return products
    .filter((p) => p.inStock && !purchasedIds.has(p.id))
    .map((p) => {
      let score = (p.rating || 3.5) * 1.5 + (p.discount > 0 ? 1 : 0);
      let reason = 'Top-rated pick for you';

      if (hasSignals) {
        const cw = catWeight.get(p.category) || 0;
        const bw = brandWeight.get(p.brand) || 0;
        score += cw * 2.5 + bw * 2;
        if (viewedIds.has(p.id)) score -= 2; // slightly prefer fresh discovery over exact re-view
        if (bw > 0 && cw > 0) reason = `Matches your interest in ${p.brand} ${p.category}`;
        else if (cw > 0) reason = `Based on your interest in ${p.category}`;
        else if (bw > 0) reason = `More from ${p.brand}`;
      }
      return { product: p, score, reason };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map(({ product, reason }) => ({ ...product, recommendReason: reason }));
}

/**
 * Finds products similar to `product` by category, brand, price proximity, and rating.
 */
export function getSimilarProducts({ product, products = [], limit = 4 } = {}) {
  if (!product || !products.length) return [];
  const basePrice = Number(product.price) || 1;
  const tagSet = new Set((product.tags || []).map((t) => String(t).toLowerCase()));

  return products
    .filter((p) => p.id !== product.id)
    .map((p) => {
      let score = 0;
      if (p.category === product.category) score += 10;
      if (product.brand && p.brand === product.brand) score += 5;
      const ratio = Math.abs(p.price - basePrice) / basePrice;
      if (ratio <= 0.25) score += 4;
      else if (ratio <= 0.5) score += 2;
      const sharedTags = (p.tags || []).filter((t) => tagSet.has(String(t).toLowerCase())).length;
      score += sharedTags * 2;
      if (p.inStock) score += 2;
      score += (p.rating || 0) * 0.5;
      return { p, score };
    })
    .sort((a, b) => b.score - a.score)
    .slice(0, limit)
    .map((x) => x.p);
}
