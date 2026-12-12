# NovaTech architecture

One page you can show in the viva. Everything runs in the browser (no backend).

```mermaid
flowchart TD
  subgraph Browser
    Router["React Router (nested, protected, role routes, lazy chunks)"]
    Pages["Pages & components"]
    Ctx["Context API: Theme, Toast, Auth, Cart, Wishlist"]
    Store["Store (Zustand-style create): seller data"]
    Hooks["Custom hooks: useProducts, useCatalogFilters, useSeller, useCamera, useInfiniteScroll, useDebounce..."]
    Svc["Services: productService (+retry), authService (+roles), sellerService, sellerApi"]
    LS[("localStorage: users, session, cart, wishlist, orders, novatech-seller-data")]
    SW["Service worker: offline cache"]
  end
  API[("DummyJSON demo API: GET catalog, POST/PUT/DELETE simulated")]

  Router --> Pages --> Hooks
  Pages --> Ctx
  Pages --> Store
  Hooks --> Svc
  Ctx --> Svc
  Store --> Svc
  Svc --> LS
  Svc -- "fetch + retry/back-off" --> API
  SW -. caches .-> API
```

## Why these choices (CHO topic in brackets)
| Decision | Reason |
|---|---|
| **Context API** for auth, cart, wishlist, theme, toast (Context API, global vs local state) | Small, rarely-changing app-wide values; every component may need them. |
| **Zustand-style store** for seller data (Redux Toolkit / Zustand intro) | Bigger shared data changed from many pages; selectors re-render only what changed; usable outside React (checkout writes sales). Swap `store/createStore.js` for `zustand` with one import change. |
| **Local state** (`useState`) for forms, filters, modals (global vs local state) | Only one component cares, so it does not belong in a global store. |
| **React Router**: nested routes, `:id` params, `ProtectedRoute`, `RoleRoute`, 404 (routing) | Seller dashboard = nested layout; order page uses a dynamic route. |
| **`React.lazy` + `Suspense`** (code splitting) | Cart, checkout, account and the whole seller dashboard load only when opened. |
| **`memo`, `useMemo`, `useCallback`** (performance) | `ProductCard`, table rows and derived lists only re-render when their data changes. |
| **Error boundary** (production-ready apps) | A crash shows a friendly message instead of a white page. |
| **Retry + back-off** in `withRetry()` (loading, retry, error handling) | Network blips and 5xx errors fix themselves; 404/invalid data are not retried. |
| **localStorage as the database** | The project is front-end only; every storage helper survives corrupted data and a full disk. |
| **Hand-drawn SVG charts** | No dependency; labelled for screen readers; tooltips work with keyboard. |

## Data flow example: a shopper buys a seller's product
1. Seller adds a product (photos from the camera) -> `useSeller().addProduct` -> store `dispatch` -> reducer -> localStorage -> UI.
2. `productService.getProducts()` merges real seller products into the catalog on every call.
3. Shopper checks out -> `accountService.addOrder()` -> `recordMarketplaceSale()` creates an order in the seller's data and lowers stock.
4. Seller's dashboard re-reads storage (`hydrate()`) and shows the order, revenue and charts.

## Limits to mention honestly
Front-end-only: data is per browser and editable with dev-tools; roles and route guards are UI conveniences (a server must enforce them); ~5 MB storage; DummyJSON only simulates writes.
