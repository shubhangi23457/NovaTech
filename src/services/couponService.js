import { readPlatformData, updatePlatformData } from './platformStore.js';
import { storage, userKey } from '../utils/storage.js';

const getUserOrderCount = (userId) => {
  if (!userId) return 0;
  const orders = storage.get(userKey(userId, 'orders'), []);
  return Array.isArray(orders) ? orders.filter((o) => o && o.status !== 'Cancelled').length : 0;
};

export function validateCoupon({ code, subtotal, userId, now = new Date() }) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return { valid: false, reason: 'Please enter a coupon code.' };

  const { coupons } = readPlatformData();
  const coupon = coupons.find((c) => String(c.code).toUpperCase() === clean);
  if (!coupon) return { valid: false, reason: 'Coupon code not found.' };
  if (!coupon.active) return { valid: false, reason: 'This coupon is currently inactive.' };

  if (coupon.expiresAt) {
    const exp = new Date(`${String(coupon.expiresAt).slice(0, 10)}T23:59:59`);
    if (!Number.isNaN(exp.getTime()) && exp.getTime() < now.getTime()) {
      return { valid: false, reason: `Coupon ${coupon.code} expired on ${String(coupon.expiresAt).slice(0, 10)}.` };
    }
  }
  if (coupon.usageLimit != null && Number(coupon.usedCount || 0) >= Number(coupon.usageLimit)) {
    return { valid: false, reason: 'This coupon has reached its usage limit.' };
  }
  const amount = Number(subtotal) || 0;
  if (amount < Number(coupon.minOrder || 0)) {
    return { valid: false, reason: `Minimum order value of ₹${Number(coupon.minOrder).toLocaleString('en-IN')} is required.` };
  }
  if (coupon.firstOrderOnly && getUserOrderCount(userId) > 0) {
    return { valid: false, reason: 'This coupon is valid only on your first order.' };
  }

  let discountAmount = coupon.type === 'percent'
    ? Math.round((amount * Number(coupon.value)) / 100)
    : Math.round(Number(coupon.value));
  if (coupon.maxDiscount != null) discountAmount = Math.min(discountAmount, Number(coupon.maxDiscount));
  discountAmount = Math.max(0, Math.min(amount, discountAmount));

  return { valid: true, coupon, discountAmount };
}

export function getAvailableCoupons(subtotal, userId, now = new Date()) {
  const { coupons } = readPlatformData();
  return coupons
    .filter((c) => {
      if (!c.active) return false;
      if (!c.expiresAt) return true;
      const exp = new Date(`${String(c.expiresAt).slice(0, 10)}T23:59:59`);
      return Number.isNaN(exp.getTime()) || exp.getTime() >= now.getTime();
    })
    .map((c) => {
      const check = validateCoupon({ code: c.code, subtotal, userId, now });
      return {
        ...c,
        eligible: check.valid,
        reason: check.valid ? '' : check.reason,
        previewDiscount: check.valid ? check.discountAmount : 0,
      };
    });
}

export function recordCouponUsage(code) {
  const clean = String(code || '').trim().toUpperCase();
  if (!clean) return;
  updatePlatformData((d) => ({
    ...d,
    coupons: d.coupons.map((c) => (String(c.code).toUpperCase() === clean ? { ...c, usedCount: Number(c.usedCount || 0) + 1 } : c)),
  }));
}

export function saveCoupon(coupon) {
  const clean = String(coupon.code || '').trim().toUpperCase();
  if (!clean) return null;
  const entry = {
    code: clean,
    type: coupon.type === 'fixed' ? 'fixed' : 'percent',
    value: Math.max(1, Number(coupon.value) || 0),
    minOrder: Math.max(0, Number(coupon.minOrder) || 0),
    maxDiscount: coupon.maxDiscount !== '' && coupon.maxDiscount != null ? Math.max(0, Number(coupon.maxDiscount)) : null,
    firstOrderOnly: Boolean(coupon.firstOrderOnly),
    expiresAt: String(coupon.expiresAt || '').slice(0, 10),
    active: coupon.active !== false,
    usageLimit: coupon.usageLimit !== '' && coupon.usageLimit != null ? Math.max(1, Number(coupon.usageLimit)) : null,
    usedCount: Number(coupon.usedCount || 0),
    description: String(coupon.description || '').trim(),
  };
  updatePlatformData((d) => ({
    ...d,
    coupons: [entry, ...d.coupons.filter((c) => String(c.code).toUpperCase() !== clean)],
  }));
  return entry;
}

export function deleteCoupon(code) {
  const clean = String(code || '').trim().toUpperCase();
  updatePlatformData((d) => ({
    ...d,
    coupons: d.coupons.filter((c) => String(c.code).toUpperCase() !== clean),
  }));
}
