import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it } from 'vitest';
import { Outlet, Route, Routes } from 'react-router-dom';
import { SellerProvider } from '../context/SellerContext.jsx';
import SellerLayout from '../pages/seller/SellerLayout.jsx';
import Overview from '../pages/seller/Overview.jsx';
import SellerProducts from '../pages/seller/SellerProducts.jsx';
import SellerOrders from '../pages/seller/SellerOrders.jsx';
import SellerUsers from '../pages/seller/SellerUsers.jsx';
import * as authService from '../services/authService.js';
import { buildSampleData, defaultSellerData, readSellerData, writeSellerData } from '../services/sellerService.js';
import { renderWithProviders } from './utils.jsx';

const Tree = () => (
  <Routes>
    <Route path="/seller" element={<SellerProvider><Outlet /></SellerProvider>}>
      <Route path="dashboard" element={<SellerLayout />}>
        <Route index element={<Overview />} />
        <Route path="products" element={<SellerProducts />} />
        <Route path="orders" element={<SellerOrders />} />
        <Route path="users" element={<SellerUsers />} />
      </Route>
    </Route>
  </Routes>
);

let me;
const seller = (userId, status = 'Active') => ({ userId, business: 'Test Store', contact: 'Seller One', email: 'seller1@example.com', phone: '9876543210', category: 'Laptops', status, createdAt: '2026-01-01T00:00:00.000Z' });

async function signInAsSeller(data) {
  me = await authService.register({ name: 'Seller One', email: 'seller1@example.com', password: 'Passw0rd1' });
  writeSellerData({ ...defaultSellerData(), sellers: [seller(me.id)], ...data(me.id) });
}

describe('seller dashboard', () => {
  beforeEach(() => { me = null; });

  it('asks visitors without a seller account to register first', async () => {
    renderWithProviders(<Tree />, { route: '/seller/dashboard' });
    expect(await screen.findByText('Become a seller first')).toBeInTheDocument();
  });

  it('blocks suspended sellers', async () => {
    me = await authService.register({ name: 'Seller One', email: 'seller1@example.com', password: 'Passw0rd1' });
    writeSellerData({ ...defaultSellerData(), sellers: [seller(me.id, 'Suspended')] });
    renderWithProviders(<Tree />, { route: '/seller/dashboard' });
    expect(await screen.findByText(/your seller account is suspended/i)).toBeInTheDocument();
  });

  it('shows the four totals, the charts and recent transactions', async () => {
    await signInAsSeller((id) => buildSampleData(id, new Date()));
    renderWithProviders(<Tree />, { route: '/seller/dashboard' });
    const cards = await screen.findAllByTestId('stat-card');
    expect(cards).toHaveLength(4);
    ['Total revenue', 'Total orders', 'Total customers', 'Total products'].forEach((label) => expect(screen.getByText(label)).toBeInTheDocument());
    expect(screen.getByTestId('revenue-chart')).toBeInTheDocument();
    expect(screen.getByTestId('orders-chart')).toBeInTheDocument();
    expect(screen.getByTestId('status-chart')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Recent transactions' })).toBeInTheDocument();
  });

  it('adds a product (validation first) and shows it in the table', async () => {
    await signInAsSeller(() => ({ products: [], orders: [] }));
    const user = userEvent.setup();
    renderWithProviders(<Tree />, { route: '/seller/dashboard/products?add=1' });
    await user.click(await screen.findByRole('button', { name: 'Add product' }));
    expect(await screen.findByText('Product name is required.')).toBeInTheDocument();
    await user.type(screen.getByLabelText('Product name'), 'Test Laptop');
    await user.selectOptions(screen.getByLabelText('Category'), 'Laptops');
    await user.type(screen.getByLabelText('Price (₹)'), '45000');
    await user.type(screen.getByLabelText('Stock units'), '7');
    await user.click(screen.getByRole('button', { name: 'Add product' }));
    const table = await screen.findByTestId('products-table');
    expect(within(table).getByText('Test Laptop')).toBeInTheDocument();
    expect(readSellerData().products[0]).toMatchObject({ name: 'Test Laptop', price: 45000, stock: 7, sellerId: me.id });
  });

  it('edits and deletes a product', async () => {
    await signInAsSeller((id) => ({ products: [{ id: 'sp_1', sellerId: id, name: 'Old Name', category: 'Tablets', price: 1000, stock: 4, createdAt: '2026-01-01T00:00:00.000Z' }], orders: [] }));
    const user = userEvent.setup();
    renderWithProviders(<Tree />, { route: '/seller/dashboard/products' });
    await user.click(await screen.findByRole('button', { name: 'Edit Old Name' }));
    const name = screen.getByLabelText('Product name');
    await user.clear(name);
    await user.type(name, 'New Name');
    await user.click(screen.getByRole('button', { name: 'Save changes' }));
    expect(await screen.findByRole('button', { name: 'Delete New Name' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Delete New Name' }));
    await user.click(screen.getByRole('button', { name: 'Yes, delete' }));
    await waitFor(() => expect(screen.getByText('No products yet')).toBeInTheDocument());
    expect(readSellerData().products).toHaveLength(0);
  });

  it('opens the camera dialog and explains when no camera is available', async () => {
    await signInAsSeller(() => ({ products: [], orders: [] }));
    const user = userEvent.setup();
    renderWithProviders(<Tree />, { route: '/seller/dashboard/products?add=1' });
    await user.click(await screen.findByRole('button', { name: /take photo/i }));
    const dialog = await screen.findByRole('dialog', { name: 'Take a product photo' });
    expect(await within(dialog).findByRole('alert')).toHaveTextContent(/camera/i); // jsdom has no camera
    expect(within(dialog).getByRole('button', { name: /capture/i })).toBeDisabled();
    await user.click(within(dialog).getByRole('button', { name: 'Cancel' }));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('updates an order status and cancels an order (stock returns)', async () => {
    await signInAsSeller((id) => ({
      products: [{ id: 'sp_1', sellerId: id, name: 'Phone', category: 'Smartphones', price: 100, stock: 3, createdAt: '2026-01-01T00:00:00.000Z' }],
      orders: [{ id: 'NT-T1', sellerId: id, customerName: 'Asha', customerEmail: 'asha@example.com', date: '2026-12-01', items: [{ productId: 'sp_1', name: 'Phone', price: 100, quantity: 2 }], total: 200, status: 'Pending', payment: 'UPI' }],
    }));
    const user = userEvent.setup();
    renderWithProviders(<Tree />, { route: '/seller/dashboard/orders' });
    await user.selectOptions(await screen.findByLabelText('Update status of order NT-T1'), 'Shipped');
    expect(within(screen.getByTestId('orders-table')).getByText('Shipped')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel order NT-T1' }));
    await user.click(screen.getByRole('button', { name: 'Yes, cancel order' }));
    await waitFor(() => expect(within(screen.getByTestId('orders-table')).getByText('Cancelled')).toBeInTheDocument());
    expect(screen.queryByRole('button', { name: 'Cancel order NT-T1' })).not.toBeInTheDocument();
    expect(readSellerData().products[0].stock).toBe(5);
  });

  it('lists registered users and lets a seller suspend another seller account', async () => {
    await signInAsSeller((id) => ({ products: [], orders: [], sellers: [seller(id), { ...seller('demo_seller_1'), business: 'Apex Electronics Ltd', email: 'rohit@apex.example' }] }));
    const user = userEvent.setup();
    renderWithProviders(<Tree />, { route: '/seller/dashboard/users' });
    const users = await screen.findByTestId('users-table');
    expect(within(users).getByText('seller1@example.com')).toBeInTheDocument();
    expect(within(users).queryByText(/hash|salt/i)).not.toBeInTheDocument();
    await user.click(screen.getByRole('tab', { name: /seller accounts/i }));
    await user.click(await screen.findByRole('button', { name: 'Suspend Apex Electronics Ltd' }));
    expect(readSellerData().sellers.find((s) => s.userId === 'demo_seller_1').status).toBe('Suspended');
    expect(screen.getByRole('button', { name: 'Reactivate Apex Electronics Ltd' })).toBeInTheDocument();
  });
});
