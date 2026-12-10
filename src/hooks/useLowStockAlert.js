import { useEffect, useRef } from 'react';
import { useToast } from './useToast.js';

/** Shows one toast per visit to the dashboard when products are running low or are sold out. */
export function useLowStockAlert({ lowStock, outOfStock }) {
  const { showToast } = useToast();
  const shown = useRef(false);
  useEffect(() => {
    if (shown.current || lowStock + outOfStock === 0) return;
    shown.current = true;
    showToast(`Stock alert: ${lowStock} low, ${outOfStock} out of stock.`);
  }, [lowStock, outOfStock, showToast]);
}
