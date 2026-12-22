# Swiggy Campus

A Next.js student prototype for solo orders, private groups and nearby hostel carts. Each cart uses one restaurant. The host picks a saved Swiggy delivery address, starts a timed cart and invites friends. Each friend edits only their own items. The host reviews the live bill and can confirm a **real cash-on-delivery order** when Swiggy offers COD.

Students can scan a mess timetable, find a side dish within budget, coordinate gate pickup and split a group bill. Organisers can compare catering quotes, and diners can check Dineout offers. Food and Dineout results come from Swiggy. Campus information comes from authenticated contributors. The KIIT directory and street geometry are sourced reference data.

[Setup](#local-setup) · [Campus tools](#campus-tools) · [Menu OCR](#menu-ocr) · [Checkout without buying](#verify-checkout-without-buying) · [Tests](#checks)

> **For walkthroughs, keep `SWIGGY_REVIEW_ONLY=true` on the server.** This blocks order submission. Syncing or applying a coupon still changes the host’s real Swiggy cart. Scanning menus requires only a signed-in Campus account.

| Component | Responsibility |
| --- | --- |
| Next.js App Router and TypeScript | Responsive UI, authenticated API and Swiggy OAuth |
| Supabase and Prisma | Email login, PostgreSQL storage and private room update signals |
| Swiggy Food and Dineout MCP | Live discovery, cart pricing, COD and order status where available |
| Tesseract.js | On-device English menu OCR using a browser worker |
| Optional Python, Pillow and Tesseract | Server scanning for devices that cannot run the browser reader |

## Local setup

Use Node.js 24, npm and a Supabase project. The default scanner works without Python or a separate API service. For a fresh checkout run the following in Git Bash or a Unix shell. If you already have the repository, start inside it and keep your existing `.env.local`.

```bash
git clone https://github.com/Soham-Lodh/Swiggy-builder.git
cd Swiggy-builder
[ -f .env.local ] || cp .env.example .env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

On Windows PowerShell, use `if (!(Test-Path .env.local)) { Copy-Item .env.example .env.local }` for the copy step.

Put the generated value in COOKIE_KEY on first setup. Use a different value for each deployment. Never commit .env.local.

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

## Campus tools

Sign in and open a tool on the home screen. Run `npm run migrate` after pulling. The additive CampusRecord migration enables RLS and revokes browser access. Next.js checks the signed-in user and scopes private records, reviewer actions and versioned edits on the server. The CampusRecord migration can also run after provisioning the table through Supabase. Keep the existing room migrations.

For reviewers set `CAMPUS_REVIEWERS` in the server environment to comma-separated pairs of Supabase Auth user UUID and normalized block, e.g. `REVIEWER_UUID:KP25D`. Replace the placeholder with a trusted user's UUID and restart. Use uppercase letters and numbers without spaces or hyphens. No one has reviewer access by default. A block name alone does not verify residency. Publish only public meetup details.

| Tool | Workflow and limits |
| --- | --- |
| Mess+ | Choose a hostel, date and meal. Type or scan a menu, correct the text, then save privately or submit for review. A reviewer can approve a shared entry. Contributors can withdraw it. Find a side or replacement through Swiggy dish search. |
| Meal insights | Personal history uses earlier matching weekday meals. Anonymous totals require five opted-in accounts. The H3 participation map counts unique consenting accounts at matching directory locations, with at least five per area. It never uses student GPS. A separate four-week moving average requires four earlier reviewer counts for the same weekday, meal and block. Mean absolute error uses subsequent observations. |
| GateSync | Reviewers publish times in IST, capacity, a public pin, walking directions, walk duration and curfew. Students enter ETA, reserve a feasible slot, use the meetup pin and show their private campus code for collection. A slot coordinates campus pickup only. It cannot change a Swiggy delivery address or schedule a driver. Never give a reviewer a Swiggy OTP. |
| BudgetLock | Search available standard dishes at the selected address. Prices exclude fees until cart sync. The host can update the ceiling, compare alternatives, request live coupons and explicitly apply one to the real cart. Check the refreshed total and individual shares. The protein calculation requires grams from a label. |
| Catering | An organiser enters actual kitchen quotes and compares cost, capacity, requirements and arrival time. Export CSV, select a quote or backup, record receipt and rate it. Contact the supplier separately to confirm a booking. |
| Dineout | Pick a map point and search with a connected Swiggy account. Check published terms with the venue. Logging an outcome rechecks the offer and rejects changed terms and repeat submissions. Outcomes are private self-reports. The app cannot promise redemption. |

## Menu OCR

### Scan a hostel notice

1. Sign in and open **Mess+** on the home screen. Enter a hostel and select **Use block**.
2. Set **Meal date** to a date in the timetable’s week. The reader uses Monday through Sunday. It does not infer the week from a printed date.
3. Expand **Add or scan a menu**. Leave **This device · English** selected for local scanning.
4. Select a clear JPEG, PNG or WebP up to 12 MB. Crop out unrelated text and keep the page upright. The app scales the longest edge to at most 1,700 pixels.
5. Review the confidence score, date and dishes. Select a detected meal to replace the draft. For an unstructured notice, open **Extracted text** and use the full text or copy the relevant lines. Selecting another meal replaces unsaved edits.
6. Correct the draft and press **Save meal**. Save one meal at a time, up to 600 characters. Entries are private by default. Select the sharing checkbox to request block review. Dismiss the scan when finished.

The reader handles English weekday labels and Breakfast, Lunch, Snacks and Dinner. It can split clearly aligned tables. Merged cells, handwriting and tilted photos may need manual correction. A confidence score estimates recognition quality and cannot confirm that the date or dishes are right.

### Browser setup and privacy

The default reader downloads the worker, WebAssembly engine and English model from the app’s own origin on first use. The photo stays in the browser. Only the selected meal text and form details are submitted when you save. A failed device scan never switches to a server upload automatically.

The npm install, development and production build scripts prepare `public/menu-ocr/` from locked dependencies. These generated files are ignored by Git. Include the generated public directory in your deployment. To recreate it manually, run `npm run ocr:assets`. A custom content security policy must allow same-origin workers and WebAssembly.

### Optional server scanning

Choose **Campus server · English** before selecting the file to send a resized JPEG to the authenticated Next.js API. Python reads the image through stdin and runs Tesseract locally. The application processes it in memory and stores no photo. This option requires a server with child-process support. The browser option remains available without it.

Install Python 3.11 or newer, Tesseract and English language data on the **server**. On Debian or Ubuntu, use `sudo apt-get install tesseract-ocr tesseract-ocr-eng python3-venv`. On macOS, install Tesseract with `brew install tesseract`. On Windows, install Tesseract with the English language pack.

```bash
python3 -m venv .venv
.venv/bin/python -m pip install -r scripts/requirements.txt
tesseract --list-langs
```

Set `OCR_PYTHON` in `.env.local` to the absolute path of `.venv/bin/python`. In Windows PowerShell use the following commands and copy the printed interpreter path into `OCR_PYTHON`.

```powershell
py -3 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r scripts/requirements.txt
(Resolve-Path .\.venv\Scripts\python.exe).Path
& "C:\Program Files\Tesseract-OCR\tesseract.exe" --list-langs
```

If Tesseract is outside PATH, set `TESSERACT_CMD` to its full executable path. Confirm that `eng` appears and restart Next.js. The server allows one scan at a time per process and six requests per user per minute per process.

### Troubleshooting

| Symptom | What to check |
| --- | --- |
| Device scan fails to load | Run `npm run ocr:assets`, restart, and check that `/menu-ocr/worker.min.js` and `/menu-ocr/eng.traineddata.gz` return files. Check browser worker and WebAssembly support. |
| Text appears without meal buttons | Review the extracted text. Crop to one row or type a meal manually when columns are ambiguous. |
| Wrong week or meal | Set the date to the correct week before selecting a detected row. Double-check Sunday and month boundaries. |
| Server scan fails | Check the server interpreter, Pillow, Tesseract executable and English data. Use the device reader if the host disallows child processes. |
| No shared menu appears | Confirm the block, date and meal. Other students see shared submissions after reviewer approval. |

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

- `npm test` runs unit and MCP contract tests plus the room integration tests when `TEST_ROOMS=1`. For integration tests use an isolated PostgreSQL on 127.0.0.1, export `DATABASE_URL` and `DIRECT_URL` to that local database, run `node scripts/migrate.mjs`, then `TEST_ROOMS=1 npm test`. It substitutes the external provider and cannot place a purchase. The local database suite includes menu privacy, map suppression, pickup races, catering eligibility, Dineout terms, live-price parsing and coupon repricing.
- With the built app running, install Python Playwright via `python -m pip install playwright`. Run `npm run test:ui` and `npm run test:student`. The second suite runs the actual browser OCR engine on a generated menu image at mobile and desktop widths, checks that the scan stays local, intercepts external service responses, covers the item-conflict replacement flow and the address-conflict recovery flow, and stops at confirmation. Set `CHROMIUM` for an existing browser executable or `BASE_URL` for a different app URL.
- `npm audit --omit=dev` and `npm run build` check the dependency tree and production compilation. The lockfile overrides two Prisma tooling dependencies to patched versions.

## Documentation

- [Engineering audit](docs/ENGINEERING_AUDIT.md): root cause of the address/cart conflict, fixes and remaining limits.
- [Swiggy MCP contracts](docs/SWIGGY_MCP_CONTRACTS.md): tool matrix, response shapes, retry policy and error mapping.
- [Checkout state machine](docs/CHECKOUT_STATE_MACHINE.md): phases, claims, verification and recovery.
- [Database audit](docs/DATABASE_AUDIT.md) and [Security](docs/SECURITY.md): Supabase checks, RLS, hardening migration.
- [Test report](docs/TEST_REPORT.md), [Performance](docs/PERFORMANCE.md), [Deployment](docs/DEPLOYMENT.md).

## Campus map data

[KIIT area vector data](lib/kiit-map.json) © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright). The derived map database is available under the [Open Database License 1.0](https://opendatacommons.org/licenses/odbl/1-0/). It contains simplified road, building and recreation paths from the OSM map API for the bounding box 85.809,20.342,85.831,20.367. Paths are projected into a 2200 × 2667 Web Mercator view box. The campus layer is bundled with the app. Surrounding streets use online OSM tiles. [Hostel reference points](lib/hostels.json) are a separate KIIT directory snapshot. Neither source establishes gate accessibility or delivery permissions.
