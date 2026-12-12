import { createContext, useCallback, useMemo } from 'react';
import { useAuth } from '../hooks/useAuth.js';
import { useStoredState } from '../hooks/useStoredState.js';
import {
  SELLER_DATA_KEY,
  defaultSellerData,
  logInventoryMovement,
  newProductId,
  sanitizeSellerData,
  sellerReducer,
  syncCustomerOrderStatus,
  triggerSellerPriceEffects,
} from '../services/sellerService.js';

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
      const ok = dispatch({ type: 'ADD_PRODUCT', product });
      if (!ok) return null;
      if (!product.sample) {
        logInventoryMovement({
          productId: product.id, sellerId, productName: product.name,
          changeQty: Number(product.stock || 0), previousStock: 0, newStock: Number(product.stock || 0),
          reason: 'Addition', note: 'Initial listing', actorId: sellerId,
        });
        triggerSellerPriceEffects(null, product);
      }
      return product;
    },
    updateProduct: (id, patch) => {
      const prev = data.products.find((p) => p.id === id);
      const ok = dispatch({ type: 'UPDATE_PRODUCT', id, patch });
      if (ok && prev && !prev.sample) {
        const next = { ...prev, ...patch };
        if (patch.stock !== undefined && Number(patch.stock) !== Number(prev.stock)) {
          const delta = Number(patch.stock) - Number(prev.stock);
          logInventoryMovement({
            productId: id, sellerId, productName: next.name,
            changeQty: delta, previousStock: Number(prev.stock), newStock: Number(patch.stock),
            reason: delta > 0 ? 'Addition' : 'Reduction', note: 'Product edit', actorId: sellerId,
          });
        }
        triggerSellerPriceEffects(prev, next);
      }
      return ok;
    },
    adjustStock: (id, delta, reason = 'Manual Adjustment', note = '') => {
      const prev = data.products.find((p) => p.id === id);
      if (!prev) return false;
      const oldStock = Number(prev.stock || 0);
      const nextStock = Math.max(0, oldStock + Number(delta || 0));
      const ok = dispatch({ type: 'UPDATE_PRODUCT', id, patch: { stock: nextStock } });
      if (ok) {
        logInventoryMovement({
          productId: id, sellerId, productName: prev.name,
          changeQty: nextStock - oldStock, previousStock: oldStock, newStock: nextStock,
          reason, note, actorId: sellerId,
        });
        triggerSellerPriceEffects(prev, { ...prev, stock: nextStock });
      }
      return ok;
    },
    bulkUpdatePrices: (updates) => {
      let ok = true;
      for (const { id, price } of updates) {
        const prev = data.products.find((p) => p.id === id);
        if (!prev) continue;
        const nextPrice = Math.max(1, Math.round(Number(price)));
        const saved = dispatch({ type: 'UPDATE_PRODUCT', id, patch: { price: nextPrice } });
        if (!saved) ok = false;
        else if (!prev.sample) triggerSellerPriceEffects(prev, { ...prev, price: nextPrice });
      }
      return ok;
    },
    deleteProduct: (id) => dispatch({ type: 'DELETE_PRODUCT', id }),
    setOrderStatus: (id, status, note = '') => {
      const target = data.orders.find((o) => o.id === id);
      const ok = dispatch({ type: 'SET_ORDER_STATUS', id, status, note });
      if (ok && target) syncCustomerOrderStatus(target, status, note);
      return ok;
    },
    cancelOrder: (id) => {
      const target = data.orders.find((o) => o.id === id);
      const ok = dispatch({ type: 'CANCEL_ORDER', id });
      if (ok && target) {
        (target.items || []).forEach((it) => {
          const prod = data.products.find((p) => p.id === (it.productId || it.id));
          if (prod) {
            logInventoryMovement({
              productId: prod.id, sellerId: prod.sellerId, productName: prod.name,
              changeQty: Number(it.quantity), previousStock: Number(prod.stock), newStock: Number(prod.stock) + Number(it.quantity),
              reason: 'Return/Cancel', note: `Order #${id} cancelled`, referenceId: id, actorId: sellerId,
            });
          }
        });
        syncCustomerOrderStatus(target, 'Cancelled', 'Order cancelled by seller; stock restored.');
      }
      return ok;
    },
    registerSeller: ({ withSample, ...profile }) => {
      dispatch({ type: 'ADD_SELLER', seller: { userId: sellerId, ...profile, status: 'Active', createdAt: new Date().toISOString() } });
      if (withSample) dispatch({ type: 'LOAD_SAMPLE', sellerId, now: new Date() });
    },
    setSellerStatus: (userId, status) => dispatch({ type: 'SET_SELLER_STATUS', userId, status }),
    removeSeller: (userId) => dispatch({ type: 'REMOVE_SELLER', userId }),
    loadSample: () => dispatch({ type: 'LOAD_SAMPLE', sellerId, now: new Date() }),
    clearSample: () => dispatch({ type: 'CLEAR_SAMPLE', sellerId }),
  }), [dispatch, sellerId, data.products, data.orders]);

  const value = useMemo(() => ({ data, sellerId, mine, mySeller, ...actions }), [data, sellerId, mine, mySeller, actions]);
  return <SellerContext.Provider value={value}>{children}</SellerContext.Provider>;
}
