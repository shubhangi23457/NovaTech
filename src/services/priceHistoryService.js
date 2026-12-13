import { readPlatformData, updatePlatformData } from './platformStore.js';
import { pushNotification } from './notificationService.js';
import { storage } from '../utils/storage.js';

const MAX_POINTS_PER_PRODUCT = 40;

/**
 * Records a genuine price observation if it differs from the most recent recorded price.
 * Never fabricates synthetic historical points.
 */
export function recordPriceObservation(product, source = 'catalog') {
  if (!product || !product.id) return null;
  const price = Number(product.price);
  if (!Number.isFinite(price) || price <= 0) return null;

  const id = String(product.id);
  const data = readPlatformData();
  const list = Array.isArray(data.priceHistory[id]) ? data.priceHistory[id] : [];
  const last = list[list.length - 1];

  if (last && Number(last.price) === price) return null;

  const point = {
    price,
    oldPrice: product.oldPrice != null ? Number(product.oldPrice) : null,
    discount: Number(product.discount || 0),
    source,
    recordedAt: new Date().toISOString(),
  };
  const nextList = [...list, point].slice(-MAX_POINTS_PER_PRODUCT);

  updatePlatformData((d) => ({
    ...d,
    priceHistory: { ...d.priceHistory, [id]: nextList },
  }));

  if (last && price < Number(last.price)) {
    notifyPriceDrops(product, Number(last.price), price);
  }
  return point;
}

export function notifyPriceDrops(product, previousPrice, newPrice) {
  const id = String(product.id);
  const data = readPlatformData();
  const updatedAlerts = [];
  const notifiedUsers = new Set();

  for (const alert of data.priceAlerts) {
    if (alert.active && alert.productId === id && Number(alert.targetPrice) >= newPrice) {
      if (alert.lastNotifiedPrice == null || Number(alert.lastNotifiedPrice) > newPrice) {
        pushNotification(alert.userId, {
          type: 'price_drop',
          title: `Price Alert: ${product.name}`,
          message: `Dropped to ₹${newPrice.toLocaleString('en-IN')} (was ₹${previousPrice.toLocaleString('en-IN')}) — meets your ₹${Number(alert.targetPrice).toLocaleString('en-IN')} target.`,
          link: `/products/${id}`,
        });
        notifiedUsers.add(alert.userId);
        updatedAlerts.push({ ...alert, lastNotifiedPrice: newPrice });
        continue;
      }
    }
    updatedAlerts.push(alert);
  }

  if (notifiedUsers.size > 0) {
    updatePlatformData((d) => ({ ...d, priceAlerts: updatedAlerts }));
  }

  // Notify users who have this product in their wishlist
  const users = storage.get('novatech-users', []);
  if (Array.isArray(users)) {
    for (const u of users) {
      if (!u?.id || notifiedUsers.has(u.id)) continue;
      const wl = storage.get(`novatech:${u.id}:wishlist`, []);
      if (Array.isArray(wl) && wl.some((w) => w.id === id)) {
        pushNotification(u.id, {
          type: 'price_drop',
          title: `Wishlist Price Drop: ${product.name}`,
          message: `Now ₹${newPrice.toLocaleString('en-IN')} (down from ₹${previousPrice.toLocaleString('en-IN')}).`,
          link: `/products/${id}`,
        });
      }
    }
  }
}

export function notifyBackInStock(product) {
  const id = String(product?.id || '');
  if (!id) return;
  const users = storage.get('novatech-users', []);
  if (!Array.isArray(users)) return;
  for (const u of users) {
    if (!u?.id) continue;
    const wl = storage.get(`novatech:${u.id}:wishlist`, []);
    if (Array.isArray(wl) && wl.some((w) => w.id === id)) {
      pushNotification(u.id, {
        type: 'stock',
        title: `Back in Stock: ${product.name}`,
        message: `${product.name} from your wishlist is back in stock (${product.stock} available).`,
        link: `/products/${id}`,
      });
    }
  }
}

export function getPriceAnalysis(productId, currentPrice = null) {
  const id = String(productId || '');
  const data = readPlatformData();
  const points = Array.isArray(data.priceHistory[id]) ? data.priceHistory[id] : [];
  const current = currentPrice != null ? Number(currentPrice) : points[points.length - 1]?.price ?? null;
  const previousPrice = points.length >= 2 ? points[points.length - 2].price : null;

  if (points.length < 3) {
    return {
      productId: id,
      points,
      currentPrice: current,
      previousPrice,
      sufficientData: false,
      signal: 'Insufficient Data',
      message: 'Insufficient historical data to predict future price movements. Set a price alert below to be notified when the price drops.',
    };
  }

  const prices = points.map((p) => Number(p.price));
  const minPrice = Math.min(...prices);
  const maxPrice = Math.max(...prices);
  const avgPrice = Math.round(prices.reduce((s, v) => s + v, 0) / prices.length);
  const first = prices[0];
  const last = prices[prices.length - 1];
  const deltaPct = first > 0 ? Math.round(((last - first) / first) * 100) : 0;

  let signal = 'Stable';
  let message = `Recorded across ${points.length} price checkpoints (₹${minPrice.toLocaleString('en-IN')}–₹${maxPrice.toLocaleString('en-IN')}). Price is close to its ₹${avgPrice.toLocaleString('en-IN')} average.`;
  if (last <= minPrice && last < avgPrice) {
    signal = 'Good time to buy';
    message = `Currently at its lowest recorded price (₹${last.toLocaleString('en-IN')} vs ₹${avgPrice.toLocaleString('en-IN')} average across ${points.length} checkpoints).`;
  } else if (deltaPct <= -5) {
    signal = 'Trending down';
    message = `Down ${Math.abs(deltaPct)}% across ${points.length} recorded checkpoints. Watch with a price alert if you expect further drops.`;
  } else if (deltaPct >= 5) {
    signal = 'Trending up';
    message = `Up ${deltaPct}% from the earliest recorded price of ₹${first.toLocaleString('en-IN')}.`;
  }

  return {
    productId: id,
    points,
    currentPrice: current,
    previousPrice,
    sufficientData: true,
    minPrice,
    maxPrice,
    avgPrice,
    deltaPct,
    signal,
    message,
  };
}

export function getUserPriceAlerts(userId) {
  if (!userId) return [];
  return readPlatformData().priceAlerts.filter((a) => a.userId === userId && a.active);
}

export function savePriceAlert(userId, product, targetPrice) {
  const num = Number(targetPrice);
  if (!userId || !product?.id || !Number.isFinite(num) || num <= 0) return null;
  const entry = {
    id: `pa_${Date.now().toString(36)}`,
    userId,
    productId: String(product.id),
    productName: product.name,
    targetPrice: Math.round(num),
    lastNotifiedPrice: null,
    active: true,
    createdAt: new Date().toISOString(),
  };
  updatePlatformData((d) => ({
    ...d,
    priceAlerts: [entry, ...d.priceAlerts.filter((a) => !(a.userId === userId && a.productId === String(product.id)))],
  }));
  return entry;
}

export function removePriceAlert(userId, productId) {
  updatePlatformData((d) => ({
    ...d,
    priceAlerts: d.priceAlerts.filter((a) => !(a.userId === userId && a.productId === String(productId))),
  }));
}
