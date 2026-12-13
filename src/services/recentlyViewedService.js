import { storage, userKey } from '../utils/storage.js';

const MAX_RECENT = 12;

export function sanitizeRecentlyViewed(raw) {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : [])
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && !seen.has(p.id) && seen.add(p.id))
    .slice(0, MAX_RECENT);
}

export function getRecentlyViewed(userId) {
  return sanitizeRecentlyViewed(storage.get(userKey(userId, 'recent'), []));
}

export function recordRecentlyViewed(userId, product) {
  if (!product || !product.id) return [];
  const snapshot = {
    id: String(product.id),
    name: product.name,
    category: product.category || '',
    brand: product.brand || '',
    price: Number(product.price) || 0,
    oldPrice: product.oldPrice || null,
    discount: product.discount || 0,
    rating: product.rating ?? null,
    inStock: product.inStock !== false,
    stock: product.stock ?? null,
    image: product.image || product.images?.[0] || '',
    viewedAt: new Date().toISOString(),
  };
  const next = [snapshot, ...getRecentlyViewed(userId).filter((p) => p.id !== snapshot.id)].slice(0, MAX_RECENT);
  storage.set(userKey(userId, 'recent'), next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('novatech:recent-updated'));
  }
  return next;
}

export function mergeGuestRecentlyViewed(userId) {
  if (!userId) return;
  const guestKey = userKey(null, 'recent');
  const guest = sanitizeRecentlyViewed(storage.get(guestKey, []));
  if (!guest.length) return;
  const current = getRecentlyViewed(userId);
  const merged = sanitizeRecentlyViewed([...current, ...guest]);
  storage.set(userKey(userId, 'recent'), merged);
  storage.remove(guestKey);
}
