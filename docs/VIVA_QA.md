# Likely viva questions (with short answers)

**Why React instead of plain JavaScript?** Components + state make the UI a function of data; updates are automatic and reusable (CLO03).
**Context vs store?** Context for small app-wide values (auth, theme, cart). A store (`store/createStore.js`, Zustand API) for larger shared data with selectors so only changed parts re-render (CLO04).
**What is `useSyncExternalStore`?** React's hook to subscribe to an external store safely; our `create()` is built on it.
**Why `useMemo`/`useCallback`/`memo`?** Skip repeated work/re-renders when inputs did not change: filtered lists, table rows, product cards.
**How does routing protect pages?** `ProtectedRoute` redirects to login; `RoleRoute` shows "Admins only". UI only: real security needs a server.
**What is code splitting?** `React.lazy` + `Suspense` download a page's JS only when opened (cart, checkout, account, seller dashboard).
**How is the camera implemented?** `navigator.mediaDevices.getUserMedia` -> `<video>`; draw a frame on a `<canvas>`; `toDataURL('image/jpeg')` after resizing; stop the tracks on close; Upload is the fallback.
**How do you handle API errors?** `ApiError` kinds (network/http/notfound/invalid), retry with exponential back-off only for network/5xx/429, error message + "Try again" button, error boundary for crashes.
**Is the seller's POST/PUT/DELETE real?** DummyJSON only simulates writes, so the product is stored locally first and the API call result is shown as Synced / Simulated / Local only.
**Where is data stored and what are the risks?** localStorage: per browser, editable by the user, ~5 MB. Passwords are salted + PBKDF2-hashed but this is still demo auth.
**How is it tested?** Vitest + React Testing Library (Jest-compatible API): pure logic tests, component tests, user-flow tests. `npm run test:coverage` shows coverage.
**How did you deploy?** `npm run build`; `VITE_BASE` sets the public path ("/" for Vercel/Netlify, "/repo/" for GitHub Pages); SPA rewrites in `vercel.json` and `public/_redirects`.
**What would you do with a backend?** Replace the bodies of `authService`, `sellerService` storage functions and `sellerApi` with real endpoints; keep the function signatures; enforce roles on the server.
**Accessibility?** Semantic HTML, labels, focus-trapped dialogs, keyboard-operable charts with table fallbacks, contrast-checked colours, skip link, reduced reliance on colour for status (text badges).

**How does the chatbot work?** `ChatPanel` sends the last 10 messages plus a system instruction (rules, policies, products matching the question) to Gemini's REST `generateContent` endpoint with `fetch`; the reply is shown through a safe renderer. Errors map to friendly messages; there is a timeout, one retry for server errors and a cancel on close.
**Is the Gemini key safe?** Not fully: with no backend it is visible in the browser. Mitigate with referrer restrictions and quotas, and use a server/cloud function in production.
**What was wrong with the filters?** Facet lists ignored the search, the CSS order hid the panel on desktop, and the phone drawer had no close control. Now options come from `facetOptions()` and the panel has a close button, backdrop, Esc and focus handling.
