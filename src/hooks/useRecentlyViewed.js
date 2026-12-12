import { useCallback, useEffect, useState } from 'react';
import { useAuth } from './useAuth.js';
import {
  getRecentlyViewed,
  mergeGuestRecentlyViewed,
  recordRecentlyViewed,
} from '../services/recentlyViewedService.js';

export function useRecentlyViewed() {
  const { user } = useAuth();
  const userId = user?.id || null;
  const [items, setItems] = useState(() => getRecentlyViewed(userId));

  const sync = useCallback(() => {
    setItems(getRecentlyViewed(userId));
  }, [userId]);

  useEffect(() => {
    if (userId) mergeGuestRecentlyViewed(userId);
    sync();
  }, [userId, sync]);

  useEffect(() => {
    window.addEventListener('novatech:recent-updated', sync);
    return () => window.removeEventListener('novatech:recent-updated', sync);
  }, [sync]);

  const trackView = useCallback((product) => {
    const next = recordRecentlyViewed(userId, product);
    setItems(next);
  }, [userId]);

  return { items, trackView };
}
