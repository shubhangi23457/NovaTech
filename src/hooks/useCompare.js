import { useContext } from 'react';
import { CompareContext } from '../context/CompareContext.jsx';

const FALLBACK = {
  items: [],
  count: 0,
  isCompared: () => false,
  addToCompare: () => ({ ok: false }),
  removeFromCompare: () => {},
  toggleCompare: () => ({ ok: false }),
  clearCompare: () => {},
};

export function useCompare() {
  return useContext(CompareContext) || FALLBACK;
}
