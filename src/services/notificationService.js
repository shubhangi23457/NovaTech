import { storage, userKey } from '../utils/storage.js';

const MAX_NOTIFICATIONS = 100;
const arr = (v) => (Array.isArray(v) ? v : []);

export const NOTIFICATION_TYPES = {
  order: 'Order Update',
  payment: 'Payment',
  delivery: 'Delivery',
  price_drop: 'Price Drop',
  stock: 'Back in Stock',
  offer: 'Offers & Coupons',
  return: 'Returns & Refunds',
};

export function sanitizeNotifications(raw) {
  return arr(raw)
    .filter((n) => n && typeof n.id === 'string' && typeof n.title === 'string')
    .slice(0, MAX_NOTIFICATIONS);
}

export function getNotifications(userId) {
  if (!userId) return [];
  return sanitizeNotifications(storage.get(userKey(userId, 'notifications'), []));
}

function saveNotifications(userId, list) {
  if (!userId) return [];
  const next = sanitizeNotifications(list);
  storage.set(userKey(userId, 'notifications'), next);
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('novatech:notifications', { detail: { userId } }));
  }
  return next;
}

export function pushNotification(userId, { type = 'order', title, message, link = '' }) {
  if (!userId || !title) return null;
  const note = {
    id: `ntf_${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`,
    type,
    title: String(title).slice(0, 140),
    message: String(message || '').slice(0, 400),
    link: String(link || ''),
    isRead: false,
    createdAt: new Date().toISOString(),
  };
  saveNotifications(userId, [note, ...getNotifications(userId)]);
  return note;
}

export function markNotificationRead(userId, id) {
  return saveNotifications(userId, getNotifications(userId).map((n) => (n.id === id ? { ...n, isRead: true } : n)));
}

export function markAllNotificationsRead(userId) {
  return saveNotifications(userId, getNotifications(userId).map((n) => ({ ...n, isRead: true })));
}

export function deleteNotification(userId, id) {
  return saveNotifications(userId, getNotifications(userId).filter((n) => n.id !== id));
}

export function clearAllNotifications(userId) {
  return saveNotifications(userId, []);
}
