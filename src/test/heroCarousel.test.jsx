import { act, fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import HeroCarousel, { HERO_CAROUSEL_INTERVAL_MS } from '../components/HeroCarousel.jsx';
import Home from '../pages/Home.jsx';
import { __resetProductCache } from '../services/productService.js';
import { renderWithProviders } from './utils.jsx';

const makeDeals = (count = 6) =>
  Array.from({ length: count }, (_, i) => ({
    id: String(i + 1),
    name: `Deal Product ${i + 1}`,
    category: 'Smartphones',
    brand: 'Nova',
    price: 10000 + i * 1000,
    oldPrice: 15000 + i * 1000,
    discount: 30 - i * 3,
    rating: 4.5,
    inStock: true,
    stock: 10,
    image: `deal-${i + 1}.png`,
    images: [`deal-${i + 1}.png`],
    description: 'Deal item',
    reviews: [],
  }));

describe('HeroCarousel', () => {
  beforeEach(() => {
    __resetProductCache();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('auto-rotates through 6 deals of the day every 4.5 seconds and wraps around', () => {
    vi.useFakeTimers();
    const deals = makeDeals(6);
    renderWithProviders(<HeroCarousel deals={deals} />);

    expect(HERO_CAROUSEL_INTERVAL_MS).toBeGreaterThanOrEqual(4000);
    expect(HERO_CAROUSEL_INTERVAL_MS).toBeLessThanOrEqual(5000);

    const carousel = screen.getByRole('region', { name: /deals of the day/i });
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(6);
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(carousel).toHaveTextContent('01/06');

    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS);
    });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
    expect(carousel).toHaveTextContent('02/06');

    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS * 4);
    });
    expect(tabs[5]).toHaveAttribute('aria-selected', 'true');
    expect(carousel).toHaveTextContent('06/06');

    // Wraps back to slide 1
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS);
    });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');
    expect(carousel).toHaveTextContent('01/06');
  });

  it('pauses auto-rotation while hovered and resumes on mouse leave', () => {
    vi.useFakeTimers();
    renderWithProviders(<HeroCarousel deals={makeDeals(5)} />);

    const carousel = screen.getByRole('region', { name: /deals of the day/i });
    const tabs = screen.getAllByRole('tab');
    expect(tabs).toHaveLength(5);

    fireEvent.mouseEnter(carousel);
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS * 2);
    });
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    fireEvent.mouseLeave(carousel);
    act(() => {
      vi.advanceTimersByTime(HERO_CAROUSEL_INTERVAL_MS);
    });
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');
  });

  it('supports arrow buttons, dots, keyboard navigation, and adding to cart', async () => {
    const user = userEvent.setup();
    renderWithProviders(<HeroCarousel deals={makeDeals(6)} />);

    const carousel = screen.getByRole('region', { name: /deals of the day/i });
    const tabs = screen.getAllByRole('tab');

    await user.click(screen.getByRole('button', { name: /next deal/i }));
    expect(tabs[1]).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('button', { name: /previous deal/i }));
    expect(tabs[0]).toHaveAttribute('aria-selected', 'true');

    await user.click(tabs[3]);
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(carousel, { key: 'ArrowRight' });
    expect(tabs[4]).toHaveAttribute('aria-selected', 'true');

    fireEvent.keyDown(carousel, { key: 'ArrowLeft' });
    expect(tabs[3]).toHaveAttribute('aria-selected', 'true');

    await user.click(screen.getByRole('button', { name: /add \+/i }));
    expect(await screen.findByRole('status')).toHaveTextContent(/added deal product 4 to cart/i);
  });

  it('renders up to 6 deals of the day in the Home page hero from catalog products', async () => {
    const raw = Array.from({ length: 8 }, (_, i) => ({
      id: i + 1,
      title: `Hero Deal ${i + 1}`,
      description: 'Flagship tech deal',
      category: 'smartphones',
      price: 200 + i * 10,
      discountPercentage: 10 + i * 2,
      rating: 4.5,
      stock: 15,
      brand: 'Nova',
      tags: ['phone'],
      thumbnail: `img-${i + 1}.png`,
      images: [`img-${i + 1}.png`],
      availabilityStatus: 'In Stock',
      meta: { createdAt: '2026-01-01T00:00:00Z' },
    }));

    vi.spyOn(globalThis, 'fetch').mockImplementation(async (url) => {
      const cat = String(url).match(/\/products\/category\/([^?]+)/);
      if (cat && cat[1] === 'smartphones') {
        return { ok: true, status: 200, json: async () => ({ products: raw }) };
      }
      return { ok: true, status: 200, json: async () => ({ products: [] }) };
    });

    renderWithProviders(<Home />, { route: '/' });

    await waitFor(() => {
      expect(screen.getAllByRole('tab')).toHaveLength(6);
    });
    const carousel = screen.getByRole('region', { name: /deals of the day/i });
    expect(carousel).toHaveTextContent('01/06');
    // Highest discount item (Hero Deal 8 with 24% off) should be first
    expect(carousel).toHaveTextContent('Hero Deal 8');
    expect(carousel).toHaveTextContent('24% OFF');
  });
});
