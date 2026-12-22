# Swiggy Campus

A Next.js student prototype for one hostel group ordering from one restaurant. The host picks a saved Swiggy delivery address, starts a timed cart and invites friends. Each friend edits only their own items. The host reviews the live bill and can confirm a **real cash-on-delivery order** when Swiggy offers COD.

This branch replaces the simulated Python checkout. The app has no seed restaurants, offline catalogue or fake order confirmations. The old maps, mess OCR, forecasting, simulated gate capacity, catering and Dineout modules are outside this implementation. See commit 7f32746 for the original project. Files under legacy-docs are historical, including their setup and pilot assumptions.

## Local setup

Use Node 24 and npm. In Git Bash on Windows or a Unix shell, run from the repository root.

```bash
git switch campus-next
cp .env.example .env.local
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
| COOKIE_KEY | 64 hexadecimal characters, server only |

Only the two NEXT_PUBLIC values belong in the browser. No Supabase secret key is required. Rotate any credentials previously shared. Enable Supabase email/password sign-up and **Confirm email**. Set Authentication → URL Configuration → Site URL to the app origin. Allow the root and `http://localhost:3000/?reset=1` for recovery. Use the equivalent HTTPS URLs on a hosted deployment. Configure SMTP for recipients outside the project's default mail restrictions.

```bash
npm ci
npm run migrate
npm run dev
```

Open [localhost](http://localhost:3000). For a production check use `npm run build` then `npm start`. For hosted migrations with DIRECT_URL already injected use `npx prisma migrate deploy`. The migration adds CampusRoom with RLS enabled and no client policies. The Prisma connection must have owner privileges. There is no SQLite data import. A P1001 error means to check the pooler hostname, DNS, password, network access and port 5432 before retrying. The app uses port 6543 separately.

## Try the journey with two students

1. Sign up and confirm the email. A Gmail address works with a separate Campus password. Use Forgot password for email recovery.
2. The host selects **Connect Swiggy** and completes Swiggy's own phone verification. OAuth uses dynamic registration, PKCE and the exact callback `APP_ORIGIN/api/callback`. For a pre-registered public client you may set SWIGGY_CLIENT_ID. Only localhost supports HTTP. The encrypted HttpOnly cookie lasts up to 24 hours. Reconnect on expiry.
3. Choose a saved address that campus rules permit. Search for a restaurant or cuisine. Only open restaurants returned by Food MCP appear. Choose a kitchen, a display name, a hostel or gate, a 1–60 minute window and an optional group spending limit.
4. Share Invite privately with a second signed-in student. Use another browser profile on localhost, or a private HTTPS deployment for separate devices. Anyone with the invite and a verified account can join before closing, up to 20 members. The room refreshes every five seconds. It shows member names and selections. Only the host sees the delivery address. Without invites this is a solo order.
5. Add standard dishes and filter vegetarian items. Menu prices are indicative. Required variants are disabled and custom add-ons are unsupported. The host can load additional categories. After closing, edits stop, but the host can still check out.
6. **Sync and review changes the host’s real Swiggy cart.** If other items exist the app blocks sync. Clear them manually in Swiggy only if you intend to. Unlocking a room does not undo changes at Swiggy. After changing quantities you may have to clear the old cart before resyncing.
7. Inspect the provider total, delivery, residual charges and shares. Food subtotals are divided by quantity. Positive net extras are divided equally among diners. Net discounts are proportional. Largest-remainder rounding reconciles every paisa. Membership without food incurs no charge. The room budget applies to the whole bill.
8. **Stop at the confirmation dialog for a walkthrough.** Confirming COD requests a real order. The host owes the full amount. Students reimburse the host separately and the host can mark shares received. No peer payments, UPI or card processing. The app caps checkout at ₹1,000. After success the host can request a delivery status update.

## Operating boundaries

Swiggy account eligibility, available tools, serviceability and cash availability are provider decisions. See the [Food recipe](https://mcp.swiggy.com/builders/docs/build/recipes/order-food/), [OAuth](https://mcp.swiggy.com/builders/docs/start/authenticate/) and [payment options](https://mcp.swiggy.com/builders/docs/reference/food/get_payment_options/). Never edit the Swiggy cart in another tab or room during checkout. The provider uses a shared cart. The server checks the address, items, quantity, pricing and payment options again before claiming the room revision. There is no atomic lock across external clients. If a request times out or remains in sending or uncertain state, verify Swiggy order history before any further purchase. No automatic retry.

The server validates Supabase access tokens with getUser. It writes room snapshots with optimistic concurrency checks. PostgreSQL holds member IDs, display names, menu snapshots, selections, host address and order metadata. The timer does not erase them. Restrict database access, remove pilot rows after the experiment, and add retention, rate limits and operational monitoring before scaling. Do not publish participant records. No campus findings or business uplift have been assumed.

## Checks

- `npm test` runs model and MCP contract tests. For the room integration test use an isolated PostgreSQL on 127.0.0.1, export DATABASE_URL and DIRECT_URL to that local database, migrate, then run `TEST_ROOMS=1 npm test`. It substitutes the external provider and cannot place a purchase.
- With the built app running, install Python Playwright via `python -m pip install playwright` and `python -m playwright install chromium`. Run `npm run test:ui` and `npm run test:student`. The second suite intercepts external responses in Chromium and stops at confirmation. Set CHROMIUM for an existing executable or BASE_URL for a different app URL.
- `npm audit` and `npm run build` check the dependency tree and production compilation. The lockfile overrides two Prisma tooling dependencies to patched versions.
