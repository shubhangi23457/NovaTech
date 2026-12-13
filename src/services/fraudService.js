import { readPlatformData, updatePlatformData } from './platformStore.js';
import { storage, userKey } from '../utils/storage.js';

function createFlagIfNew(data, { userId, userName, userEmail, flagType, severity, reason, details }) {
  const cutoff = Date.now() - 12 * 3600 * 1000;
  const dup = data.fraudFlags.find((f) => f.userId === userId && f.flagType === flagType && f.status === 'Open' && Date.parse(f.createdAt) >= cutoff);
  if (dup) return null;
  return {
    id: `flg_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`,
    userId,
    userName: userName || 'Customer',
    userEmail: userEmail || '',
    flagType,
    severity,
    reason,
    details: details || {},
    status: 'Open',
    reviewedBy: null,
    reviewedAt: null,
    createdAt: new Date().toISOString(),
  };
}

/**
 * Inspects transactional patterns and flags unusual activity for manual admin review.
 * Never auto-blocks or permanently bans accounts on unverified signals.
 */
export function evaluateFraudSignals(user, context = {}) {
  if (!user?.id) return [];
  const data = readPlatformData();
  const userOrders = storage.get(userKey(user.id, 'orders'), []);
  const orders = Array.isArray(userOrders) ? userOrders : [];
  const dayAgo = Date.now() - 24 * 3600 * 1000;
  const tenMinsAgo = Date.now() - 10 * 60 * 1000;

  const newFlags = [];

  const failedPayments = data.payments.filter((p) => p.userId === user.id && p.status === 'Failed' && Date.parse(p.createdAt) >= dayAgo).length;
  if (failedPayments >= 2) {
    const f = createFlagIfNew(data, {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      flagType: 'REPEATED_FAILED_PAYMENTS',
      severity: failedPayments >= 4 ? 'High' : 'Medium',
      reason: `${failedPayments} failed payment attempts in the last 24 hours.`,
      details: { failedPayments },
    });
    if (f) newFlags.push(f);
  }

  const cancelled = orders.filter((o) => o && o.status === 'Cancelled').length;
  if (orders.length >= 3 && (cancelled >= 3 || cancelled / orders.length >= 0.6)) {
    const f = createFlagIfNew(data, {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      flagType: 'UNUSUAL_CANCELLATION_PATTERN',
      severity: cancelled >= 4 ? 'High' : 'Medium',
      reason: `${cancelled} of ${orders.length} orders cancelled.`,
      details: { totalOrders: orders.length, cancelledOrders: cancelled },
    });
    if (f) newFlags.push(f);
  }

  const rapidOrders = orders.filter((o) => o && o.createdAt && Date.parse(o.createdAt) >= tenMinsAgo).length;
  if (rapidOrders >= 4) {
    const f = createFlagIfNew(data, {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      flagType: 'RAPID_ORDER_ACTIVITY',
      severity: 'Medium',
      reason: `${rapidOrders} orders placed within 10 minutes.`,
      details: { rapidOrders },
    });
    if (f) newFlags.push(f);
  }

  if (Number(context.orderTotal) >= 250000 || Number(context.totalUnits) >= 15) {
    const f = createFlagIfNew(data, {
      userId: user.id,
      userName: user.name,
      userEmail: user.email,
      flagType: 'ABNORMAL_ORDER_PATTERN',
      severity: 'Low',
      reason: `High-value/volume order (₹${Number(context.orderTotal || 0).toLocaleString('en-IN')}, ${context.totalUnits || 0} units) flagged for manual review.`,
      details: { orderId: context.orderId, orderTotal: context.orderTotal, totalUnits: context.totalUnits },
    });
    if (f) newFlags.push(f);
  }

  if (newFlags.length > 0) {
    updatePlatformData((d) => ({ ...d, fraudFlags: [...newFlags, ...d.fraudFlags] }));
  }
  return newFlags;
}

export function updateFraudFlagStatus(flagId, status, reviewerName) {
  if (!['Open', 'Reviewed', 'Dismissed'].includes(status)) return;
  updatePlatformData((d) => ({
    ...d,
    fraudFlags: d.fraudFlags.map((f) => (f.id === flagId
      ? { ...f, status, reviewedBy: reviewerName || 'Admin', reviewedAt: new Date().toISOString() }
      : f)),
  }));
}
