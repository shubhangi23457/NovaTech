import { useEffect, useMemo } from 'react';
import { useAuth } from './useAuth.js';
import { useSellerStore } from '../store/sellerStore.js';
import {
  logInventoryMovement,
  newProductId,
  syncCustomerOrderStatus,
  triggerSellerPriceEffects,
} from '../services/sellerService.js';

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
      const prev = useSellerStore.getState().data.products.find((p) => p.id === id);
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
      const prev = useSellerStore.getState().data.products.find((p) => p.id === id);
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
        const prev = useSellerStore.getState().data.products.find((p) => p.id === id);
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
      const target = useSellerStore.getState().data.orders.find((o) => o.id === id);
      const ok = dispatch({ type: 'SET_ORDER_STATUS', id, status, note });
      if (ok && target) syncCustomerOrderStatus(target, status, note);
      return ok;
    },
    cancelOrder: (id) => {
      const state = useSellerStore.getState().data;
      const target = state.orders.find((o) => o.id === id);
      const ok = dispatch({ type: 'CANCEL_ORDER', id });
      if (ok && target) {
        (target.items || []).forEach((it) => {
          const prod = state.products.find((p) => p.id === (it.productId || it.id));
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
