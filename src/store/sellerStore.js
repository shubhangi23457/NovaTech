import { create } from './createStore.js';
import { SELLER_DATA_KEY, readSellerData, readSellerRaw, sellerReducer, writeSellerData } from '../services/sellerService.js';

let lastRaw = readSellerRaw(); // what we last saw in localStorage, so we only reload when it really changed

/**
 * Global seller store (products, orders, seller accounts).
 * localStorage is the source of truth: every `dispatch` runs the pure `sellerReducer` on the
 * freshest saved data, writes it back, then publishes it to React. That also keeps it correct when
 * a shopper's checkout (or another tab) wrote new orders in between.
 */
export const useSellerStore = create((set) => ({
  data: readSellerData(),

  /** Re-read localStorage if it changed outside this store (checkout, other tab, tests). */
  hydrate() {
    const raw = readSellerRaw();
    if (raw === lastRaw) return;
    lastRaw = raw;
    set({ data: readSellerData() });
  },

  /** Apply an action. Returns false (and changes nothing) if the browser refused to save it. */
  dispatch(action) {
    const next = sellerReducer(readSellerData(), action);
    if (!writeSellerData(next)) return false;
    lastRaw = readSellerRaw();
    set({ data: next });
    return true;
  },
}));

if (typeof window !== 'undefined') {
  window.addEventListener('storage', (e) => {
    if (e.key === null || e.key === SELLER_DATA_KEY) useSellerStore.getState().hydrate();
  });
}
