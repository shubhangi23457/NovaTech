// Central browser-side store for cross-role marketplace data (coupons, campaigns, payments,
// returns, reviews, price history, price alerts, inventory logs, fraud flags, newsletter).
// Browser-only demo persistence via localStorage (not a secure replacement for a production database).
import { storage } from '../utils/storage.js';

export const PLATFORM_DATA_KEY = 'novatech-platform-data';

const inDays = (days) => new Date(Date.now() + days * 86400000).toISOString();

export const defaultCoupons = () => [
  {
    code: 'WELCOME10',
    type: 'percent',
    value: 10,
    minOrder: 1000,
    maxDiscount: 2000,
    firstOrderOnly: false,
    expiresAt: inDays(180).slice(0, 10),
    active: true,
    usageLimit: 500,
    usedCount: 0,
    description: '10% off orders ₹1,000+ (up to ₹2,000)',
  },
  {
    code: 'FIRST500',
    type: 'fixed',
    value: 500,
    minOrder: 2500,
    maxDiscount: null,
    firstOrderOnly: true,
    expiresAt: inDays(180).slice(0, 10),
    active: true,
    usageLimit: 500,
    usedCount: 0,
    description: '₹500 off your first order above ₹2,500',
  },
  {
    code: 'TECH15',
    type: 'percent',
    value: 15,
    minOrder: 15000,
    maxDiscount: 4000,
    firstOrderOnly: false,
    expiresAt: inDays(90).slice(0, 10),
    active: true,
    usageLimit: 200,
    usedCount: 0,
    description: '15% off orders ₹15,000+ (up to ₹4,000)',
  },
  {
    code: 'EXPIRED50',
    type: 'percent',
    value: 50,
    minOrder: 500,
    maxDiscount: 5000,
    firstOrderOnly: false,
    expiresAt: inDays(-10).slice(0, 10),
    active: true,
    usageLimit: 100,
    usedCount: 0,
    description: 'Expired seasonal coupon (validation demo)',
  },
];

export const defaultCampaigns = () => [
  {
    id: 'cmp_flash',
    title: 'Flash Tech Drop',
    subtitle: 'Limited-time markdowns across flagship audio, laptops & phones.',
    type: 'flash_sale',
    discountPct: 20,
    bannerText: 'FLASH SALE LIVE · EXTRA SAVINGS WITH TECH15 · FREE EXPRESS DELIVERY ABOVE ₹999',
    startAt: inDays(-1).slice(0, 10),
    endAt: inDays(7).slice(0, 10),
    active: true,
    createdAt: new Date().toISOString(),
  },
  {
    id: 'cmp_welcome',
    title: 'New Shopper Welcome',
    subtitle: 'Save ₹500 on your first order above ₹2,500 with code FIRST500.',
    type: 'banner',
    discountPct: 10,
    bannerText: 'FIRST ORDER BONUS: USE FIRST500 FOR ₹500 OFF · USE WELCOME10 FOR 10% OFF',
    startAt: inDays(-1).slice(0, 10),
    endAt: inDays(120).slice(0, 10),
    active: true,
    createdAt: new Date().toISOString(),
  },
];

export const defaultPlatformData = () => ({
  version: 1,
  coupons: defaultCoupons(),
  campaigns: defaultCampaigns(),
  payments: [],
  returns: [],
  reviews: {},
  priceHistory: {},
  priceAlerts: [],
  inventoryLogs: [],
  fraudFlags: [],
  newsletter: [],
  customerOrdersIndex: [], // summary index for admin analytics across all registered users
});

const arr = (v) => (Array.isArray(v) ? v : []);
const obj = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export function sanitizePlatformData(raw) {
  if (!raw || typeof raw !== 'object') return defaultPlatformData();
  const base = defaultPlatformData();
  return {
    version: 1,
    coupons: raw.coupons === undefined ? base.coupons : arr(raw.coupons).filter((c) => c && c.code),
    campaigns: raw.campaigns === undefined ? base.campaigns : arr(raw.campaigns).filter((c) => c && c.id),
    payments: arr(raw.payments),
    returns: arr(raw.returns),
    reviews: obj(raw.reviews),
    priceHistory: obj(raw.priceHistory),
    priceAlerts: arr(raw.priceAlerts),
    inventoryLogs: arr(raw.inventoryLogs),
    fraudFlags: arr(raw.fraudFlags),
    newsletter: arr(raw.newsletter),
    customerOrdersIndex: arr(raw.customerOrdersIndex),
  };
}

export function readPlatformData() {
  return sanitizePlatformData(storage.get(PLATFORM_DATA_KEY, null));
}

export function writePlatformData(data) {
  const ok = storage.set(PLATFORM_DATA_KEY, data);
  if (ok && typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent('novatech:platform-updated'));
  }
  return ok;
}

export function updatePlatformData(updater) {
  const current = readPlatformData();
  const next = updater(current);
  writePlatformData(next);
  return next;
}
