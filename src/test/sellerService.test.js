import { describe, expect, it } from 'vitest';
import {
  SELLER_DATA_KEY, buildSampleData, canCancel, computeStats, defaultSellerData, getListedSellerProducts, monthlySeries,
  nextStatuses, readSellerData, recordMarketplaceSale, sanitizeSellerData, sellerReducer, statusCounts, writeSellerData,
} from '../services/sellerService.js';
import { __resetProductCache, getProductById, getProducts } from '../services/productService.js';
import { validateProduct } from '../utils/validation.js';
import { fitSize } from '../utils/image.js';
import { niceMax, compactInr } from '../components/charts/chartUtils.ts';
import { mockCatalogFetch } from './fixtures.js';
import { csvCell, ordersToCsv, toCsv } from '../utils/csv.ts';
import { roleOf } from '../services/authService.js';
import { ApiError, withRetry } from '../services/productService.js';
import { filterOrdersByRange, presetRange, rangeSeries, validateRange } from '../services/sellerService.js';
import { syncCreate, syncDelete, syncUpdate } from '../services/sellerApi.js';
import { vi } from 'vitest';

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

describe('date ranges for the charts', () => {
  const orders = [order({ id: 'a', date: '2026-12-01', total: 100, status: 'Delivered' }), order({ id: 'b', date: '2026-11-15', total: 50, status: 'Cancelled' }), order({ id: 'c', date: '2026-10-31', total: 70 }), order({ id: 'd', date: '2025-01-01', total: 999 })];
  it('builds a preset range ending today', () => {
    expect(presetRange(3, new Date(2026, 11, 3))).toEqual({ from: '2026-10-01', to: '2026-12-03' });
  });
  it('validates ranges', () => {
    expect(validateRange('', '2026-01-01')).toMatch(/both/i);
    expect(validateRange('2026-02-01', '2026-01-01')).toMatch(/on or before/i);
    expect(validateRange('2020-01-01', '2026-01-01')).toMatch(/3 years/);
    expect(validateRange('2026-01-01', '2026-06-01')).toBe('');
  });
  it('filters orders by day (inclusive) and buckets by month', () => {
    expect(filterOrdersByRange(orders, '2026-11-15', '2026-12-01').map((o) => o.id)).toEqual(['a', 'b']);
    const series = rangeSeries(orders, '2026-10-01', '2026-12-31');
    expect(series.map((s) => s.key)).toEqual(['2026-10', '2026-11', '2026-12']);
    expect(series.map((s) => s.revenue)).toEqual([70, 0, 100]);
  });
  it('adds the year to labels when the range spans years', () => {
    expect(rangeSeries([], '2025-12-01', '2026-01-31').map((s) => s.label)).toEqual(['Dec 25', 'Jan 26']);
  });
});

describe('CSV export', () => {
  it('escapes quotes, commas and newlines', () => {
    expect(csvCell('a,b')).toBe('"a,b"');
    expect(csvCell('say "hi"')).toBe('"say ""hi"""');
    expect(csvCell('line1\nline2')).toBe('"line1\nline2"');
    expect(csvCell(null)).toBe('');
    expect(csvCell(-5)).toBe('-5');
  });
  it('defuses spreadsheet formulas typed by customers', () => {
    expect(csvCell('=HYPERLINK("http://evil")')).toBe('"\'=HYPERLINK(""http://evil"")"');
    expect(csvCell('+1')).toBe("'+1");
    expect(csvCell('@SUM(A1)')).toBe("'@SUM(A1)");
  });
  it('writes one header row and one row per order', () => {
    const csv = ordersToCsv([order({ customerName: 'Asha, K.' })]);
    const lines = csv.split('\r\n');
    expect(lines).toHaveLength(2);
    expect(lines[0]).toBe('Order ID,Date,Customer,Email,Items,Total (INR),Status,Payment');
    expect(lines[1]).toBe('O1,2026-12-01,"Asha, K.",asha@example.com,A x2,200,Pending,UPI');
    expect(toCsv(['x'], [])).toBe('x');
  });
});

describe('API retry with back-off', () => {
  it('retries temporary failures and then succeeds', async () => {
    let calls = 0;
    const result = await withRetry(async () => { calls += 1; if (calls < 3) throw new ApiError('down', { kind: 'network' }); return 'ok'; }, { retries: 2, delay: 0 });
    expect(result).toBe('ok');
    expect(calls).toBe(3);
  });
  it('gives up after the retry limit', async () => {
    let calls = 0;
    await expect(withRetry(async () => { calls += 1; throw new ApiError('boom', { kind: 'http', status: 503 }); }, { retries: 2, delay: 0 })).rejects.toMatchObject({ status: 503 });
    expect(calls).toBe(3);
  });
  it('does not retry things that will never work (404, bad data)', async () => {
    let calls = 0;
    await expect(withRetry(async () => { calls += 1; throw new ApiError('missing', { kind: 'notfound', status: 404 }); }, { retries: 2, delay: 0 })).rejects.toMatchObject({ kind: 'notfound' });
    expect(calls).toBe(1);
  });
});

describe('roles', () => {
  const u = (id, email, createdAt) => ({ id, email, createdAt });
  it('makes the first account in the browser the admin', () => {
    const users = [u('2', 'b@x.com', '2026-02-01'), u('1', 'a@x.com', '2026-01-01')];
    expect(roleOf(users[1], users)).toBe('admin');
    expect(roleOf(users[0], users)).toBe('user');
  });
});

describe('demo API sync (POST / PUT / DELETE)', () => {
  const reply = (status, body = {}) => vi.spyOn(globalThis, 'fetch').mockResolvedValue({ ok: status < 400, status, json: async () => body });
  const p = { name: 'A', category: 'Laptops', price: 10, stock: 2, description: '', brand: '' };
  it('POSTs a new product and keeps the id the API returns', async () => {
    const spy = reply(201, { id: 195 });
    expect(await syncCreate(p)).toMatchObject({ status: 'synced', apiId: 195 });
    expect(spy.mock.calls[0][0]).toMatch(/\/products\/add$/);
    expect(JSON.parse(spy.mock.calls[0][1].body)).toMatchObject({ title: 'A', category: 'laptops' });
  });
  it('PUTs an update, and reports "simulated" when the demo API answers 404', async () => {
    reply(200, {});
    expect(await syncUpdate({ ...p, sync: { apiId: 195 } })).toMatchObject({ status: 'synced' });
    vi.restoreAllMocks();
    reply(404, { message: 'not found' });
    expect(await syncUpdate({ ...p, sync: { apiId: 195 } })).toMatchObject({ status: 'simulated' });
  });
  it('falls back to "local" when offline, and never throws', async () => {
    vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('Failed to fetch'));
    expect((await syncCreate(p)).status).toBe('local');
    expect((await syncDelete(5)).status).toBe('local');
  });
  it('sends DELETE for a known api id', async () => {
    const spy = reply(200, { isDeleted: true });
    expect((await syncDelete(195)).status).toBe('synced');
    expect(spy.mock.calls[0][1].method).toBe('DELETE');
  });
});
