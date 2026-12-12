# Demo script (about 5 minutes)

Before you start: open the site in a private window so storage is empty. Use Chrome (camera) on `localhost` or https.

1. **Home -> catalog (30 s).** Search "phone", use a filter, sort. Show the *Pages / Infinite scroll* switch. *(HTML/CSS/React, state in the URL)*
2. **Register + log in (30 s).** Show validation messages. *(forms, controlled components)*
3. **Sell Your Product (1 min).** Click it in the second nav bar -> register a seller account, keep "sample data" ticked -> dashboard opens.
4. **Dashboard (1 min).** Four totals, recent transactions, three charts. Change the period to *Custom range*. Show the low-stock alert. *(Context/store, charts)*
5. **Camera (1 min).** Products -> Add product -> **Take photo** (allow camera) -> capture 2 photos -> make one the main photo -> fill the form -> Add. Point at the *Demo API: Synced / Simulated* badge. *(browser APIs, async)*
6. **Shopper side (1 min).** Open the shop: the new product is there. Add to cart, check out.
7. **Back to the dashboard (30 s).** The order appears. Open it (order page), change status to Shipped, **Export CSV**, cancel another order and show stock returning. *(routing params, CRUD)*
8. **Users tab (15 s).** Admin only. Suspend a demo seller. Sign in as a second account to show "Admins only".
9. **Offline (15 s).** DevTools -> Network -> Offline -> reload: the app still opens (service worker) with an offline bar.

Backup plan if the camera fails: use **Upload photo**. Say why: browsers only allow the camera on https/localhost and with permission.
