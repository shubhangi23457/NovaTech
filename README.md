# NovaTech — React e-commerce front end

Electronics store built with **React 18, React Router 6, Context API and Vite**. Every page of the original HTML/JS site now lives in one React single-page app (`index.html` is the only entry point). The original NovaTech look is preserved (`src/styles/style.css` is the original stylesheet; `src/styles/app.css` adds the new bits).

## Run it
```bash
npm install
cp .env.example .env     # optional – defaults work
npm run dev              # http://localhost:5173
npm test                 # automated tests (Vitest + Testing Library)
npm run test:coverage    # same tests + coverage report (coverage/index.html)
npm run typecheck        # type-checks the few TypeScript files (.ts/.tsx)
npm run build            # production build in dist/
npm run preview          # serve the build locally
```
Needs internet access when running: products come from the public DummyJSON API.

## Routes
| Route | Page | Access |
|---|---|---|
| `/` | Home (hero, deals, categories, deal of the day, newest) | public |
| `/products` | Catalog with search, filters, sort, pagination | public |
| `/products/:id` | Product details (gallery, specs, reviews, related) | public |
| `/search?q=` | Same catalog view, search-first | public |
| `/wishlist` | Wishlist (qty, move to cart) | public |
| `/login`, `/register` | Auth forms | public only (signed-in users are redirected) |
| `/cart`, `/checkout`, `/account`, `/orders` | Cart, demo checkout, profile/addresses/rewards, orders & returns | **protected** → `/login`, then back to the original page |
| `/seller` | **Sell Your Product**: why sell + seller registration (needs sign-in) | public |
| `/seller/dashboard` | Seller dashboard: totals, revenue/orders/status charts, recent transactions | **protected** + seller account |
| `/seller/dashboard/products` | Product management: search/filter/sort, add (camera or upload), edit, delete | **protected** + seller account |
| `/seller/dashboard/orders` | Order management: filter by status, update status, cancel | **protected** + seller account |
| `/seller/dashboard/users` | Registered users + manage seller accounts (approve/suspend/reactivate/remove) | **protected** + seller account |
| `/policies?policy=` | Store policies | public |
| `/404`, `*` | Not found | public |


## Architecture
```
src/
  components/  Navbar, Footer, ProductCard/Grid/Skeleton, SearchBar, FilterSidebar, SortDropdown,
               Pagination, CatalogView, FormInput, Modal, SidePanel, CartDrawer, MenuDrawer,
               ProtectedRoute, PublicOnlyRoute, ThemeIcon, …
  pages/       Home, Products, ProductDetails, SearchResults, Cart, Wishlist, Checkout, Login,
               Register, Account, Orders, Policies, NotFound, seller/ (Landing, Layout, Overview, Products, Orders, Users)
  context/     Auth, Cart, Wishlist, Theme, Toast  (+ hooks/useAuth, useCart, useWishlist, …)
  hooks/       useProducts, useProduct, useCatalogFilters (URL state), useDebounce, useStoredState …
  services/    productService (API), authService (mock), accountService (orders/rewards)
  utils/       validation, productUtils (search/filter/sort), storage, formatCurrency
  layouts/     MainLayout (nav + footer + drawers), AuthLayout
```
Data flow: **one source of truth per concern** – `CartContext` / `WishlistContext` feed the navbar badge, product cards, product page, cart drawer, cart page and checkout. State is saved to `localStorage` **per user** (`novatech:<userId|guest>:cart`), corrupted data is ignored, and signing in merges the guest cart/wishlist into the user's.

## Product API
* Default: **DummyJSON** (`https://dummyjson.com`), configurable with `VITE_API_BASE_URL`. No API key.
* The catalog = categories `smartphones, laptops, tablets, mobile-accessories, mens-watches, womens-watches` (`GET /products/category/:slug`), fetched once in parallel and cached; single products use `GET /products/:id`.
* Responses are validated/normalised in `normalizeProduct` (bad records are dropped). USD prices are converted to INR with `VITE_USD_TO_INR` (default 83) – a display convenience, not a real FX feed.
* Loading skeletons, error + **Try again**, empty states, invalid-id and network-error handling are implemented.
* Search/filter/sort run client-side on the cached catalog (the filters need the whole set, and this avoids a request per keystroke; typing is also debounced 300 ms). DummyJSON's `/products/search` endpoint is therefore intentionally not used.
* DummyJSON is read-only, so **products listed by NovaTech sellers are stored in the browser** and merged into the catalog on every `getProducts()` call (see Seller dashboard below). It is a demo API, not a production database.

## Seller dashboard ("Sell Your Product")
Everything runs in the browser, **no backend**. Data lives in one `localStorage` key (`novatech-seller-data`: products, orders, seller accounts) managed by a **Zustand-style store** (`store/createStore.js` + `store/sellerStore.js`, read through `hooks/useSeller.js`) and the pure `sellerReducer` in `services/sellerService.js`. localStorage is the source of truth, so a shopper's checkout and other tabs stay in sync. To use the real Zustand package later, change one import in `sellerStore.js`.
* **Camera:** `hooks/useCamera.js` (`getUserMedia`, back camera first, switch camera, stream always stopped on close) + `components/CameraCapture.jsx`. Photos are resized to 720 px and saved as JPEG data URLs (`utils/image.js`). If there is no camera / permission is denied / the page is not https, the dialog explains why and the seller can **Upload photo** instead. Camera access only works on `https://` or `localhost`.
* **Charts:** hand-drawn responsive SVG (`components/charts/`): revenue (area), orders (bars), orders by status (donut). Each has hover/keyboard tooltips and a hidden data table for screen readers. No chart library, so nothing extra to install.
* **Products:** search (debounced), category filter, sort, pagination; add / edit / delete with validation (`validateProduct`); **up to 4 photos** per product (first = main). Every save also sends `POST /products/add`, `PUT` or `DELETE` to the DummyJSON demo API (`services/sellerApi.js`, with retry). DummyJSON only *simulates* writes, so the table shows a **Demo API** badge (Synced / Simulated / Local only); turn it off with `VITE_SELLER_API_SYNC=false`. Real products appear in the public shop and on `/products/sp_…`; stock is reduced when a shopper checks out (`recordMarketplaceSale`). "Sample data" products are demo-only and never appear in the shop.
* **Orders:** status chips with counts, search, sort, **Export CSV** (formula-injection safe); each order opens `/seller/dashboard/orders/:id` (items, timeline, actions); status can only move forward (Pending → Processing → Shipped → Delivered); cancelling returns stock and removes the amount from revenue.
* **Overview:** totals, charts with a **period / custom date range**, a stock alert toast and a "Needs restocking" list.
* **Users (admin only, `RoleRoute`):** registered accounts (public fields only) and seller accounts with approve / suspend / reactivate / remove. **Who is admin:** the emails in `VITE_ADMIN_EMAILS`, or if that is empty the first account created in that browser. A suspended or pending seller is locked out of the dashboard and their products leave the shop.
* **Limits (read this):** browser-only data is per device and editable by anyone with dev-tools; roles are a UI convenience only (a real admin screen must be enforced on a server); `localStorage` holds ~5 MB so the app warns before photos fill it.

## Search, filters, sort
All state lives in the URL (`/products?q=phone&category=Smartphones&brand=Apple&min=5000&max=90000&rating=4&stock=1&discount=10&sort=price-asc&page=2`) so links are shareable and refresh-safe. Filter groups are only shown if the data has that attribute; "Newest first" is only offered when products have a creation date. Logic is pure and unit-tested in `utils/productUtils.js`.

## Authentication — read this
There is **no backend**, so `services/authService.js` is a clearly labelled **mock**: users and the session live in `localStorage`. Passwords are never stored in plain text (PBKDF2-SHA-256 with a random salt via Web Crypto), but this is **not secure production authentication**: anyone with browser access can read or alter the data, and nobody verifies the session token. `ProtectedRoute` only hides pages in the UI; a real server must enforce access control and re-validate all input. To go live, keep the function signatures (`register, login, logout, getCurrentUser, updateProfile`) and swap the bodies for `fetch` calls to your API. No secrets are used anywhere (`VITE_*` variables are public).

## Forms
`utils/validation.js` (pure, tested) + `components/FormInput.jsx` (label ↔ input, `aria-invalid`, `aria-describedby` error text, show/hide password). Used by login, register, profile, address (checkout + account), seller application, seller listing (price > 0, stock ≥ 0), newsletter, contact. Submit buttons are disabled while a request is running; entered values are kept when validation fails.

## Checkout & orders (demo)
Checkout reads the global cart, validates the address, and creates a **demo order** (no payment, no card data collected). Orders, addresses, rewards and return requests are saved per user in `localStorage`; there is no fulfilment backend.

## Deployment
The public path comes from `VITE_BASE` (see `vite.config.js`):
* **Vercel / Netlify / local:** nothing to set (`/`). `vercel.json` and `public/_redirects` rewrite every path to `index.html`. Build command `npm run build`, output `dist`.
* **GitHub Pages:** `.github/workflows/deploy.yml` sets `VITE_BASE=/<repo-name>/` automatically.
* `.env.production` holds the production defaults; real environment variables on the host override it.

| Variable | Default | Meaning |
|---|---|---|
| `VITE_BASE` | `/` | Public path of the site |
| `VITE_API_BASE_URL` | `https://dummyjson.com` | Product API |
| `VITE_USD_TO_INR` | `83` | Display price rate |
| `VITE_API_RETRIES` | `2` | Extra tries for failed API calls (network / 5xx / 429) |
| `VITE_MOCK_AUTH_DELAY` | `500` | Fake login latency in ms |
| `VITE_SELLER_API_SYNC` | `true` | Send seller product writes to the demo API |
| `VITE_ADMIN_EMAILS` | empty | Comma-separated admin emails |
| `VITE_GEMINI_API_KEY` | empty | Gemini key for the chat (public in the build: restrict it!) |
| `VITE_GEMINI_MODEL` | `gemini-3.5-flash` | Gemini model name |

All `VITE_*` values are public in the built JavaScript: never put secrets in them.
**Dependencies changed:** after pulling this version run `npm install` (not `npm ci`) once and commit the updated `package-lock.json`; the CI and deploy workflows use `npm ci` and need the lock file to match.

## Nova: the Gemini chat assistant
A floating **Ask Nova** button (bottom-right, every page) opens a chat powered by the Google Gemini API (`services/geminiService.js`, UI in `components/ChatPanel.jsx`, loaded lazily on first open).
* **Setup:** create a free key at https://aistudio.google.com/apikey and either put it in `.env` as `VITE_GEMINI_API_KEY=...` (restart `npm run dev`), or leave it empty and paste it into the chat the first time (kept in that browser only). Model: `VITE_GEMINI_MODEL` (default `gemini-3.5-flash`; check the Gemini docs for current names).
* **What it knows:** store rules, return/payment/delivery policies, and the few catalog products that match the question (name, price, brand, rating, stock; budget phrases like "under ₹20,000" are understood). It links products as `/products/ID`. It cannot see the visitor's account, orders or cart, and none of that is sent to Google.
* **Safety:** only in-site links are clickable, replies are rendered as escaped text (no HTML), product text is flattened before it is sent, messages are limited to 500 characters, one request at a time, 25 s timeout, a temporary server error is retried once, and every failure shows a friendly message with "Try again".
* **⚠ Key security:** with no backend, a key in the browser or in `VITE_GEMINI_API_KEY` can be read by anyone who opens dev-tools. In Google AI Studio / Cloud Console restrict the key to your website's address (HTTP referrers) and to the Generative Language API, and set a low quota. Never commit `.env`. For a real production site, call Gemini from a server or cloud function and keep the key there.

## Filters, wishlist
* **Filters:** the panel now opens as a sidebar on desktop and a slide-in drawer on phones, and can be closed with the **×** button (also Esc or the backdrop on phones; "Hide filters / Show filters" on desktop). Category and brand lists and their counts follow the current search and the other filters, so you only see options that can give results. A badge on the Filters button shows how many are active, and "Clear all filters" keeps your search and sort. (Before, the CSS order hid the panel on desktop and the phone drawer had no way to close.)
* **Wishlist:** "−" lowers the quantity and at 1 it removes the product from the wishlist; the separate "Remove" button is gone.

## Offline, PWA and performance
`public/sw.js` + `manifest.webmanifest` (registered only in production builds) make visited pages, built files and API responses work offline; an offline bar appears. `?vitals` in the URL (or dev mode) logs Core Web Vitals (`utils/webVitals.js`). See `docs/PERFORMANCE.md`.

## More documentation
`docs/ARCHITECTURE.md` (diagram + reasons), `docs/DEMO_SCRIPT.md`, `docs/VIVA_QA.md`, `docs/PERFORMANCE.md`, `docs/ACCESSIBILITY.md`, `docs/GIT_WORKFLOW.md`.

## Tests
`productUtils` (search/filter/sort/URL), `productService` (normalising, caching, errors), `validation`, cart & wishlist (add/merge/qty/persistence/corrupt storage/ProductCard), auth service + protected routes + login/register forms, catalog pages (loading, URL query, debounce, filters, sort, empty, error + retry, product-not-found), checkout flow (validation, order creation, per-user carts), orders/returns, profile, **seller** (`sellerService.test.js`: order rules, stats, monthly series, reducer, storage safety, shop bridge; `sellerDashboard.test.jsx`: registration gate, stat cards + charts, add/edit/delete product, camera dialog fallback, order status/cancel, order page, CSV export, admin-only Users page, date range, stock alert, demo-API sync), and `chatLogic.test.js` (Gemini request/response handling, chat context, filter options), `chatWidget.test.jsx` (chat flows), `filtersWishlist.test.jsx` (filters after search, close button, mobile drawer, wishlist quantity), and `platform.test.jsx` (store, infinite scroll, error boundary, offline bar, modal focus, navbar link, charts). Pure logic also covers retry/back-off, roles, CSV safety and the demo API calls.

## Syllabus mapping (Front End Engineering-II)
| Topic | Where |
|---|---|
| Components, props, JSX, lists & keys | `components/`, `pages/` |
| Hooks (`useState/useEffect/useMemo/useCallback/useRef`, custom hooks) | `hooks/`, `CatalogView`, `Home` countdown |
| Context API / global state | `context/` |
| React Router (nested routes, params, search params, protected routes, 404, lazy routes) | `App.jsx`, `ProtectedRoute`, `useCatalogFilters` |
| Forms & validation, controlled inputs | `FormInput`, `utils/validation.js`, `pages/Login|Register|Checkout` |
| API integration, async, loading/error states | `services/productService.js`, `hooks/useProducts.js` |
| Debouncing, memoisation, code splitting | `useDebounce`, `useMemo` in `CatalogView`, `memo` in `ProductCard` / seller rows, `React.lazy` in `App.jsx` |
| Redux Toolkit / Zustand intro | `store/createStore.js`, `store/sellerStore.js` |
| Retry, pagination, infinite scroll, CRUD with fetch | `withRetry` in `productService.js`, `useInfiniteScroll`, `CatalogView`, `services/sellerApi.js` |
| Error handling in production | `components/ErrorBoundary.jsx`, `OfflineBanner` |
| Performance (Lighthouse, Web Vitals) | `docs/PERFORMANCE.md`, `utils/webVitals.js`, `public/sw.js` |
| TypeScript (beyond syllabus) | `tsconfig.json`, `src/types/seller.ts`, `*.ts` / `*.tsx` files |
| Testing | `src/test/` |
| Build & deploy (Vite, env vars, SPA rewrites) | `vite.config.js`, `.env.example`, `vercel.json` |
