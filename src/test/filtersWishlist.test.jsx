import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { Route, Routes } from 'react-router-dom';
import SearchResults from '../pages/SearchResults.jsx';
import Wishlist from '../pages/Wishlist.jsx';
import { __resetProductCache } from '../services/productService.js';
import { mockCatalogFetch } from './fixtures.js';
import { renderWithProviders } from './utils.jsx';

const Catalog = () => <Routes><Route path="/search" element={<SearchResults />} /></Routes>;

beforeEach(() => { __resetProductCache(); localStorage.clear(); });
afterEach(() => { delete window.matchMedia; vi.restoreAllMocks(); });

describe('product filters', () => {
  it('after a search, the filter lists only categories and brands that match it (with correct counts)', async () => {
    mockCatalogFetch();
    renderWithProviders(<Catalog />, { route: '/search?q=phone' });
    await screen.findAllByTestId('product-card');
    expect(screen.getByLabelText(/^Smartphones/).closest('label')).toHaveTextContent('(1)');
    expect(screen.getByLabelText(/^Alpha/).closest('label')).toHaveTextContent('(1)');
    expect(screen.queryByLabelText(/^Laptops/)).not.toBeInTheDocument();
    expect(screen.queryByLabelText(/^Beta/)).not.toBeInTheDocument();
  });

  it('can be closed with the × button and opened again', async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    renderWithProviders(<Catalog />, { route: '/search' });
    await screen.findAllByTestId('product-card');
    expect(screen.getByRole('complementary', { name: 'Product filters' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Close filters' }));
    expect(screen.queryByRole('complementary', { name: 'Product filters' })).not.toBeInTheDocument();
    expect(screen.getAllByTestId('product-card')).toHaveLength(4); // results are untouched
    await user.click(screen.getByRole('button', { name: /show filters/i }));
    expect(screen.getByRole('complementary', { name: 'Product filters' })).toBeInTheDocument();
  });

  it('shows how many filters are on, and "Clear all" keeps the search and the sort order', async () => {
    mockCatalogFetch();
    const user = userEvent.setup();
    renderWithProviders(<Catalog />, { route: '/search?q=phone&category=Smartphones&sort=price-asc' });
    await screen.findAllByTestId('product-card');
    const toggle = screen.getByRole('button', { name: /hide filters/i });
    expect(within(toggle).getByLabelText('1 active')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Clear all filters' }));
    expect(screen.getByLabelText(/^Smartphones/)).not.toBeChecked();
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Results for “phone”');
    expect(screen.getByLabelText('Sort by:')).toHaveValue('price-asc');
    expect(screen.getByRole('button', { name: 'Clear all filters' })).toBeDisabled();
  });

  it('on a phone it is a drawer: closed at first, closes with ×, Esc or the results button, and returns focus', async () => {
    window.matchMedia = vi.fn().mockImplementation((query) => ({ matches: false, media: query, addEventListener() {}, removeEventListener() {} }));
    mockCatalogFetch();
    const user = userEvent.setup();
    const { container } = renderWithProviders(<Catalog />, { route: '/search' });
    await screen.findAllByTestId('product-card');
    expect(screen.queryByRole('complementary', { name: 'Product filters' })).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: 'Filters' });
    await user.click(toggle);
    expect(screen.getByRole('complementary', { name: 'Product filters' })).toBeInTheDocument();
    expect(container.querySelector('.filter-backdrop')).not.toBeNull();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('complementary', { name: 'Product filters' })).not.toBeInTheDocument();
    expect(toggle).toHaveFocus();
    await user.click(toggle);
    await user.click(screen.getByRole('button', { name: /show 4 results/i }));
    expect(screen.queryByRole('complementary', { name: 'Product filters' })).not.toBeInTheDocument();
  });
});

describe('wishlist quantity', () => {
  const seed = (quantity) => localStorage.setItem('novatech:guest:wishlist', JSON.stringify([
    { id: '1', name: 'Alpha Phone', price: 100, quantity, category: 'Smartphones', image: '', inStock: true },
  ]));

  it('has no "Remove" button any more', async () => {
    seed(2);
    renderWithProviders(<Wishlist />, { route: '/wishlist' });
    expect(await screen.findByText('Alpha Phone', { selector: 'a' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^remove$/i })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Move to Cart' })).toBeInTheDocument();
  });

  it('"−" lowers the quantity, and at 1 it removes the product from the wishlist', async () => {
    seed(2);
    const user = userEvent.setup();
    renderWithProviders(<Wishlist />, { route: '/wishlist' });
    await user.click(await screen.findByRole('button', { name: 'Decrease quantity of Alpha Phone' }));
    expect(screen.getByText('1', { selector: '.qty-control span' })).toBeInTheDocument();
    const minus = screen.getByRole('button', { name: 'Remove Alpha Phone from wishlist' });
    await user.click(minus);
    expect(await screen.findByText('Your Wishlist is Empty')).toBeInTheDocument();
    expect(JSON.parse(localStorage.getItem('novatech:guest:wishlist'))).toEqual([]);
  });

  it('"+" still raises it up to 10', async () => {
    seed(10);
    const user = userEvent.setup();
    renderWithProviders(<Wishlist />, { route: '/wishlist' });
    await user.click(await screen.findByRole('button', { name: 'Increase quantity of Alpha Phone' }));
    expect(screen.getByText('10', { selector: '.qty-control span' })).toBeInTheDocument();
  });
});
