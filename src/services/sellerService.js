/**
 * SELLER MARKETPLACE SERVICE — FRONT END ONLY (no backend).
 *
 * Products, orders and seller accounts live in ONE localStorage key (`novatech-seller-data`).
 * Everything here is a pure function (data in -> data out) except the few functions that
 * read/write storage, so the logic is easy to unit-test and easy to swap for real API calls later.
 *
 * Limits of a browser-only demo: data is per browser, not shared between devices, anyone with
 * dev-tools can edit it, and photos are compressed JPEGs kept inside localStorage (~5 MB total).
 */
import { storage } from '../utils/storage.js';

export const SELLER_DATA_KEY = 'novatech-seller-data';
export const SELLER_CATEGORIES = ['Smartphones', 'Laptops', 'Tablets', 'Mobile Accessories', 'Watches'];
export const ORDER_STATUSES = ['Pending', 'Processing', 'Shipped', 'Delivered', 'Cancelled'];
export const SELLER_STATUSES = ['Active', 'Pending', 'Suspended'];
export const LOW_STOCK_LIMIT = 5;

const arr = (v) => (Array.isArray(v) ? v : []);
const pad = (n) => String(n).padStart(2, '0');
const isoDay = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const shortId = () => Math.random().toString(36).slice(2, 8);

// ---------- Demo sellers (so the "manage seller accounts" screen has something to manage) ----------
const DEMO_SELLERS = [
  { userId: 'demo_seller_1', business: 'Apex Electronics Ltd', contact: 'Rohit Sharma', email: 'rohit@apex-electronics.example', phone: '9876500011', category: 'Smartphones', status: 'Active', createdAt: '2026-08-12T10:00:00.000Z', sample: true },
  { userId: 'demo_seller_2', business: 'GadgetHub India', contact: 'Meera Nair', email: 'meera@gadgethub.example', phone: '9876500022', category: 'Mobile Accessories', status: 'Pending', createdAt: '2026-11-20T10:00:00.000Z', sample: true },
  { userId: 'demo_seller_3', business: 'TimeZone Watches', contact: 'Arjun Mehta', email: 'arjun@timezone.example', phone: '9876500033', category: 'Watches', status: 'Suspended', createdAt: '2026-09-03T10:00:00.000Z', sample: true },
];

export const defaultSellerData = () => ({ version: 1, products: [], orders: [], sellers: DEMO_SELLERS.map((s) => ({ ...s })) });

/** Makes sure whatever was in localStorage has the right shape (corrupt data -> safe defaults). */
export function sanitizeSellerData(raw) {
  if (!raw || typeof raw !== 'object') return defaultSellerData();
  const products = arr(raw.products).filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && Number.isFinite(Number(p.price)));
  const orders = arr(raw.orders).filter((o) => o && typeof o.id === 'string' && ORDER_STATUSES.includes(o.status) && Array.isArray(o.items));
  const sellers = arr(raw.sellers).filter((s) => s && typeof s.userId === 'string' && SELLER_STATUSES.includes(s.status));
  return { version: 1, products, orders, sellers: raw.sellers === undefined ? defaultSellerData().sellers : sellers };
}

export const readSellerData = () => sanitizeSellerData(storage.get(SELLER_DATA_KEY, null));
export const readSellerRaw = () => { try { return localStorage.getItem(SELLER_DATA_KEY); } catch { return null; } };
export const writeSellerData = (data) => storage.set(SELLER_DATA_KEY, data);

// ---------- Sample data (deterministic, so charts look the same for tests) ----------
function rng(seedText) {
  let h = 1779033703 ^ String(seedText).length;
  for (let i = 0; i < seedText.length; i += 1) { h = Math.imul(h ^ seedText.charCodeAt(i), 3432918353); h = (h << 13) | (h >>> 19); }
  let a = h >>> 0;
  return () => { // mulberry32
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SAMPLE_PRODUCTS = [
  ['Aero X Pro Smartphone', 'Smartphones', 24999, 40],
  ['Nova Book 14 Laptop', 'Laptops', 54999, 18],
  ['Slate Tab 10 Tablet', 'Tablets', 17999, 25],
  ['PulseFit Smartwatch', 'Watches', 6499, 60],
  ['Boom Wireless Earbuds', 'Mobile Accessories', 2499, 120],
  ['VoltMax 20000mAh Power Bank', 'Mobile Accessories', 1799, 75],
  ['Zen Mini Tablet 8', 'Tablets', 11999, 4],
  ['Orbit Chrono Watch', 'Watches', 8999, 0],
];
const SAMPLE_CUSTOMERS = ['Aarav Gupta', 'Diya Singh', 'Kabir Malhotra', 'Ishita Verma', 'Vihaan Kapoor', 'Ananya Joshi', 'Rahul Bansal', 'Simran Kaur', 'Aditya Rao', 'Priya Iyer', 'Harpreet Gill', 'Neha Agarwal'];
const PAYMENTS = ['UPI', 'Credit/Debit Card', 'Net Banking', 'Cash on Delivery'];

/** Builds sample products + ~50 orders spread over the last 9 months for one seller. */
export function buildSampleData(sellerId, now = new Date()) {
  const rand = rng(sellerId);
  const pick = (list) => list[Math.floor(rand() * list.length)];
  const products = SAMPLE_PRODUCTS.map(([name, category, price, stock], i) => ({
    id: `sp_${sellerId}_s${i}`.replace(/[^\w]/g, '_'), sellerId, name, category, price, stock, brand: '', description: `Sample listing: ${name}.`, image: '', sample: true,
    createdAt: new Date(now.getTime() - (i + 1) * 86400000 * 9).toISOString(),
  }));
  const orders = [];
  for (let n = 0; n < 52; n += 1) {
    // newer days are more likely -> a gently growing revenue curve
    const ageDays = Math.floor(Math.pow(rand(), 1.6) * 270);
    const date = new Date(now.getTime() - ageDays * 86400000);
    const lines = 1 + Math.floor(rand() * 3);
    const items = [];
    for (let l = 0; l < lines; l += 1) {
      const p = pick(products);
      if (items.some((x) => x.productId === p.id)) continue;
      items.push({ productId: p.id, name: p.name, price: p.price, quantity: 1 + Math.floor(rand() * 2) });
    }
    const total = items.reduce((s, i) => s + i.price * i.quantity, 0);
    let status;
    const r = rand();
    if (ageDays > 20) status = r < 0.08 ? 'Cancelled' : 'Delivered';
    else if (ageDays > 7) status = r < 0.06 ? 'Cancelled' : r < 0.6 ? 'Delivered' : 'Shipped';
    else status = r < 0.4 ? 'Pending' : r < 0.75 ? 'Processing' : 'Shipped';
    const customer = pick(SAMPLE_CUSTOMERS);
    orders.push({
      id: `NT-S${String(10000 + n * 7 + Math.floor(rand() * 6))}`, sellerId, customerName: customer,
      customerEmail: `${customer.toLowerCase().replace(/\s+/g, '.')}@example.com`, date: isoDay(date), items, total, status, payment: pick(PAYMENTS), sample: true,
    });
  }
  orders.sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
  return { products, orders };
}

// ---------- Reducer (all state changes in one pure place) ----------
export function sellerReducer(state, action) {
  switch (action.type) {
    case 'ADD_PRODUCT':
      return { ...state, products: [action.product, ...state.products] };
    case 'UPDATE_PRODUCT':
      return { ...state, products: state.products.map((p) => (p.id === action.id ? { ...p, ...action.patch } : p)) };
    case 'DELETE_PRODUCT':
      return { ...state, products: state.products.filter((p) => p.id !== action.id) };
    case 'SET_ORDER_STATUS':
      return { ...state, orders: state.orders.map((o) => (o.id === action.id && canChangeStatus(o.status, action.status) ? { ...o, status: action.status } : o)) };
    case 'CANCEL_ORDER': {
      const order = state.orders.find((o) => o.id === action.id);
      if (!order || !canCancel(order.status)) return state;
      // Cancelling puts the stock back on the shelf.
      const back = new Map(order.items.map((i) => [i.productId, i.quantity]));
      return {
        ...state,
        orders: state.orders.map((o) => (o.id === action.id ? { ...o, status: 'Cancelled' } : o)),
        products: state.products.map((p) => (back.has(p.id) ? { ...p, stock: p.stock + back.get(p.id) } : p)),
      };
    }
    case 'ADD_SELLER':
      return { ...state, sellers: [...state.sellers.filter((s) => s.userId !== action.seller.userId), action.seller] };
    case 'SET_SELLER_STATUS':
      return { ...state, sellers: state.sellers.map((s) => (s.userId === action.userId && SELLER_STATUSES.includes(action.status) ? { ...s, status: action.status } : s)) };
    case 'REMOVE_SELLER':
      return {
        ...state,
        sellers: state.sellers.filter((s) => s.userId !== action.userId),
        products: state.products.filter((p) => p.sellerId !== action.userId),
        orders: state.orders.filter((o) => o.sellerId !== action.userId),
      };
    case 'LOAD_SAMPLE': {
      const sample = buildSampleData(action.sellerId, action.now);
      return { ...state, products: [...sample.products, ...state.products.filter((p) => !(p.sample && p.sellerId === action.sellerId))], orders: [...sample.orders, ...state.orders.filter((o) => !(o.sample && o.sellerId === action.sellerId))] };
    }
    case 'CLEAR_SAMPLE':
      return { ...state, products: state.products.filter((p) => !(p.sample && p.sellerId === action.sellerId)), orders: state.orders.filter((o) => !(o.sample && o.sellerId === action.sellerId)) };
    default:
      return state;
  }
}

// ---------- Order rules ----------
const FLOW = ['Pending', 'Processing', 'Shipped', 'Delivered'];
export const canCancel = (status) => status === 'Pending' || status === 'Processing' || status === 'Shipped';
/** Statuses an order may move to: forward only (never back, never out of Delivered/Cancelled). */
export const nextStatuses = (status) => (FLOW.includes(status) ? FLOW.slice(FLOW.indexOf(status) + 1) : []);
export const canChangeStatus = (from, to) => nextStatuses(from).includes(to);

// ---------- Statistics for the dashboard ----------
export function computeStats(products, orders) {
  const live = orders.filter((o) => o.status !== 'Cancelled');
  return {
    revenue: live.reduce((s, o) => s + (Number(o.total) || 0), 0),
    totalOrders: orders.length,
    cancelledOrders: orders.length - live.length,
    customers: new Set(orders.map((o) => String(o.customerEmail || o.customerName).toLowerCase())).size,
    totalProducts: products.length,
    lowStock: products.filter((p) => p.stock > 0 && p.stock <= LOW_STOCK_LIMIT).length,
    outOfStock: products.filter((p) => p.stock <= 0).length,
  };
}

/** Revenue + order count for each of the last `months` calendar months (oldest first). */
export function monthlySeries(orders, months = 6, now = new Date()) {
  const buckets = [];
  for (let i = months - 1; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    buckets.push({ key: `${d.getFullYear()}-${pad(d.getMonth() + 1)}`, label: d.toLocaleString('en-IN', { month: 'short' }), revenue: 0, orders: 0 });
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  orders.forEach((o) => {
    const b = byKey.get(String(o.date).slice(0, 7));
    if (!b) return;
    b.orders += 1;
    if (o.status !== 'Cancelled') b.revenue += Number(o.total) || 0;
  });
  return buckets;
}

// ---------- Date ranges for the dashboard charts ----------
export const MAX_RANGE_MONTHS = 36;
export const toIsoDay = isoDay;

/** { from, to } (YYYY-MM-DD) covering the last `months` calendar months up to today. */
export function presetRange(months, now = new Date()) {
  return { from: isoDay(new Date(now.getFullYear(), now.getMonth() - (months - 1), 1)), to: isoDay(now) };
}

const monthSpan = (from, to) => {
  const a = new Date(`${from}T00:00:00`);
  const b = new Date(`${to}T00:00:00`);
  return (b.getFullYear() - a.getFullYear()) * 12 + (b.getMonth() - a.getMonth()) + 1;
};

/** '' when the range is usable, otherwise a message to show next to the date inputs. */
export function validateRange(from, to) {
  if (!from || !to) return 'Choose both a start and an end date.';
  if (Number.isNaN(new Date(`${from}T00:00:00`).getTime()) || Number.isNaN(new Date(`${to}T00:00:00`).getTime())) return 'Enter valid dates.';
  if (from > to) return 'The start date must be on or before the end date.';
  if (monthSpan(from, to) > MAX_RANGE_MONTHS) return `Please choose a range of ${MAX_RANGE_MONTHS / 12} years or less.`;
  return '';
}

export const filterOrdersByRange = (orders, from, to) => orders.filter((o) => (!from || o.date >= from) && (!to || o.date <= to));

/** Revenue + order count per calendar month between two dates (inclusive), oldest first. */
export function rangeSeries(orders, from, to) {
  const start = new Date(`${from}T00:00:00`);
  const end = new Date(`${to}T00:00:00`);
  const multiYear = start.getFullYear() !== end.getFullYear();
  const buckets = [];
  let y = start.getFullYear();
  let m = start.getMonth();
  while ((y < end.getFullYear() || (y === end.getFullYear() && m <= end.getMonth())) && buckets.length < MAX_RANGE_MONTHS) {
    const mon = new Date(y, m, 1).toLocaleString('en-IN', { month: 'short' });
    buckets.push({ key: `${y}-${pad(m + 1)}`, label: multiYear ? `${mon} ${String(y).slice(2)}` : mon, revenue: 0, orders: 0 });
    m += 1;
    if (m > 11) { m = 0; y += 1; }
  }
  const byKey = new Map(buckets.map((b) => [b.key, b]));
  filterOrdersByRange(orders, from, to).forEach((o) => {
    const b = byKey.get(String(o.date).slice(0, 7));
    if (!b) return;
    b.orders += 1;
    if (o.status !== 'Cancelled') b.revenue += Number(o.total) || 0;
  });
  return buckets;
}

export const statusCounts = (orders) => ORDER_STATUSES.map((status) => ({ status, count: orders.filter((o) => o.status === status).length }));
export const recentOrders = (orders, n = 6) => [...orders].sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0)).slice(0, n);

// ---------- Marketplace bridge: seller products -> public catalog, shop orders -> seller orders ----------
const slug = (s) => String(s).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

export function toCatalogProduct(p, seller) {
  const images = Array.isArray(p.images) && p.images.length ? p.images : p.image ? [p.image] : [];
  const image = images[0] || '';
  return {
    id: p.id, name: p.name, description: p.description || '', category: p.category, categorySlug: slug(p.category),
    brand: p.brand || seller?.business || '', price: Number(p.price), oldPrice: null, discount: 0, rating: null,
    stock: p.stock, inStock: p.stock > 0, availability: p.stock > 0 ? 'In Stock' : 'Out of Stock',
    image, images, tags: [], sku: p.id, weight: null, dimensions: null,
    warranty: '', shipping: '', returnPolicy: '', reviews: [], createdAt: p.createdAt || '',
    sellerId: p.sellerId, sellerName: seller?.business || '',
  };
}

/** Real (non-sample) products of ACTIVE sellers, in the shape the shop's catalog expects. */
export function getListedSellerProducts() {
  const data = readSellerData();
  const active = new Map(data.sellers.filter((s) => s.status === 'Active').map((s) => [s.userId, s]));
  return data.products.filter((p) => !p.sample && active.has(p.sellerId)).map((p) => toCatalogProduct(p, active.get(p.sellerId)));
}

export function getSellerProductById(id) {
  return getListedSellerProducts().find((p) => p.id === id) || null;
}

/**
 * Called when a shopper places an order: every item that belongs to a seller becomes an order in
 * that seller's dashboard and its stock goes down. Never throws, so it cannot break checkout.
 */
export function recordMarketplaceSale(order, buyer = {}) {
  try {
    const sellerItems = order.items.filter((i) => String(i.id).startsWith('sp_'));
    if (!sellerItems.length) return;
    const data = readSellerData();
    const bySeller = new Map();
    sellerItems.forEach((i) => {
      const product = data.products.find((p) => p.id === i.id);
      if (!product) return;
      if (!bySeller.has(product.sellerId)) bySeller.set(product.sellerId, []);
      bySeller.get(product.sellerId).push({ productId: product.id, name: i.name, price: i.price, quantity: i.quantity });
    });
    if (!bySeller.size) return;
    const newOrders = [...bySeller].map(([sellerId, items]) => ({
      id: bySeller.size > 1 ? `${order.id}-${shortId().slice(0, 2).toUpperCase()}` : order.id, sellerId,
      customerName: buyer.name || 'Customer', customerEmail: buyer.email || '', date: order.date, items,
      total: items.reduce((s, i) => s + i.price * i.quantity, 0), status: 'Pending', payment: order.paymentMethod || 'UPI',
    }));
    const sold = new Map();
    sellerItems.forEach((i) => sold.set(i.id, (sold.get(i.id) || 0) + i.quantity));
    writeSellerData({
      ...data,
      orders: [...newOrders, ...data.orders],
      products: data.products.map((p) => (sold.has(p.id) ? { ...p, stock: Math.max(0, p.stock - sold.get(p.id)) } : p)),
    });
  } catch { /* ignore: a seller-side problem must never block a shopper's checkout */ }
}

export const newProductId = () => `sp_${Date.now().toString(36)}${shortId()}`;
