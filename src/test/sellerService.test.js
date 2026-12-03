import { describe, expect, it } from 'vitest';
import {
  SELLER_DATA_KEY, buildSampleData, canCancel, computeStats, defaultSellerData, getListedSellerProducts, monthlySeries,
  nextStatuses, readSellerData, recordMarketplaceSale, sanitizeSellerData, sellerReducer, statusCounts, writeSellerData,
} from '../services/sellerService.js';
import { __resetProductCache, getProductById, getProducts } from '../services/productService.js';
import { validateProduct } from '../utils/validation.js';
import { fitSize } from '../utils/image.js';
import { niceMax, compactInr } from '../components/charts/chartUtils.js';
import { mockCatalogFetch } from './fixtures.js';

const order = (over = {}) => ({ id: 'O1', sellerId: 'u1', customerName: 'Asha', customerEmail: 'asha@example.com', date: '2026-12-01', items: [{ productId: 'sp_a', name: 'A', price: 100, quantity: 2 }], total: 200, status: 'Pending', payment: 'UPI', ...over });
const product = (over = {}) => ({ id: 'sp_a', sellerId: 'u1', name: 'A', category: 'Laptops', price: 100, stock: 3, ...over });
const activeSeller = (userId = 'u1') => ({ userId, business: 'Test Store', contact: 'T', email: 't@example.com', phone: '9876543210', category: 'Laptops', status: 'Active', createdAt: '2026-01-01T00:00:00.000Z' });

describe('order rules', () => {
  it('only allows moving forward', () => {
    expect(nextStatuses('Pending')).toEqual(['Processing', 'Shipped', 'Delivered']);
    expect(nextStatuses('Shipped')).toEqual(['Delivered']);
    expect(nextStatuses('Delivered')).toEqual([]);
    expect(nextStatuses('Cancelled')).toEqual([]);
  });
  it('allows cancelling only open orders', () => {
    expect(canCancel('Pending')).toBe(true);
    expect(canCancel('Shipped')).toBe(true);
    expect(canCancel('Delivered')).toBe(false);
    expect(canCancel('Cancelled')).toBe(false);
  });
});

describe('statistics', () => {
  it('computes totals and ignores cancelled orders in revenue', () => {
    const orders = [order({ id: 'a', total: 1000, status: 'Delivered' }), order({ id: 'b', total: 500, status: 'Cancelled', customerEmail: 'b@example.com' }), order({ id: 'c', total: 200 })];
    const products = [product({ id: 'p1', stock: 0 }), product({ id: 'p2', stock: 3 }), product({ id: 'p3', stock: 10 })];
    expect(computeStats(products, orders)).toEqual({ revenue: 1200, totalOrders: 3, cancelledOrders: 1, customers: 2, totalProducts: 3, lowStock: 1, outOfStock: 1 });
  });
  it('buckets orders by month, oldest first, and skips older months', () => {
    const now = new Date(2026, 11, 3);
    const series = monthlySeries([
      order({ date: '2026-12-01', total: 100, status: 'Delivered' }),
      order({ id: 'x', date: '2026-11-15', total: 50, status: 'Cancelled' }),
      order({ id: 'y', date: '2026-10-31', total: 70 }),
      order({ id: 'z', date: '2025-01-01', total: 999 }),
    ], 3, now);
    expect(series.map((s) => s.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(series.map((s) => s.revenue)).toEqual([70, 0, 100]);
    expect(series.map((s) => s.orders)).toEqual([1, 1, 1]);
  });
  it('counts orders per status', () => {
    const counts = statusCounts([order(), order({ id: 'b', status: 'Delivered' }), order({ id: 'c', status: 'Delivered' })]);
    expect(counts.find((c) => c.status === 'Delivered').count).toBe(2);
    expect(counts.find((c) => c.status === 'Pending').count).toBe(1);
    expect(counts.find((c) => c.status === 'Cancelled').count).toBe(0);
  });
});

describe('sample data', () => {
  it('is deterministic and internally consistent', () => {
    const now = new Date(2026, 11, 3);
    const a = buildSampleData('u1', now);
    const b = buildSampleData('u1', now);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.products).toHaveLength(8);
    expect(a.orders).toHaveLength(52);
    a.orders.forEach((o) => expect(o.total).toBe(o.items.reduce((s, i) => s + i.price * i.quantity, 0)));
    expect(a.products.every((p) => p.sample && p.sellerId === 'u1')).toBe(true);
  });
});

describe('sellerReducer', () => {
  const base = () => ({ ...defaultSellerData(), products: [product()], orders: [order()], sellers: [activeSeller()] });

  it('adds, updates and deletes products', () => {
    let s = sellerReducer(base(), { type: 'ADD_PRODUCT', product: product({ id: 'sp_b', name: 'B' }) });
    expect(s.products.map((p) => p.id)).toEqual(['sp_b', 'sp_a']);
    s = sellerReducer(s, { type: 'UPDATE_PRODUCT', id: 'sp_b', patch: { price: 5 } });
    expect(s.products[0].price).toBe(5);
    s = sellerReducer(s, { type: 'DELETE_PRODUCT', id: 'sp_b' });
    expect(s.products.map((p) => p.id)).toEqual(['sp_a']);
  });
  it('moves an order forward but ignores backwards moves', () => {
    let s = sellerReducer(base(), { type: 'SET_ORDER_STATUS', id: 'O1', status: 'Shipped' });
    expect(s.orders[0].status).toBe('Shipped');
    s = sellerReducer(s, { type: 'SET_ORDER_STATUS', id: 'O1', status: 'Pending' });
    expect(s.orders[0].status).toBe('Shipped');
  });
  it('cancelling puts stock back, and a delivered order cannot be cancelled', () => {
    let s = sellerReducer(base(), { type: 'CANCEL_ORDER', id: 'O1' });
    expect(s.orders[0].status).toBe('Cancelled');
    expect(s.products[0].stock).toBe(5); // 3 + 2 returned
    s = sellerReducer(s, { type: 'CANCEL_ORDER', id: 'O1' }); // already cancelled: no double restock
    expect(s.products[0].stock).toBe(5);
    const delivered = { ...base(), orders: [order({ status: 'Delivered' })] };
    expect(sellerReducer(delivered, { type: 'CANCEL_ORDER', id: 'O1' })).toBe(delivered);
  });
  it('manages seller accounts and removes their data with them', () => {
    let s = sellerReducer(base(), { type: 'SET_SELLER_STATUS', userId: 'u1', status: 'Suspended' });
    expect(s.sellers[0].status).toBe('Suspended');
    s = sellerReducer(s, { type: 'SET_SELLER_STATUS', userId: 'u1', status: 'bogus' });
    expect(s.sellers[0].status).toBe('Suspended');
    s = sellerReducer(s, { type: 'REMOVE_SELLER', userId: 'u1' });
    expect(s.sellers).toHaveLength(0);
    expect(s.products).toHaveLength(0);
    expect(s.orders).toHaveLength(0);
  });
  it('loads sample data once (no duplicates) and clears only sample items', () => {
    const now = new Date(2026, 11, 3);
    let s = sellerReducer(base(), { type: 'LOAD_SAMPLE', sellerId: 'u1', now });
    s = sellerReducer(s, { type: 'LOAD_SAMPLE', sellerId: 'u1', now });
    expect(s.products.filter((p) => p.sample)).toHaveLength(8);
    s = sellerReducer(s, { type: 'CLEAR_SAMPLE', sellerId: 'u1' });
    expect(s.products.map((p) => p.id)).toEqual(['sp_a']);
    expect(s.orders.map((o) => o.id)).toEqual(['O1']);
  });
});

describe('storage safety', () => {
  it('falls back to defaults for missing or corrupted data', () => {
    expect(sanitizeSellerData(null).sellers).toHaveLength(3);
    const clean = sanitizeSellerData({ products: [null, { id: 1 }, product()], orders: [{ id: 'x', status: 'Weird', items: [] }, order()], sellers: [{ userId: 'u', status: 'Nope' }] });
    expect(clean.products).toHaveLength(1);
    expect(clean.orders).toHaveLength(1);
    expect(clean.sellers).toHaveLength(0);
  });
  it('reads whatever was written', () => {
    writeSellerData({ ...defaultSellerData(), products: [product()] });
    expect(readSellerData().products).toHaveLength(1);
    localStorage.setItem(SELLER_DATA_KEY, '{not json');
    expect(readSellerData().products).toEqual([]);
  });
});

describe('marketplace bridge', () => {
  const seed = (extra = {}) => writeSellerData({ ...defaultSellerData(), sellers: [activeSeller()], products: [product({ stock: 5 })], ...extra });

  it('lists real products of active sellers only', () => {
    seed({ products: [product({ stock: 5 }), product({ id: 'sp_sample', sample: true }), product({ id: 'sp_other', sellerId: 'u2' })], sellers: [activeSeller(), { ...activeSeller('u2'), status: 'Suspended' }] });
    const listed = getListedSellerProducts();
    expect(listed.map((p) => p.id)).toEqual(['sp_a']);
    expect(listed[0]).toMatchObject({ inStock: true, rating: null, reviews: [], brand: 'Test Store' });
  });
  it('turns a shop order into a seller order and lowers stock', () => {
    seed();
    recordMarketplaceSale(
      { id: 'NT-2026-1', date: '2026-12-03', paymentMethod: 'UPI', items: [{ id: 'sp_a', name: 'A', price: 100, quantity: 2 }, { id: '12', name: 'API item', price: 5, quantity: 1 }] },
      { name: 'Buyer', email: 'buyer@example.com' }
    );
    const data = readSellerData();
    expect(data.orders).toHaveLength(1);
    expect(data.orders[0]).toMatchObject({ id: 'NT-2026-1', sellerId: 'u1', customerName: 'Buyer', total: 200, status: 'Pending' });
    expect(data.orders[0].items).toHaveLength(1);
    expect(data.products[0].stock).toBe(3);
  });
  it('ignores orders that contain no seller products', () => {
    seed();
    recordMarketplaceSale({ id: 'NT-2026-2', date: '2026-12-03', items: [{ id: '12', name: 'API item', price: 5, quantity: 1 }] }, {});
    expect(readSellerData().orders).toHaveLength(0);
  });
  it('shows seller products in the shop catalog and product page', async () => {
    seed();
    __resetProductCache();
    mockCatalogFetch();
    const all = await getProducts();
    expect(all).toHaveLength(5);
    expect(all[0].id).toBe('sp_a');
    expect((await getProductById('sp_a')).name).toBe('A');
    await expect(getProductById('sp_missing')).rejects.toMatchObject({ kind: 'notfound' });
  });
});

describe('product validation, image sizing and chart helpers', () => {
  it('validates the product form', () => {
    expect(Object.keys(validateProduct({ name: '', category: '', price: '', stock: '' })).sort()).toEqual(['category', 'name', 'price', 'stock']);
    expect(validateProduct({ name: 'Phone', category: 'Smartphones', price: '999', stock: '3', description: 'x'.repeat(501) }).description).toMatch(/at most 500/);
    expect(validateProduct({ name: 'Phone', category: 'Smartphones', price: '999', stock: '3', description: 'ok', brand: 'B' })).toEqual({});
    expect(validateProduct({ name: 'Phone', category: 'Smartphones', price: '-1', stock: '1.5' })).toMatchObject({ price: expect.any(String), stock: expect.any(String) });
  });
  it('shrinks big photos but never enlarges small ones', () => {
    expect(fitSize(1440, 1080)).toEqual({ width: 720, height: 540 });
    expect(fitSize(300, 200)).toEqual({ width: 300, height: 200 });
    expect(fitSize(0, 0)).toEqual({ width: 0, height: 0 });
  });
  it('rounds chart axes', () => {
    expect(niceMax(0)).toBe(1);
    expect(niceMax(730)).toBe(1000);
    expect(niceMax(1800)).toBe(2000);
    expect(compactInr(45000)).toBe('₹45K');
    expect(compactInr(250000)).toBe('₹2.5L');
  });
});
