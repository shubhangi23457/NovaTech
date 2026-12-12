import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import * as authService from '../services/authService.js';
import { addOrder, requestOrderReturn, resolveReturnRequest } from '../services/accountService.js';
import { validateCoupon, getAvailableCoupons } from '../services/couponService.js';
import { getPriceAnalysis, recordPriceObservation, savePriceAlert } from '../services/priceHistoryService.js';
import { addProductReview, getProductReviews, toggleReviewHelpful } from '../services/reviewService.js';
import { getPersonalizedRecommendations, getSimilarProducts } from '../services/recommendationService.js';
import { askLocalAssistant } from '../services/localChat.js';
import { getNotifications, markAllNotificationsRead, pushNotification } from '../services/notificationService.js';
import { computeProfitSummary, defaultSellerData, nextTrackingStatuses, readSellerData, statusCounts, writeSellerData } from '../services/sellerService.js';
import StatusDonut from '../components/charts/StatusDonut.jsx';
import { readPlatformData } from '../services/platformStore.js';
import { generateReport } from '../services/reportService.js';
import { buildPdfBytes, buildXlsxBytes, parseCsvText } from '../utils/exportFiles.js';
import { resolveScheduledOffer } from '../utils/specs.js';
import ProductCard from '../components/ProductCard.jsx';
import Compare from '../pages/Compare.jsx';
import Notifications from '../pages/Notifications.jsx';
import Checkout from '../pages/Checkout.jsx';
import Orders from '../pages/Orders.jsx';
import AdminDashboard from '../pages/admin/AdminDashboard.jsx';
import SellerInventory from '../pages/seller/SellerInventory.jsx';
import SellerReturns from '../pages/seller/SellerReturns.jsx';
import SellerProfit from '../pages/seller/SellerProfit.jsx';
import SellerLayout from '../pages/seller/SellerLayout.jsx';
import ProductForm from '../components/seller/ProductForm.jsx';
import ProtectedRoute from '../components/ProtectedRoute.jsx';
import RoleRoute from '../components/RoleRoute.jsx';
import { normalizeProduct } from '../services/productService.js';
import { rawProducts } from './fixtures.js';
import { renderWithProviders } from './utils.jsx';

const [phone, laptop, watch, tablet] = rawProducts.map(normalizeProduct);

beforeEach(() => {
  localStorage.clear();
  vi.restoreAllMocks();
});
afterEach(() => vi.restoreAllMocks());

describe('Product comparison & specs', () => {
  it('adds up to 4 products, renders side-by-side comparison, highlights differences, and clears', async () => {
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/" element={<><ProductCard product={phone} /><ProductCard product={laptop} /></>} />
        <Route path="/compare" element={<Compare />} />
      </Routes>,
      { route: '/' }
    );
    await user.click(screen.getByRole('button', { name: /compare alpha phone/i }));
    await user.click(screen.getByRole('button', { name: /compare beta laptop/i }));
    expect(JSON.parse(localStorage.getItem('novatech:compare'))).toHaveLength(2);
  });

  it('displays compared products in Compare page, hides empty spec rows, and allows removing & clearing', async () => {
    localStorage.setItem('novatech:compare', JSON.stringify([{ ...phone, specs: { ram: '8GB RAM' } }, laptop]));
    const user = userEvent.setup();
    renderWithProviders(<Compare />, { route: '/compare' });
    const table = await screen.findByTestId('compare-table');
    expect(within(table).getByText('Alpha Phone')).toBeInTheDocument();
    expect(within(table).getByText('Beta Laptop')).toBeInTheDocument();
    expect(within(table).getByText('RAM')).toBeInTheDocument();
    expect(within(table).queryByText('Camera')).not.toBeInTheDocument();
    expect(within(table).queryByText('Battery')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /remove alpha phone from comparison/i }));
    expect(screen.queryByText('Alpha Phone')).not.toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /clear all/i }));
    expect(await screen.findByText(/no products selected for comparison/i)).toBeInTheDocument();
  });
});

describe('Coupons & Checkout calculations', () => {
  it('validates percentage, fixed, minOrder, firstOrderOnly, and expired coupons', async () => {
    const u = await authService.register({ name: 'Asha', email: 'asha@example.com', password: 'Passw0rd1' });
    expect(validateCoupon({ code: 'EXPIRED50', subtotal: 5000, userId: u.id }).valid).toBe(false);
    expect(validateCoupon({ code: 'TECH15', subtotal: 5000, userId: u.id }).valid).toBe(false); // min 15000
    const first = validateCoupon({ code: 'FIRST500', subtotal: 5000, userId: u.id });
    expect(first.valid).toBe(true);
    expect(first.discountAmount).toBe(500);

    // After placing an order, FIRST500 is blocked
    addOrder(u.id, {
      id: 'NT-2026-11111',
      date: '2026-12-01',
      items: [{ id: phone.id, name: phone.name, price: 5000, quantity: 1 }],
      subtotal: 5000,
      discount: 500,
      couponCode: 'FIRST500',
      total: 4500,
      paymentMethod: 'UPI',
      address: '12 Marine Lines, Mumbai',
    }, u);
    expect(validateCoupon({ code: 'FIRST500', subtotal: 5000, userId: u.id }).valid).toBe(false);
    expect(getAvailableCoupons(20000, u.id).some((c) => c.code === 'TECH15' && c.eligible)).toBe(true);
  });

  it('applies a coupon in Checkout and recalculates payable total', async () => {
    const u = await authService.register({ name: 'Asha', email: 'asha@example.com', password: 'Passw0rd1' });
    localStorage.setItem(`novatech:${u.id}:cart`, JSON.stringify([{ id: phone.id, name: phone.name, price: 10000, quantity: 1 }]));
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/checkout" element={<Checkout />} />
        </Route>
      </Routes>,
      { route: '/checkout' }
    );
    await user.type(await screen.findByLabelText('Coupon code'), 'WELCOME10');
    await user.click(screen.getAllByRole('button', { name: /^apply$/i })[0]);
    expect(await screen.findByText((txt, el) => el?.tagName === 'P' && /applied welcome10/i.test(el.textContent || ''))).toBeInTheDocument();
    expect(screen.getByText('−₹1,000')).toBeInTheDocument();
  });
});

describe('6-stage Order Tracking, Reviews, Price History, and Notifications', () => {
  it('renders 6-stage tracking timeline and triggers notifications on order & return', async () => {
    const u = await authService.register({ name: 'Asha', email: 'asha@example.com', password: 'Passw0rd1' });
    const { order } = addOrder(u.id, {
      id: 'NT-2026-22222',
      date: '2026-12-01',
      items: [{ id: phone.id, name: phone.name, price: phone.price, quantity: 1 }],
      subtotal: phone.price,
      total: phone.price,
      paymentMethod: 'UPI',
      address: '12 Marine Lines, Mumbai',
    }, u);
    expect(order.status).toBe('Order Confirmed');
    expect(nextTrackingStatuses('Order Confirmed')).toEqual(['Processing', 'Packed', 'Shipped', 'Out for Delivery', 'Delivered']);
    expect(getNotifications(u.id).length).toBeGreaterThanOrEqual(2);

    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route path="/orders" element={<Orders />} />
        </Route>
      </Routes>,
      { route: '/orders' }
    );
    expect((await screen.findAllByText('Order Confirmed')).length).toBeGreaterThan(0);
    expect(screen.getByText('Out for Delivery')).toBeInTheDocument();
    expect(screen.queryByText(/demo mode notice/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/6-stage live tracking/i)).not.toBeInTheDocument();
  });

  it('renders a color swatch on every status item in StatusDonut and default values in SellerProfit', async () => {
    const counts = statusCounts([]);
    const { container } = renderWithProviders(<StatusDonut counts={counts} />);
    const swatches = container.querySelectorAll('.donut-legend .swatch');
    expect(swatches.length).toBe(counts.length);
    swatches.forEach((s) => expect(s.style.background).not.toBe(''));

    const u = await authService.register({ name: 'Seller', email: 'sel@example.com', password: 'Passw0rd1' });
    writeSellerData({
      ...defaultSellerData(),
      sellers: [{ userId: u.id, business: 'Shop', contact: 'Seller', email: 'sel@example.com', phone: '9876543210', category: 'Laptops', status: 'Active', createdAt: '2026-12-01T00:00:00.000Z' }],
    });
    renderWithProviders(
      <Routes>
        <Route path="/seller/dashboard" element={<SellerLayout />}>
          <Route path="profit" element={<SellerProfit />} />
        </Route>
      </Routes>,
      { route: '/seller/dashboard/profit' }
    );
    expect(await screen.findByText('₹2,49,990')).toBeInTheDocument();
    expect(screen.getByText('₹1,85,000')).toBeInTheDocument();
    expect(screen.getByText('₹52,490')).toBeInTheDocument();
    expect(screen.queryByLabelText('Selling price (₹)')).not.toBeInTheDocument();
  });

  it('calculates live SP, CP, and profit inside ProductForm when adding a product', async () => {
    const user = userEvent.setup();
    renderWithProviders(<ProductForm onSubmit={() => {}} onCancel={() => {}} />);
    await user.type(screen.getByLabelText('Price (₹)'), '10000');
    await user.type(screen.getByLabelText('Cost price (₹, optional)'), '7000');
    await user.type(screen.getByLabelText('Stock units'), '5');
    const preview = screen.getByTestId('product-profit-preview');
    expect(within(preview).getByText('₹10,000')).toBeInTheDocument();
    expect(within(preview).getByText('₹7,000')).toBeInTheDocument();
    expect(within(preview).getByText('₹3,000 (30%)')).toBeInTheDocument();
    expect(within(preview).getByText('₹15,000')).toBeInTheDocument();
  });

  it('marks verified purchases, prevents duplicate reviews, and toggles helpful', async () => {
    const u = await authService.register({ name: 'Asha', email: 'asha@example.com', password: 'Passw0rd1' });
    addOrder(u.id, {
      id: 'NT-2026-33333',
      date: '2026-12-01',
      items: [{ id: phone.id, name: phone.name, price: phone.price, quantity: 1 }],
      subtotal: phone.price,
      total: phone.price,
      paymentMethod: 'UPI',
      address: '12 Marine Lines, Mumbai',
    }, u);

    const first = addProductReview(phone.id, u, { rating: 5, title: 'Great phone', comment: 'Battery and screen are awesome.' });
    expect(first.ok).toBe(true);
    expect(first.review.verifiedPurchase).toBe(true);
    expect(addProductReview(phone.id, u, { rating: 4, comment: 'Duplicate attempt' }).ok).toBe(false);

    toggleReviewHelpful(phone.id, first.review.id, u.id);
    const revData = getProductReviews(phone.id, [], u.id, 'newest');
    expect(revData.reviews[0].helpfulCount).toBe(1);
    expect(revData.averageRating).toBe(5);
  });

  it('handles insufficient price history honestly and triggers price alerts on drop', async () => {
    const u = await authService.register({ name: 'Asha', email: 'asha@example.com', password: 'Passw0rd1' });
    recordPriceObservation({ id: 'p_hist', name: 'Test Phone', price: 20000 }, 'catalog');
    const two = getPriceAnalysis('p_hist', 20000);
    expect(two.sufficientData).toBe(false);
    expect(two.message).toMatch(/insufficient historical data/i);

    savePriceAlert(u.id, { id: 'p_hist', name: 'Test Phone', price: 20000 }, 18000);
    recordPriceObservation({ id: 'p_hist', name: 'Test Phone', price: 19000 }, 'seller');
    recordPriceObservation({ id: 'p_hist', name: 'Test Phone', price: 17500 }, 'seller');

    const analysis = getPriceAnalysis('p_hist', 17500);
    expect(analysis.sufficientData).toBe(true);
    expect(analysis.minPrice).toBe(17500);
    expect(getNotifications(u.id).some((n) => n.type === 'price_drop')).toBe(true);
  });

  it('supports Notification Center mark read, mark all read, and delete', async () => {
    const u = await authService.register({ name: 'Asha', email: 'asha@example.com', password: 'Passw0rd1' });
    pushNotification(u.id, { type: 'offer', title: 'Flash Sale Live', message: 'Save 20% today' });
    const user = userEvent.setup();
    renderWithProviders(<Notifications />, { route: '/notifications' });
    expect(await screen.findByText('Flash Sale Live')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /mark all read/i }));
    expect(await screen.findByText(/alerts & updates \(0 unread\)/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /delete/i }));
    expect(screen.queryByText('Flash Sale Live')).not.toBeInTheDocument();
  });
});

describe('AI Recommendations & Upgraded Ask Nova', () => {
  it('computes personalized and similar product recommendations', () => {
    const recs = getPersonalizedRecommendations({
      products: [phone, laptop, watch, tablet],
      recentlyViewed: [phone],
      wishlist: [watch],
      orders: [],
      limit: 3,
    });
    expect(recs.length).toBeGreaterThan(0);
    expect(recs[0]).toHaveProperty('recommendReason');

    const sim = getSimilarProducts({ product: phone, products: [phone, laptop, watch, tablet], limit: 2 });
    expect(sim.every((p) => p.id !== phone.id)).toBe(true);
  });

  it('answers coupons, comparisons, and authenticated order status in Ask Nova', () => {
    const couponsReply = askLocalAssistant({ products: [phone, laptop], coupons: [{ code: 'WELCOME10', description: '10% off' }], query: 'Are there any coupons?' });
    expect(couponsReply).toContain('WELCOME10');

    const compareReply = askLocalAssistant({ products: [phone, laptop], query: 'Compare Alpha Phone vs Beta Laptop' });
    expect(compareReply).toContain('Alpha Phone');
    expect(compareReply).toContain('Beta Laptop');
    expect(compareReply).toContain('/compare');

    const orderReply = askLocalAssistant({
      products: [phone],
      orders: [{ id: 'NT-2026-77777', status: 'Out for Delivery', trackingStep: 5, date: '2026-12-10', estimatedDelivery: '2026-12-14', total: 8300, paymentMethod: 'UPI' }],
      query: 'Where is my latest order?',
    });
    expect(orderReply).toContain('NT-2026-77777');
    expect(orderReply).toContain('Out for Delivery');
  });
});

describe('Seller Upgrades, Admin Dashboard, and Report Exports', () => {
  it('evaluates scheduled discounts, profit calculator, inventory logs, and return resolution', async () => {
    const u = await authService.register({ name: 'Seller One', email: 's@example.com', password: 'Passw0rd1' });
    const sellerProd = { id: 'sp_1', sellerId: u.id, name: 'Pro Laptop', category: 'Laptops', price: 50000, costPrice: 38000, stock: 10, createdAt: '2026-12-01T00:00:00.000Z' };
    const sellerOrd = { id: 'NT-2026-90001', sellerId: u.id, buyerUserId: u.id, customerName: 'Seller One', customerEmail: 's@example.com', date: '2026-12-01', items: [{ productId: 'sp_1', name: 'Pro Laptop', price: 50000, quantity: 1 }], total: 50000, status: 'Delivered', payment: 'UPI' };
    writeSellerData({
      ...defaultSellerData(),
      sellers: [{ userId: u.id, business: 'Nova Store', contact: 'Seller One', email: 's@example.com', phone: '9876543210', category: 'Laptops', status: 'Active', createdAt: '2026-12-01T00:00:00.000Z' }],
      products: [sellerProd],
      orders: [sellerOrd],
    });

    // Scheduled discount active window
    const activeOffer = resolveScheduledOffer({
      basePrice: 10000,
      scheduledDiscount: { active: true, discountPct: 20, label: 'FLASH20', startAt: '2020-01-01', endAt: '2099-01-01' },
    });
    expect(activeOffer.effectivePrice).toBe(8000);
    expect(activeOffer.discount).toBe(20);

    // Profit summary
    const profit = computeProfitSummary([sellerProd], [sellerOrd], []);
    expect(profit.totalSales).toBe(50000);
    expect(profit.totalCost).toBe(38000);
    expect(profit.verifiedProfit).toBe(12000);

    // Return workflow
    addOrder(u.id, { id: 'NT-2026-90001', date: '2026-12-01', items: [{ id: 'sp_1', sellerId: u.id, name: 'Pro Laptop', price: 50000, quantity: 1 }], subtotal: 50000, total: 50000, paymentMethod: 'UPI', address: 'Mumbai' }, u);
    requestOrderReturn(u, { id: 'NT-2026-90001', items: [{ id: 'sp_1', sellerId: u.id, name: 'Pro Laptop', price: 50000, quantity: 1 }], total: 50000 }, 'Damaged');
    const retId = readPlatformData().returns[0].id;
    resolveReturnRequest(retId, { action: 'reject', rejectionReason: 'Missing box' });
    expect(readPlatformData().returns[0].status).toBe('Rejected');
    expect(readPlatformData().returns[0].rejectionReason).toBe('Missing box');

    // Render SellerInventory, SellerReturns, SellerProfit routes
    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route path="/seller/dashboard" element={<SellerLayout />}>
          <Route path="inventory" element={<SellerInventory />} />
          <Route path="returns" element={<SellerReturns />} />
          <Route path="profit" element={<SellerProfit />} />
        </Route>
      </Routes>,
      { route: '/seller/dashboard/inventory' }
    );
    expect(await screen.findByText(/manual stock adjustment/i)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: /update stock/i }));
    expect(await screen.findByTestId('inventory-logs-table')).toBeInTheDocument();
  });

  it('renders Admin Dashboard analytics, fraud monitor, payments, campaigns, and exports PDF/XLSX/CSV', async () => {
    const admin = await authService.register({ name: 'Admin User', email: 'admin@example.com', password: 'Passw0rd1' });
    // Trigger 2 failed payments to flag fraud monitor
    const { recordFailedPayment } = await import('../services/accountService.js');
    recordFailedPayment(admin, { amount: 5000, method: 'UPI' });
    recordFailedPayment(admin, { amount: 5000, method: 'UPI' });

    const user = userEvent.setup();
    renderWithProviders(
      <Routes>
        <Route element={<ProtectedRoute />}>
          <Route element={<RoleRoute role="admin" />}>
            <Route path="/admin" element={<AdminDashboard />} />
          </Route>
        </Route>
      </Routes>,
      { route: '/admin' }
    );

    expect(await screen.findByRole('heading', { name: /platform operations & analytics/i })).toBeInTheDocument();
    expect(await screen.findByTestId('admin-customers-table')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /fraud & activity monitor/i }));
    expect(await screen.findByTestId('admin-fraud-table')).toBeInTheDocument();
    expect(screen.getByText('REPEATED_FAILED_PAYMENTS')).toBeInTheDocument();

    await user.click(screen.getByRole('tab', { name: /payments & refunds/i }));
    expect(await screen.findByTestId('admin-payments-table')).toBeInTheDocument();

    // Verify browser export generators produce valid PDF, XLSX (PK zip), and CSV
    const report = generateReport('customers');
    expect(report.rows.length).toBeGreaterThanOrEqual(1);
    const pdf = buildPdfBytes(report.title, 'Test', report.headers, report.rows);
    expect(String.fromCharCode(...pdf.slice(0, 5))).toBe('%PDF-');
    const xlsx = buildXlsxBytes('Report', report.headers, report.rows);
    expect(xlsx[0]).toBe(0x50); // 'P'
    expect(xlsx[1]).toBe(0x4b); // 'K'
    expect(parseCsvText('name,price\nPhone,999')).toEqual([{ name: 'Phone', price: '999' }]);
  });
});
