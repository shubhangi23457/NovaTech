import { useEffect, useMemo } from 'react';
import { useAuth } from './useAuth.js';
import { useSellerStore } from '../store/sellerStore.js';
import { newProductId } from '../services/sellerService.js';

/**
 * Everything a seller page needs: the saved data, this seller's own products/orders, their account,
 * and action functions. Each action returns true/the new product on success and false/null if the
 * browser could not save (storage full), so pages can tell the seller.
 */
export function useSeller() {
  const { user } = useAuth();
  const data = useSellerStore((s) => s.data);
  const dispatch = useSellerStore((s) => s.dispatch);
  const hydrate = useSellerStore((s) => s.hydrate);
  const sellerId = user?.id || '';

  useEffect(() => { hydrate(); }, [hydrate]);

  const mine = useMemo(() => ({
    products: data.products.filter((p) => p.sellerId === sellerId),
    orders: data.orders.filter((o) => o.sellerId === sellerId),
  }), [data, sellerId]);
  const mySeller = useMemo(() => data.sellers.find((s) => s.userId === sellerId) || null, [data.sellers, sellerId]);

  const actions = useMemo(() => ({
    addProduct: (values) => {
      const product = { id: newProductId(), sellerId, createdAt: new Date().toISOString(), brand: '', description: '', image: '', images: [], ...values };
      return dispatch({ type: 'ADD_PRODUCT', product }) ? product : null;
    },
    updateProduct: (id, patch) => dispatch({ type: 'UPDATE_PRODUCT', id, patch }),
    deleteProduct: (id) => dispatch({ type: 'DELETE_PRODUCT', id }),
    setOrderStatus: (id, status) => dispatch({ type: 'SET_ORDER_STATUS', id, status }),
    cancelOrder: (id) => dispatch({ type: 'CANCEL_ORDER', id }),
    registerSeller: ({ withSample, ...profile }) => {
      const ok = dispatch({ type: 'ADD_SELLER', seller: { userId: sellerId, ...profile, status: 'Active', createdAt: new Date().toISOString() } });
      if (ok && withSample) dispatch({ type: 'LOAD_SAMPLE', sellerId, now: new Date() });
      return ok;
    },
    setSellerStatus: (userId, status) => dispatch({ type: 'SET_SELLER_STATUS', userId, status }),
    removeSeller: (userId) => dispatch({ type: 'REMOVE_SELLER', userId }),
    loadSample: () => dispatch({ type: 'LOAD_SAMPLE', sellerId, now: new Date() }),
    clearSample: () => dispatch({ type: 'CLEAR_SAMPLE', sellerId }),
  }), [dispatch, sellerId]);

  return useMemo(() => ({ data, sellerId, mine, mySeller, ...actions }), [data, sellerId, mine, mySeller, actions]);
}
