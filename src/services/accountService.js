// Per-user orders, addresses and rewards, kept in localStorage, plus marketplace payment/return/notification integration.
import { storage, userKey } from '../utils/storage.js';
import { ACHIEVEMENTS } from '../data/achievements.js';
import { recordMarketplaceSale } from './sellerService.js';
import { readPlatformData, updatePlatformData } from './platformStore.js';
import { recordCouponUsage } from './couponService.js';
import { pushNotification } from './notificationService.js';
import { evaluateFraudSignals } from './fraudService.js';

const today = () => new Date().toISOString().split('T')[0];
const arr = (v) => (Array.isArray(v) ? v : []);

export const ORDER_TRACKING_STAGES = [
  'Order Confirmed',
  'Processing',
  'Packed',
  'Shipped',
  'Out for Delivery',
  'Delivered',
];

// ---- Orders ----
export const getOrders = (userId) => arr(storage.get(userKey(userId, 'orders'), []));
const saveOrders = (userId, orders) => storage.set(userKey(userId, 'orders'), orders);

export const createOrderId = () => `NT-${new Date().getFullYear()}-${Math.floor(10000 + Math.random() * 90000)}`;
export const createTransactionId = () => `TXN-${new Date().getFullYear()}-${Math.random().toString(36).slice(2, 8).toUpperCase()}`;

export function addOrder(userId, order, buyer = {}) {
  const now = new Date();
  const eta = order.estimatedDelivery || new Date(now.getTime() + 4 * 86400000).toISOString().split('T')[0];
  const txnId = order.transactionId || createTransactionId();
  const enrichedOrder = {
    ...order,
    status: order.status || 'Order Confirmed',
    trackingStep: order.trackingStep || 1,
    estimatedDelivery: eta,
    transactionId: txnId,
    paymentStatus: order.paymentMethod === 'Cash on Delivery' ? 'Pending' : 'Success',
    createdAt: order.createdAt || now.toISOString(),
    trackingHistory: Array.isArray(order.trackingHistory) && order.trackingHistory.length
      ? order.trackingHistory
      : [{ stage: 'Order Confirmed', note: 'Order confirmed and queued for processing.', at: now.toISOString() }],
  };

  saveOrders(userId, [enrichedOrder, ...getOrders(userId)]);
  recordMarketplaceSale(enrichedOrder, { ...buyer, userId });

  if (enrichedOrder.couponCode) recordCouponUsage(enrichedOrder.couponCode);

  updatePlatformData((d) => ({
    ...d,
    payments: [
      {
        id: `pay_${Date.now().toString(36)}`,
        transactionId: txnId,
        orderId: enrichedOrder.id,
        userId,
        customerName: buyer.name || 'Customer',
        customerEmail: buyer.email || '',
        method: enrichedOrder.paymentMethod || 'UPI',
        amount: Number(enrichedOrder.total || 0),
        status: enrichedOrder.paymentStatus,
        failureReason: '',
        maskedRef: `${String(enrichedOrder.paymentMethod || 'UPI').slice(0, 3).toUpperCase()}-****`,
        createdAt: now.toISOString(),
      },
      ...d.payments,
    ],
  }));

  pushNotification(userId, {
    type: 'order',
    title: `Order ${enrichedOrder.id} confirmed`,
    message: `Your order for ₹${Number(enrichedOrder.total || 0).toLocaleString('en-IN')} is confirmed. Estimated delivery: ${eta}.`,
    link: '/orders',
  });
  pushNotification(userId, {
    type: 'payment',
    title: enrichedOrder.paymentMethod === 'Cash on Delivery' ? 'Cash on Delivery scheduled' : 'Payment confirmed',
    message: `Transaction ${txnId} (${enrichedOrder.paymentMethod}) — ₹${Number(enrichedOrder.total || 0).toLocaleString('en-IN')}.`,
    link: '/orders',
  });

  const totalUnits = arr(enrichedOrder.items).reduce((s, i) => s + Number(i.quantity || 1), 0);
  evaluateFraudSignals({ id: userId, name: buyer.name, email: buyer.email }, {
    orderId: enrichedOrder.id,
    orderTotal: enrichedOrder.total,
    totalUnits,
  });

  const points = Math.round(enrichedOrder.total * 0.1);
  addRewardPoints(userId, points, `Purchase Cashback #${enrichedOrder.id}`);
  const unlocked = evaluateAchievements(userId);
  return { points, unlocked, order: enrichedOrder };
}

export function recordFailedPayment(user, { amount, method, reason = 'Payment authorization declined (simulated)' }) {
  if (!user?.id) return null;
  const txnId = createTransactionId();
  const entry = {
    id: `pay_${Date.now().toString(36)}`,
    transactionId: txnId,
    orderId: null,
    userId: user.id,
    customerName: user.name || 'Customer',
    customerEmail: user.email || '',
    method: method || 'UPI',
    amount: Number(amount || 0),
    status: 'Failed',
    failureReason: reason,
    maskedRef: `${String(method || 'UPI').slice(0, 3).toUpperCase()}-****`,
    createdAt: new Date().toISOString(),
  };
  updatePlatformData((d) => ({ ...d, payments: [entry, ...d.payments] }));
  pushNotification(user.id, {
    type: 'payment',
    title: 'Payment failed',
    message: `Payment of ₹${Number(amount || 0).toLocaleString('en-IN')} via ${method} failed (${txnId}).`,
    link: '/checkout',
  });
  evaluateFraudSignals(user, { orderTotal: amount });
  return entry;
}

export function requestOrderReturn(user, order, reason = 'Defect / Replacement') {
  if (!user?.id || !order?.id) return null;
  const now = new Date().toISOString();
  const nextOrders = getOrders(user.id).map((o) => {
    if (o.id !== order.id) return o;
    const history = arr(o.trackingHistory);
    return {
      ...o,
      returnRequested: true,
      returnReason: reason,
      status: 'Return Requested',
      trackingHistory: [...history, { stage: 'Return Requested', note: `Customer requested return: ${reason}`, at: now }],
    };
  });
  saveOrders(user.id, nextOrders);

  const sellerItem = arr(order.items).find((i) => String(i.sellerId || i.id || '').startsWith('sp_'));
  const ret = {
    id: `ret_${Date.now().toString(36)}`,
    orderId: order.id,
    userId: user.id,
    customerName: user.name || 'Customer',
    customerEmail: user.email || '',
    sellerId: sellerItem?.sellerId || '',
    items: arr(order.items),
    reason,
    status: 'Requested',
    rejectionReason: '',
    refundAmount: Number(order.total || 0),
    refundStatus: 'Pending',
    createdAt: now,
    updatedAt: now,
  };
  updatePlatformData((d) => ({
    ...d,
    returns: [ret, ...d.returns.filter((r) => r.orderId !== order.id)],
  }));

  pushNotification(user.id, {
    type: 'return',
    title: `Return requested for #${order.id}`,
    message: `Return request (${reason}) submitted and pending review.`,
    link: '/orders',
  });

  if (sellerItem?.sellerId) {
    pushNotification(sellerItem.sellerId, {
      type: 'return',
      title: `New return request: #${order.id}`,
      message: `${user.name} requested a return (${reason}).`,
      link: '/seller/dashboard/returns',
    });
  }

  return nextOrders;
}

export function resolveReturnRequest(returnId, { action, rejectionReason = '' }) {
  const data = readPlatformData();
  const ret = data.returns.find((r) => r.id === returnId);
  if (!ret) return null;

  const now = new Date().toISOString();
  let nextStatus = ret.status;
  let nextRefundStatus = ret.refundStatus;
  let nextRejection = ret.rejectionReason || '';

  if (action === 'approve') {
    nextStatus = 'Approved';
    nextRefundStatus = 'Processing';
  } else if (action === 'reject') {
    nextStatus = 'Rejected';
    nextRefundStatus = 'Rejected';
    nextRejection = rejectionReason || 'Does not meet return policy criteria.';
  } else if (action === 'refund') {
    nextStatus = 'Refunded';
    nextRefundStatus = 'Refunded';
  }

  updatePlatformData((d) => ({
    ...d,
    returns: d.returns.map((r) => (r.id === returnId
      ? { ...r, status: nextStatus, refundStatus: nextRefundStatus, rejectionReason: nextRejection, updatedAt: now }
      : r)),
    payments: nextRefundStatus === 'Refunded'
      ? d.payments.map((p) => (p.orderId === ret.orderId && p.status === 'Success' ? { ...p, status: 'Refunded' } : p))
      : d.payments,
  }));

  // Sync status onto customer order record
  if (ret.userId) {
    const orders = getOrders(ret.userId).map((o) => {
      if (o.id !== ret.orderId) return o;
      return {
        ...o,
        status: nextStatus === 'Refunded' ? 'Refunded' : nextStatus === 'Rejected' ? 'Return Rejected' : 'Return Approved',
        returnInfo: { status: nextStatus, refundStatus: nextRefundStatus, rejectionReason: nextRejection, updatedAt: now },
      };
    });
    saveOrders(ret.userId, orders);
    pushNotification(ret.userId, {
      type: 'return',
      title: `Return update for #${ret.orderId}: ${nextStatus}`,
      message: nextStatus === 'Rejected'
        ? `Return rejected: ${nextRejection}`
        : `Return ${nextStatus.toLowerCase()} · Refund status: ${nextRefundStatus}.`,
      link: '/orders',
    });
  }
  return true;
}

export function updateOrder(userId, orderId, patch) {
  const orders = getOrders(userId).map((o) => (o.id === orderId ? { ...o, ...patch } : o));
  saveOrders(userId, orders);
  return orders;
}

// ---- Addresses ----
export const getAddresses = (userId) => arr(storage.get(userKey(userId, 'addresses'), []));
export const saveAddresses = (userId, list) => storage.set(userKey(userId, 'addresses'), list);

// ---- Rewards ----
const defaultRewards = () => ({
  points: 100,
  unlockedAchievements: [],
  history: [{ action: 'Created Account', points: 100, date: today() }],
});

export function getRewards(userId) {
  const r = storage.get(userKey(userId, 'rewards'), null);
  if (!r || typeof r.points !== 'number') return defaultRewards();
  return { points: r.points, unlockedAchievements: arr(r.unlockedAchievements), history: arr(r.history) };
}
const saveRewards = (userId, r) => storage.set(userKey(userId, 'rewards'), r);

export function addRewardPoints(userId, points, action) {
  if (!(points > 0)) return;
  const r = getRewards(userId);
  saveRewards(userId, { ...r, points: r.points + points, history: [{ action, points, date: today() }, ...r.history] });
}

/** Idempotently unlock achievements. Returns the list of newly unlocked ones. */
export function evaluateAchievements(userId, { wishlistCount = 0, explored = false } = {}) {
  const r = getRewards(userId);
  const unlocked = new Set(r.unlockedAchievements);
  const orders = getOrders(userId);
  const newly = [];
  const unlock = (id) => {
    if (unlocked.has(id)) return;
    const a = ACHIEVEMENTS.find((x) => x.id === id);
    if (!a) return;
    unlocked.add(id);
    newly.push(a);
  };
  const items = orders.reduce((n, o) => n + arr(o.items).reduce((s, i) => s + (i.quantity || 0), 0), 0);
  const spend = orders.reduce((s, o) => s + (o.total || 0), 0);
  if (wishlistCount > 0) unlock('first_wishlist');
  if (explored) unlock('explorer');
  if (orders.length >= 1) unlock('first_purchase');
  if (orders.length >= 2) unlock('repeat_customer');
  if (items >= 3) unlock('three_products');
  if (spend >= 5000) unlock('spend_5000');
  if (spend >= 10000) unlock('spend_10000');
  if (orders.some((o) => arr(o.items).some((i) => (i.discount || 0) >= 20))) unlock('deal_hunter');
  if (!newly.length) return [];
  const bonus = newly.reduce((s, a) => s + a.points, 0);
  saveRewards(userId, {
    points: r.points + bonus,
    unlockedAchievements: [...unlocked],
    history: [...newly.map((a) => ({ action: `Unlocked Achievement: ${a.name}`, points: a.points, date: today() })), ...r.history],
  });
  return newly;
}
