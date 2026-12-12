import { createContext, useCallback, useMemo } from 'react';
import { useStoredState } from '../hooks/useStoredState.js';

export const CompareContext = createContext(null);
export const MAX_COMPARE = 4;

const sanitizeCompare = (raw) => {
  const seen = new Set();
  return (Array.isArray(raw) ? raw : [])
    .filter((p) => p && typeof p.id === 'string' && typeof p.name === 'string' && !seen.has(p.id) && seen.add(p.id))
    .slice(0, MAX_COMPARE);
};

export function CompareProvider({ children }) {
  const [items, setItems] = useStoredState('novatech:compare', [], sanitizeCompare);

  const addToCompare = useCallback((product) => {
    if (!product?.id) return { ok: false, reason: 'invalid' };
    if (items.some((p) => p.id === product.id)) return { ok: true, already: true };
    if (items.length >= MAX_COMPARE) return { ok: false, reason: 'limit' };
    setItems((prev) => sanitizeCompare([...prev, product]));
    return { ok: true };
  }, [items, setItems]);

  const removeFromCompare = useCallback((id) => {
    setItems((prev) => prev.filter((p) => p.id !== id));
  }, [setItems]);

  const toggleCompare = useCallback((product) => {
    if (!product?.id) return { ok: false };
    if (items.some((p) => p.id === product.id)) {
      removeFromCompare(product.id);
      return { ok: true, added: false };
    }
    if (items.length >= MAX_COMPARE) return { ok: false, reason: 'limit' };
    setItems((prev) => sanitizeCompare([...prev, product]));
    return { ok: true, added: true };
  }, [items, removeFromCompare, setItems]);

  const clearCompare = useCallback(() => setItems([]), [setItems]);

  const value = useMemo(() => ({
    items,
    count: items.length,
    isCompared: (id) => items.some((p) => p.id === id),
    addToCompare,
    removeFromCompare,
    toggleCompare,
    clearCompare,
  }), [items, addToCompare, removeFromCompare, toggleCompare, clearCompare]);

  return <CompareContext.Provider value={value}>{children}</CompareContext.Provider>;
}
