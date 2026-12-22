# Private iteration 2
Run npm test and npm run test:ui (1280 and 390 px) at every gate. Check each line after both pass. Next action is the first unchecked line.

- [x] M0 Find, sort, inspect and recover a food cart
- [x] M1 Forecast provenance and backtesting
- [x] M2 Per-slot reservations and handoff
- [x] M3 Explain price and recover a blocked cart
- [x] M4 Compare and export catering quotes
- [x] M5 Prevent stale or duplicate offer claims
- [x] MCP Live result presentation and private-session checks
- [x] Release Clean installation and documentation

Remote verification follows the release commit. Authenticated Swiggy data and campus validation require external participation.

## Full-stack iteration
- [x] Audit browser state, API, MCP, tests and model assumptions
- [x] Account sessions, storage and server-checked ordering
- [x] Menu contribution, OCR review and demand training
- [x] GateSync, BudgetLock, catering and Dineout persistence
- [x] Responsive UI, clean-install regression and private delivery
Clean npm ci, 20 Node checks, guest and signed-in Chromium journeys at 1280 and 390 px passed. Pending external validation remains in docs/AUDIT.md.

## Location release
Baseline 51abbac. Static catalogue and hostel validation, fixed coordinates, detached MCP results, private-only demand labels and per-account demo capacity. Run Node, guest and account browser suites for each snapshot using temporary databases.
- [x] M7 Bring schema-checked Swiggy discovery into Food and Dineout · Node and both responsive suites passed
- [x] M8 Migrate menus to stable campus IDs and import KIIT directory · Node and both responsive suites passed
- [x] M9 Confirm nearby campuses and preserve independent delivery destinations · Node and both responsive suites passed
- [x] M10 Add local Leaflet maps with clustering and optional street tiles · Node and both responsive suites passed
- [x] M11 Index H3 cells and suppress low participation demand layers · Node and both responsive suites passed
- [x] M12 Rank campus pickup routes and enforce shared slot capacity · Node and both responsive suites passed
- [x] M13 Separate personal feedback and reviewed counts with temporal validation · Node and both responsive suites passed
- [x] M14 Add scoped directory onboarding and campus review permissions · Node and both responsive suites passed
- [x] M15 Unify campus selection, connected food search and pickup guidance · Node and both responsive suites passed
- [x] M16 Bound provider sessions and isolate past-only training features · Node and both responsive suites passed
- [x] M17 Clean npm ci, 32 Node checks, guest and account journeys at 1280 and 390 px, updated documentation and release review

The local status route returned 200. Both provider connections redirected to Swiggy with HTTP 302. Authenticated reads and campus validation remain external. The production-only npm audit reported zero known vulnerabilities. Source-listed numbered campus pins are not verified service areas. See docs/LIMITATIONS.md before a demonstration.

## Next.js hostel carts · 22 December 2026
- [x] Reproduce old catalogue path and inspect Python read-only MCP. Baseline Python tests lacked h3.
- [x] Replace runtime with Supabase Auth, Prisma, Food MCP, timed carts and COD review. Legacy documentation moved to legacy-docs.
- [x] npm ci, npm run build, npm audit (0 findings), npm run migrate on disposable PostgreSQL, TEST_ROOMS=1 npm test (4 passed).
- [x] npm run test:ui and npm run test:student at 390 and 1280 px with browser fixtures. Live Supabase password sign-in, Next authenticated list against disposable PostgreSQL and OAuth authorization URL returned HTTP 200. Temporary account removed.
- [ ] Apply hosted migration. Hosted database endpoints were unreachable from the test environment. Complete account holder OTP, inspect real menu and bill, and verify recovery email delivery. No live purchase tested.

## Swiggy cart sync follow-up
- [x] Supabase REST returned HTTP 200 for a zero-row select with all CampusRoom columns. Direct pooler DNS and hosted Prisma access remain unverified here.
- [x] Keep MCP address metadata across response shapes. Check empty carts without an address against saved addresses before writing. Reject ambiguous or conflicting carts before locking.
- [x] Production build, five tests including disposable PostgreSQL, and both browser suites passed at 390 and 1280 px. Provider responses were simulated for checkout.
- [ ] Verify a live bill with the host's Swiggy session.

## Solo and hostel discovery
- [x] New Supabase project provisioned with both migrations. Confirmed matching SQL hash, RLS, private signal publication, two notifications for two test members and one visible signal per simulated identity. Rolled back test rows. Realtime WebSocket subscription succeeded.
- [x] Live cuisine discovery, map pin and saved delivery address, private solo cart, invitations, hostel discovery, automatic status updates, order history, sticky navigation and persistent theme.
- [x] npm run build, npm audit, TEST_ROOMS=1 npm test on disposable PostgreSQL (six passed), repeated npm run migrate and two Chromium suites at 390 and 1280 px. The checkout tests simulate external data and stop before the live purchase.
- [ ] Hosted Prisma pooler DNS, authenticated two-device notification delivery and live Swiggy account checkout still need an end-to-end check. No purchase submitted.

## Cart recovery and KIIT pickup map
- [x] Recognize explicit empty states, preserve cart metadata and check saved addresses before syncing. Unknown or mismatched contents require separate replacement consent and a fresh comparison before clearing.
- [x] Search 54 KIIT directory records, including parent-block lookup, and render the local OSM campus layer with day/night styling.
- [x] Production build, seven model and PostgreSQL tests, auth and student browser suites at 390 and 1280 px passed. Browser tests use intercepted provider calls and stop at purchase confirmation.
- [ ] Confirm the account-specific response with the host. No live cart was cleared or purchased in testing.

## Delivery address recovery
- [x] Verify the saved destination before sync, allow a verified empty cart to switch address, and require replacement consent for other carts. Keep the final bill and payment address checks.
- [x] Add host-only address reselection to existing rooms, preserve items and invalidate old bills. Production build, seven tests and Chromium flows at 390 and 1280 px passed with simulated MCP responses.
- [ ] Verify against the host's live Swiggy session. No external cart mutation or order was performed during testing.

## Host cart comparison
- [x] Show saved destination and item details returned by Swiggy to the host during conflicts. Keep these fields out of shared storage.
- [x] Check empty list variants, conflicting signals and explicit replacement at a different address. Production build, seven tests with local Postgres and mobile and desktop browser flows passed using simulated Swiggy responses.

## Checkout recovery and audit hardening · 22 December 2026
- [x] Audit repo, Swiggy MCP docs and live Supabase catalog; baseline tests (5 pass, 2 skip), build and audit clean.
- [x] Fix checkout address conflict: canonical item match, address-only conflict type, non-destructive address rebind via update_food_cart, read-back verification, strict cart-address requirement (payment-options echo is not proof).
- [x] Claim room revision before external cart mutations; preserve items on partial clear/add failure; durable attempt metadata and explicit host reconciliation for uncertain orders.
- [x] Harden MCP adapter (JSON/SSE, typed errors, read-only bounded retry, Retry-After, timeouts) and API (body limit, rate limit, request IDs, stable codes, error logging).
- [x] Redesign conflict sheet with equal cards, full addresses, address-specific recovery, disabled duplicate actions; add independent loading states and route loading/error/not-found pages.
- [x] Add metadata, icon and robots noindex/disallow-all; keep SEO indexing off per competition rules.
- [x] Supabase: applied additive migration revoking trigger EXECUTE from PUBLIC/anon/authenticated and adding closes/updated indexes; verified on hosted and fresh local PostgreSQL. Existing 4 rooms and 2 signals preserved.
- [x] Verification: npm test (13 passed with disposable local PostgreSQL), npm run build, npm audit --omit=dev (0), npm run test:ui and test:student at 390 and 1280 px (Chrome, mocked API), npm run migrate on hosted DB.
- [x] Documentation: docs/ENGINEERING_AUDIT.md, SWIGGY_MCP_CONTRACTS.md, CHECKOUT_STATE_MACHINE.md, DATABASE_AUDIT.md, SECURITY.md, TEST_REPORT.md, PERFORMANCE.md, DEPLOYMENT.md.
- [ ] Live host Swiggy session: inspect real menu/bill/cart response, verify address rebind on the account, and confirm recovery email delivery. No real order or payment was placed in testing.

## Swiggy MCP busy handling · 22 December 2026
- [x] Reuse initialized MCP sessions per signed-in token instead of a new initialize handshake per API request.
- [x] Map JSON-RPC -32000 busy/rate-limit errors to PROVIDER_RATE_LIMITED and stop automatic retry storms on 429 without a short Retry-After.
- [x] Unit test session reuse and -32000 busy handling; transport is tested with a mocked fetch, not with a live Swiggy session.

## Rate limit and missing cart details
- [x] Separate local checkout and general request counts. Honor provider pauses and coalesce discovery.
- [x] Require consent for unreadable carts and verify the cart address separately from payment options.
- [x] Run production build, 18 tests on local Postgres, and browser recovery tests with simulated provider responses.
- [ ] Verify the gateway wait time and final cart readback in a live signed-in Swiggy session.

## Checkout verification without purchase
- [x] Separate provider delays, estimated waits and local limits. Include the tool and source in diagnostics.
- [x] Add a server purchase guard, independent bill recheck, and a labeled meetup map for hostel deliveries.
- [ ] Live COD eligibility remains unverified. The authorization session failed before sign-in. No real purchase or payment was attempted.

## Restore campus tools from 7f32746
- [x] Connect Mess+, GateSync, BudgetLock, event quotes and Dineout to real inputs.
- [x] Exercise isolated Postgres, review-only checkout, browser flows, OCR and live provider reachability.

- [ ] Verify live Swiggy reads and COD preflight after gateway access recovers. Two read-only address requests returned HTTP 429. No purchase attempted.

## Menu photo OCR
- [x] Implement browser scanning, weekly meal review and server fallback.
- [x] Verify OCR, browser flows, tests and setup instructions.
- Production build, 28 tests with local PostgreSQL, test:ui and test:student passed. Chromium read a generated English notice on device at 390 and 1280 pixels. The Node-to-Python scanner also read a test PNG. No live order attempted.
