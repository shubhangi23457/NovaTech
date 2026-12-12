import { act, fireEvent, render, renderHook, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { create } from '../store/createStore.js';
import { useSellerStore } from '../store/sellerStore.js';
import { defaultSellerData, readSellerData } from '../services/sellerService.js';
import { useInfiniteScroll } from '../hooks/useInfiniteScroll.js';
import ErrorBoundary from '../components/ErrorBoundary.jsx';
import OfflineBanner from '../components/OfflineBanner.jsx';
import Modal from '../components/Modal.jsx';
import Navbar from '../components/Navbar.jsx';
import RevenueChart from '../components/charts/RevenueChart.jsx';
import OrdersChart from '../components/charts/OrdersChart.jsx';
import StatusDonut from '../components/charts/StatusDonut.jsx';
import CatalogView from '../components/CatalogView.jsx';
import { __resetProductCache } from '../services/productService.js';
import { mockCatalogFetch } from './fixtures.js';
import { renderWithProviders } from './utils.jsx';

afterEach(() => vi.restoreAllMocks());

describe('create() store (Zustand-style)', () => {
  it('shares state, updates only on selected changes and works outside React', () => {
    const useCounter = create((set) => ({ count: 0, label: 'a', inc: () => set((s) => ({ count: s.count + 1 })) }));
    let renders = 0;
    const { result } = renderHook(() => { renders += 1; return useCounter((s) => s.count); });
    expect(result.current).toBe(0);
    act(() => useCounter.getState().inc());
    expect(result.current).toBe(1);
    const before = renders;
    act(() => useCounter.setState({ label: 'b' })); // not selected: no re-render
    expect(renders).toBe(before);
    expect(useCounter.getState().label).toBe('b');
  });
});

describe('seller store', () => {
  beforeEach(() => { localStorage.clear(); useSellerStore.getState().hydrate(); });

  it('saves every dispatch to localStorage and publishes it', () => {
    const { result } = renderHook(() => useSellerStore((s) => s.data));
    const product = { id: 'sp_t', sellerId: 'u1', name: 'T', category: 'Laptops', price: 1, stock: 1 };
    let ok;
    act(() => { ok = useSellerStore.getState().dispatch({ type: 'ADD_PRODUCT', product }); });
    expect(ok).toBe(true);
    expect(result.current.products.map((p) => p.id)).toEqual(['sp_t']);
    expect(readSellerData().products.map((p) => p.id)).toEqual(['sp_t']);
  });

  it('picks up changes written outside the store (e.g. by checkout)', () => {
    const { result } = renderHook(() => useSellerStore((s) => s.data));
    localStorage.setItem('novatech-seller-data', JSON.stringify({ ...defaultSellerData(), products: [{ id: 'sp_x', sellerId: 'u', name: 'X', category: 'Tablets', price: 5, stock: 2 }] }));
    act(() => useSellerStore.getState().hydrate());
    expect(result.current.products[0].id).toBe('sp_x');
  });

  it('reports failure (and keeps old data) when the browser refuses to save', () => {
    const { result } = renderHook(() => useSellerStore((s) => s.data));
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError'); });
    let ok;
    act(() => { ok = useSellerStore.getState().dispatch({ type: 'ADD_PRODUCT', product: { id: 'sp_q', sellerId: 'u1', name: 'Q', category: 'Laptops', price: 1, stock: 1 } }); });
    expect(ok).toBe(false);
    expect(result.current.products).toHaveLength(0);
  });
});

describe('useInfiniteScroll', () => {
  it('asks for more when the sentinel becomes visible, and stops when nothing is left', () => {
    let trigger;
    const disconnect = vi.fn();
    vi.stubGlobal('IntersectionObserver', class { constructor(cb) { trigger = cb; } observe() {} disconnect() { disconnect(); } });
    const onLoadMore = vi.fn();
    function Probe({ hasMore }) {
      const ref = useInfiniteScroll({ enabled: true, hasMore, onLoadMore });
      return <div ref={ref} data-testid="sentinel" />;
    }
    const { rerender } = render(<Probe hasMore />);
    act(() => trigger([{ isIntersecting: false }]));
    expect(onLoadMore).not.toHaveBeenCalled();
    act(() => trigger([{ isIntersecting: true }]));
    expect(onLoadMore).toHaveBeenCalledTimes(1);
    rerender(<Probe hasMore={false} />);
    expect(disconnect).toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});

describe('catalog browse mode', () => {
  beforeEach(() => { __resetProductCache(); localStorage.clear(); });
  it('defaults to pages and can switch to infinite scroll (remembered)', async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    renderWithProviders(<CatalogView heading="All products" eyebrow="Shop" />, { route: '/products' });
    await screen.findAllByTestId('product-card');
    expect(screen.getByRole('button', { name: 'Pages' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: 'Infinite scroll' }));
    expect(await screen.findByText(/you have seen all 4 products/i)).toBeInTheDocument();
    expect(localStorage.getItem('novatech-catalog-view')).toContain('scroll');
  });
});

describe('ErrorBoundary', () => {
  it('shows a friendly message instead of a blank page, and recovers when the key changes', () => {
    vi.spyOn(console, 'error').mockImplementation(() => {});
    function Bomb({ explode }) { if (explode) throw new Error('boom'); return <p>fine</p>; }
    const { rerender } = render(<ErrorBoundary resetKey="/a"><Bomb explode /></ErrorBoundary>);
    expect(screen.getByRole('alert')).toHaveTextContent('Something went wrong');
    rerender(<ErrorBoundary resetKey="/b"><Bomb explode={false} /></ErrorBoundary>);
    expect(screen.getByText('fine')).toBeInTheDocument();
  });
});

describe('OfflineBanner', () => {
  it('appears when the browser goes offline and disappears when it returns', () => {
    render(<OfflineBanner />);
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    act(() => { window.dispatchEvent(new Event('offline')); });
    expect(screen.getByRole('status')).toHaveTextContent(/offline/i);
    act(() => { window.dispatchEvent(new Event('online')); });
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
  });
});

describe('Modal accessibility', () => {
  it('closes on Escape, keeps Tab inside, and returns focus to the opener', async () => {
    function Host() {
      const [open, setOpen] = useState(false);
      return (<><button onClick={() => setOpen(true)}>Open it</button><Modal open={open} title="Hello" onClose={() => setOpen(false)}><button>One</button><button>Two</button></Modal></>);
    }
    const user = userEvent.setup();
    render(<Host />);
    const opener = screen.getByRole('button', { name: 'Open it' });
    await user.click(opener);
    expect(screen.getByRole('dialog', { name: 'Hello' })).toBeInTheDocument();
    screen.getByRole('button', { name: 'Two' }).focus();
    await user.tab(); // from the last control, wraps to the first (the × close button)
    expect(screen.getByRole('button', { name: 'Close' })).toHaveFocus();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
    expect(opener).toHaveFocus();
  });
});

describe('navigation and charts', () => {
  it('has the "Sell Your Product" link in the second navigation bar', () => {
    renderWithProviders(<Navbar onOpenCart={() => {}} onOpenMenu={() => {}} />);
    expect(screen.getByRole('link', { name: 'Sell Your Product' })).toHaveAttribute('href', '/seller');
  });

  const data = [
    { key: '2026-10', label: 'Oct', revenue: 1000, orders: 2 },
    { key: '2026-11', label: 'Nov', revenue: 5000, orders: 5 },
  ];
  it('revenue chart is labelled and has a text table for screen readers', () => {
    render(<RevenueChart data={data} />);
    expect(screen.getByRole('img', { name: /revenue per month, total ₹6,000/i })).toBeInTheDocument();
    expect(screen.getByRole('table', { name: 'Revenue per month' })).toBeInTheDocument();
    fireEvent.focus(screen.getByLabelText('Nov: ₹5,000 revenue')); // keyboard focus shows the tooltip
    expect(screen.getAllByText('₹5,000').length).toBeGreaterThan(0);
  });
  it('orders chart and status donut show the exact numbers', () => {
    render(<><OrdersChart data={data} /><StatusDonut counts={[{ status: 'Delivered', count: 3 }, { status: 'Cancelled', count: 1 }]} /></>);
    expect(screen.getByRole('img', { name: /7 orders in total/i })).toBeInTheDocument();
    expect(screen.getByRole('img', { name: /orders by status, 4 in total/i })).toBeInTheDocument();
    expect(screen.getByText('Delivered').closest('li')).toHaveTextContent('3');
  });
});
