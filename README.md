# Swiggy Campus

A Next.js student prototype for solo orders, private groups and nearby hostel carts. Each cart uses one restaurant. The host picks a saved Swiggy delivery address, starts a timed cart and invites friends. Each friend edits only their own items. The host reviews the live bill and can confirm a **real cash-on-delivery order** when Swiggy offers COD.

This branch replaces the simulated Python checkout. The app has no seed restaurants, offline catalogue or fake order confirmations. The old maps, mess OCR, forecasting, simulated gate capacity, catering and Dineout modules are outside this implementation. See commit 7f32746 for the original project. Files under legacy-docs are historical, including their setup and pilot assumptions.

## Local setup

Use Node 24 and npm. In Git Bash on Windows or a Unix shell, run from the repository root.

```bash
git switch main
[ -f .env.local ] || cp .env.example .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

Put the generated value in COOKIE_KEY. Use a different value for each deployment. Never commit .env.local.

| Variable | Value |
| --- | --- |
| DATABASE_URL | Supabase Connect → Transaction pooler on 6543. Use the exact pooler host and user from your project. Keep TLS enabled. |
| DIRECT_URL | Session pooler on 5432 for Prisma migrations. Use the same database. Percent-encode the password in both URLs. |
| NEXT_PUBLIC_SUPABASE_URL | Project URL, without a trailing slash |
| NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY | Public client key from Supabase API settings |
| APP_ORIGIN | Exact browser origin, normally http://localhost:3000 with no trailing slash |
| SWIGGY_REVIEW_ONLY | Set to true on the server for checkout testing. When absent or false, the host can submit a real COD order. |
| COOKIE_KEY | 64 hexadecimal characters, server only |

Only the two NEXT_PUBLIC values belong in the browser. No Supabase secret key is required. Rotate any credentials previously shared. Enable Supabase email/password sign-up and **Confirm email**. Set Authentication → URL Configuration → Site URL to the app origin. Allow the root and `http://localhost:3000/?reset=1` for recovery. Use the equivalent HTTPS URLs on a hosted deployment. Configure SMTP for recipients outside the project's default mail restrictions.

```bash
npm ci
npm run migrate
npm run dev
```

Open [localhost](http://localhost:3000). For a production check use `npm run build` then `npm start`. Run `npm run migrate` with both connection strings pointing to the same project. It uses the direct session pooler and the Prisma CLI. On a database provisioned through the Supabase migration named campus_rooms_and_private_signals it compares the installed SQL to both initial migrations. Only an exact match is baselined with Prisma before deploying pending changes. On an empty database it deploys normally. The script can be repeated. CampusRoom has RLS enabled and no direct browser access. CampusSignal contains one timestamp per participant with access restricted to the recipient. Only this signal table is added to Supabase Realtime. On plain PostgreSQL the Supabase-specific policy and publication setup is skipped. The Prisma connection must have owner privileges. There is no SQLite data import. A P1001 error means to check the pooler hostname, DNS, password, network access and port 5432 before retrying. The app uses port 6543 separately.

## Try the journey with two students

1. Sign up and confirm the email. A Gmail address works with a separate Campus password. Use Forgot password for email recovery.
2. The host selects **Connect Swiggy** and completes Swiggy's own phone verification. OAuth uses dynamic registration, PKCE and the exact callback `APP_ORIGIN/api/callback`. For a pre-registered public client you may set SWIGGY_CLIENT_ID. Only localhost supports HTTP. The encrypted HttpOnly cookie lasts up to 24 hours. Reconnect on expiry.
3. Select a saved Swiggy address in the sticky navigation bar. The home feed starts with one North Indian search, removes duplicates and sorts open kitchens by distance when available. It is a selection, not a complete directory. Choose a cuisine, enter a search or sort by distance, time or rating. The theme follows your system until you choose dark or light mode.
4. Pick a restaurant and choose one of the following modes. Use a second browser profile on localhost or a private HTTPS deployment for separate devices.

   - **Just me** opens a private cart for 24 hours. No invite is generated for display and the server rejects joins.
   - **Invite only** lets people with the private link or code join for 1–60 minutes.
   - **Hostel** lists a group to signed-in users who enter a matching block and select a point within 750 m. For example KP-25D and kp 25d match. Use a public pickup gate. In Hostel carts, type your block and tap Choose on map. Select an existing restaurant cart or start one. The board refreshes every 12 seconds. This is a discovery filter, not verified residency. Anyone with the invite can also join. Groups allow up to 20 members. Members see display names, selections, and the shared meetup pin. The full Swiggy delivery address stays with the host.

   The map uses 54 geocoded hostel records from the [KIIT directory](https://digital.kiit.ac.in/map/index.php?org=Hostels&search=) snapshot in commit 7f32746. Search by hostel or tap a marker to zoom in. KP-25D falls back to the KP 25 reference, so select the actual gate yourself. Some blocks share coordinates. The map opens around the selected pin, a matching hostel or KIIT. No saved delivery address is sent to a geocoder. Use GPS with permission or tap a point. GPS requires localhost or HTTPS. Map tiles come from OpenStreetMap and reveal the viewed area to the tile provider. The pin changes nearby discovery. It never overwrites a Swiggy address. Confirm a matching saved delivery address before creating the cart. Restaurant availability and the order use that address.

   Realtime tells each member to reload authorized data. Open rooms also check every seven seconds while visible if a notification is missed.
5. Add standard dishes and filter vegetarian items. Menu prices are indicative. Required variants are disabled and custom add-ons are unsupported. The host can load additional categories. After closing, edits stop, but the host can still check out.
6. **Change delivery address** lets the host pick a current saved address without losing members or items. A change discards the old quote and checks that the same restaurant is open. Check the meetup pin separately. The app verifies the selected address before syncing. An explicitly empty cart can be filled for the selected address even if it previously referenced another one. A populated cart at another address requires explicit replacement consent. A mismatched final bill or payment address blocks purchase. `get_payment_options.addressId` is only an echo of the requested ID and is never treated as proof of the cart address.

   **Sync and review changes the host’s real Swiggy cart.** The app compares restaurant, item IDs, quantities, stock and customizations (not display names). If the existing cart has the same items but Swiggy returns a different or removed delivery address, the conflict sheet shows two equal cards and offers **Move cart to this address**. That updates the same items at the selected saved address without clearing them, then re-reads the cart. If Swiggy keeps another address, purchase is blocked and the app suggests changing the delivery address or replacing. If the items differ, the host sees the current Swiggy cart and can use **Replace existing items…** and **Clear and sync**; consent is tied to the inspected cart fingerprint and the cart is re-read before `flush_food_cart`. A review claims the room revision before any external cart mutation, so concurrent host requests fail instead of racing the Swiggy cart. If clearing succeeds but adding fails, the app says the external cart may now be empty and keeps the Campus items for a safe retry. Unlocking a room does not undo changes at Swiggy. No purchase is requested during sync.
7. Inspect the provider total, delivery, residual charges and shares. Food subtotals are divided by quantity. Positive net extras are divided equally among diners. Net discounts are proportional. Largest-remainder rounding reconciles every paisa. Membership without food incurs no charge. The room budget applies to the whole bill.
8. **Stop at the confirmation dialog for a walkthrough.** Confirming COD requests a real order. The host owes the full amount. Students reimburse the host separately and the host can mark shares received. No peer payments, UPI or card processing. The app caps checkout at ₹1,000. Before purchase the app re-checks the saved address, live cart, live bill and payment options; any change requires a fresh review. If `place_food_order` times out or returns an unclear result, the room becomes **uncertain** and is never retried automatically. The host uses **Check Swiggy orders**, sees recent orders and explicitly links the matching order. After success keep the host’s cart open for automatic Swiggy delivery updates. Updates respect the provider polling interval and stop at a terminal state. Members receive the shared status and ETA. My orders also fetches the five most recent Swiggy orders across saved addresses. This is status tracking, not rider GPS.

## Verify checkout without buying

Add `SWIGGY_REVIEW_ONLY=true` to the existing `.env.local` and restart Next.js. The sample environment enables this flag. A Git pull cannot update an ignored local environment file. In review-only mode the server rejects order placement before contacting Swiggy and the MCP adapter also blocks the purchase tools.

Sync still changes the real Swiggy Food cart. Check the contents first and decline any replacement you do not want. After a verified bill, select **Review payment** and **Verify COD without ordering**. This runs fresh saved-address, cart, COD, budget and price checks and verifies the room revision again. Success is a point-in-time result. It cannot establish that a later order will be accepted. No UPI charge, QR or payment verification occurs.

After a confirmed order, the host receives status and ETA updates while the room is visible. Hostel rooms display their selected meetup pin. The host may explicitly send the address to Google Maps for a destination search. The Food tracking tools do not expose rider coordinates. Never use the meetup pin as rider location.

## When checkout pauses

Wait for the countdown to finish before retrying. The app respects [Swiggy’s gateway limits](https://mcp.swiggy.com/builders/docs/operate/rate-limits/) and uses a 60-second pause when no usable retry time arrives. The timer indicates when you can try again. Server logs identify the failing tool and source. `http` is a gateway response, `rpc` is a JSON-RPC error, `tool` is a tool-reported limit and `cooldown` blocks a repeated attempt locally. When `estimated` is true, the delay is an app fallback. A separate `RATE_LIMITED` response is a Campus limit and has its own remaining time. It cannot predict when quota will return. If addresses never loaded, select Refresh. Otherwise reopen the same room and choose Sync and review once. Check Swiggy order history first if you already submitted an order.

When the cart details are missing, open Swiggy Food with the same account. Only if the cart is empty, choose **I checked Swiggy, it’s empty** and read the confirmation. **Accept and sync** sends the selected items without first clearing the cart. A change of restaurant can still remove items. If the cart contains food you want to keep, cancel. A missing or different address after the update blocks checkout.

## Operating boundaries

Swiggy account eligibility, available tools, serviceability and cash availability are provider decisions. See the [Food recipe](https://mcp.swiggy.com/builders/docs/build/recipes/order-food/), [OAuth](https://mcp.swiggy.com/builders/docs/start/authenticate/) and [payment options](https://mcp.swiggy.com/builders/docs/reference/food/get_payment_options/). Never edit the Swiggy cart in another tab or room during checkout. The provider uses a shared cart. The server checks the address, items, quantity, pricing and payment options again before claiming the room revision. There is no atomic lock across external clients. If a request times out or remains in sending or uncertain state, verify Swiggy order history before any further purchase. No automatic retry.

When switching projects, update all four database and Supabase values together, rebuild Next.js and sign in again. Project accounts, carts and saved credentials are not copied between databases.

The server validates Supabase access tokens with getUser. It writes room snapshots with optimistic concurrency checks. PostgreSQL holds member IDs, display names, menu snapshots, selections, host address and order metadata. The timer does not erase them. Restrict database access, remove pilot rows after the experiment, and add retention, rate limits and operational monitoring before scaling. Do not publish participant records. No campus findings or business uplift have been assumed.

## Checks

- `npm test` runs unit and MCP contract tests plus the room integration tests when `TEST_ROOMS=1`. For integration tests use an isolated PostgreSQL on 127.0.0.1, export `DATABASE_URL` and `DIRECT_URL` to that local database, run `node scripts/migrate.mjs`, then `TEST_ROOMS=1 npm test`. It substitutes the external provider and cannot place a purchase. Current suite: 19 passing tests with the local database.
- With the built app running, install Python Playwright via `python -m pip install playwright`. Run `npm run test:ui` and `npm run test:student`. The second suite intercepts external responses in Chromium, covers the item-conflict replacement flow and the address-conflict recovery flow, and stops at confirmation. Set `CHROMIUM` for an existing browser executable or `BASE_URL` for a different app URL.
- `npm audit --omit=dev` and `npm run build` check the dependency tree and production compilation. The lockfile overrides two Prisma tooling dependencies to patched versions.

## Documentation

- [Engineering audit](docs/ENGINEERING_AUDIT.md): root cause of the address/cart conflict, fixes and remaining limits.
- [Swiggy MCP contracts](docs/SWIGGY_MCP_CONTRACTS.md): tool matrix, response shapes, retry policy and error mapping.
- [Checkout state machine](docs/CHECKOUT_STATE_MACHINE.md): phases, claims, verification and recovery.
- [Database audit](docs/DATABASE_AUDIT.md) and [Security](docs/SECURITY.md): Supabase checks, RLS, hardening migration.
- [Test report](docs/TEST_REPORT.md), [Performance](docs/PERFORMANCE.md), [Deployment](docs/DEPLOYMENT.md).

## Campus map data

[KIIT area vector data](lib/kiit-map.json) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived map database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It contains simplified road, building and recreation paths from the OSM map API for the bounding box 85.809,20.342,85.831,20.367. Paths are projected into a 2200 × 2667 Web Mercator view box. The campus layer is bundled with the app. Surrounding streets use online OSM tiles. [Hostel reference points](lib/hostels.json) are a separate KIIT directory snapshot. Neither source establishes gate accessibility or delivery permissions.
