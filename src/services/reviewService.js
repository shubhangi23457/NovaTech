import { readPlatformData, updatePlatformData } from './platformStore.js';
import { storage, userKey } from '../utils/storage.js';

export function hasUserPurchasedProduct(userId, productId) {
  if (!userId || !productId) return null;
  const orders = storage.get(userKey(userId, 'orders'), []);
  if (!Array.isArray(orders)) return null;
  const hit = orders.find((o) => o && o.status !== 'Cancelled' && Array.isArray(o.items) && o.items.some((i) => String(i.id) === String(productId)));
  return hit ? hit.id : null;
}

export function getProductReviews(productId, baselineReviews = [], currentUserId = null, sort = 'newest') {
  const id = String(productId || '');
  const stored = readPlatformData().reviews[id];
  const userReviews = Array.isArray(stored) ? stored : [];

  const normalizedBaseline = (Array.isArray(baselineReviews) ? baselineReviews : []).map((r, i) => ({
    id: `base_${id}_${i}`,
    productId: id,
    userId: null,
    reviewerName: r.reviewerName || 'Customer',
    rating: Math.min(5, Math.max(1, Math.round(Number(r.rating) || 5))),
    title: '',
    comment: r.comment || '',
    images: [],
    verifiedPurchase: true,
    helpfulVoters: [],
    helpfulCount: 0,
    votedHelpful: false,
    createdAt: r.date || '2026-01-01T00:00:00.000Z',
    isBaseline: true,
  }));

  const normalizedUser = userReviews.map((r) => {
    const voters = Array.isArray(r.helpfulVoters) ? r.helpfulVoters : [];
    return {
      ...r,
      helpfulVoters: voters,
      helpfulCount: voters.length,
      votedHelpful: currentUserId ? voters.includes(currentUserId) : false,
    };
  });

  const combined = [...normalizedUser, ...normalizedBaseline];
  combined.sort((a, b) => {
    if (sort === 'oldest') return String(a.createdAt).localeCompare(String(b.createdAt));
    if (sort === 'highest') return b.rating - a.rating || String(b.createdAt).localeCompare(String(a.createdAt));
    if (sort === 'lowest') return a.rating - b.rating || String(b.createdAt).localeCompare(String(a.createdAt));
    return String(b.createdAt).localeCompare(String(a.createdAt));
  });

  const distribution = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
  let sum = 0;
  for (const r of combined) {
    distribution[r.rating] = (distribution[r.rating] || 0) + 1;
    sum += r.rating;
  }

  return {
    reviews: combined,
    total: combined.length,
    averageRating: combined.length ? Number((sum / combined.length).toFixed(1)) : null,
    distribution,
    userAlreadyReviewed: Boolean(currentUserId && userReviews.some((r) => r.userId === currentUserId)),
  };
}

export function addProductReview(productId, user, { rating, title = '', comment, images = [] }) {
  const id = String(productId || '');
  if (!user?.id) return { ok: false, error: 'Please sign in to submit a review.' };
  const stars = Number(rating);
  if (!Number.isInteger(stars) || stars < 1 || stars > 5) return { ok: false, error: 'Select a rating between 1 and 5.' };
  const text = String(comment || '').trim();
  if (text.length < 5) return { ok: false, error: 'Review comment must be at least 5 characters.' };

  const data = readPlatformData();
  const existing = Array.isArray(data.reviews[id]) ? data.reviews[id] : [];
  if (existing.some((r) => r.userId === user.id)) {
    return { ok: false, error: 'You have already submitted a review for this product.' };
  }

  const orderId = hasUserPurchasedProduct(user.id, id);
  const review = {
    id: `rev_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    productId: id,
    userId: user.id,
    orderId: orderId || null,
    reviewerName: user.name,
    rating: stars,
    title: String(title || '').trim().slice(0, 120),
    comment: text.slice(0, 1000),
    images: Array.isArray(images) ? images.slice(0, 3) : [],
    verifiedPurchase: Boolean(orderId),
    helpfulVoters: [],
    createdAt: new Date().toISOString(),
  };

  updatePlatformData((d) => ({
    ...d,
    reviews: {
      ...d.reviews,
      [id]: [review, ...(Array.isArray(d.reviews[id]) ? d.reviews[id] : [])],
    },
  }));

  return { ok: true, review };
}

export function toggleReviewHelpful(productId, reviewId, userId) {
  if (!userId) return { ok: false, error: 'Sign in to mark reviews helpful.' };
  const id = String(productId || '');
  updatePlatformData((d) => {
    const list = Array.isArray(d.reviews[id]) ? d.reviews[id] : [];
    const next = list.map((r) => {
      if (r.id !== reviewId) return r;
      const set = new Set(Array.isArray(r.helpfulVoters) ? r.helpfulVoters : []);
      if (set.has(userId)) set.delete(userId);
      else set.add(userId);
      return { ...r, helpfulVoters: [...set] };
    });
    return { ...d, reviews: { ...d.reviews, [id]: next } };
  });
  return { ok: true };
}
