import { createContext, useCallback, useMemo } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { useStoredState } from '../hooks/useStoredState.js';
import { SELLER_DATA_KEY, defaultSellerData, newProductId, sanitizeSellerData, sellerReducer } from '../services/sellerService.js';

export const SellerContext = createContext(null);

/**
 * Global seller state (Context API + reducer pattern).
 * `data` is persisted in localStorage through useStoredState; every change goes through the pure
 * `sellerReducer`, so the dashboard, product page and order page always agree.
 */
export function SellerProvider({ children }) {
  const { user } = useAuth();
  const [data, setData] = useStoredState(SELLER_DATA_KEY, null, sanitizeSellerData);
  const sellerId = user?.id || '';

  const dispatch = useCallback((action) => setData((prev) => sellerReducer(prev || defaultSellerData(), action)), [setData]);

  const mine = useMemo(() => ({
    products: data.products.filter((p) => p.sellerId === sellerId),
    orders: data.orders.filter((o) => o.sellerId === sellerId),
  }), [data, sellerId]);
  const mySeller = useMemo(() => data.sellers.find((s) => s.userId === sellerId) || null, [data.sellers, sellerId]);

  const actions = useMemo(() => ({
    addProduct: (values) => {
      const product = { id: newProductId(), sellerId, createdAt: new Date().toISOString(), brand: '', description: '', image: '', ...values };
      dispatch({ type: 'ADD_PRODUCT', product });
      return product;
    },
    updateProduct: (id, patch) => dispatch({ type: 'UPDATE_PRODUCT', id, patch }),
    deleteProduct: (id) => dispatch({ type: 'DELETE_PRODUCT', id }),
    setOrderStatus: (id, status) => dispatch({ type: 'SET_ORDER_STATUS', id, status }),
    cancelOrder: (id) => dispatch({ type: 'CANCEL_ORDER', id }),
    registerSeller: ({ withSample, ...profile }) => {
      dispatch({ type: 'ADD_SELLER', seller: { userId: sellerId, ...profile, status: 'Active', createdAt: new Date().toISOString() } });
      if (withSample) dispatch({ type: 'LOAD_SAMPLE', sellerId, now: new Date() });
    },
    setSellerStatus: (userId, status) => dispatch({ type: 'SET_SELLER_STATUS', userId, status }),
    removeSeller: (userId) => dispatch({ type: 'REMOVE_SELLER', userId }),
    loadSample: () => dispatch({ type: 'LOAD_SAMPLE', sellerId, now: new Date() }),
    clearSample: () => dispatch({ type: 'CLEAR_SAMPLE', sellerId }),
  }), [dispatch, sellerId]);

  const value = useMemo(() => ({ data, sellerId, mine, mySeller, ...actions }), [data, sellerId, mine, mySeller, actions]);
  return <SellerContext.Provider value={value}>{children}</SellerContext.Provider>;
}
