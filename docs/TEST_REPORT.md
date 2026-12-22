# Test report

Date: 22 December 2026.

## Commands run and results

| Command | Result |
| --- | --- |
| `npm test` | 9 passed, 4 skipped (DB-dependent tests), 0 failed |
| `TEST_ROOMS=1 DATABASE_URL=postgres:...127.0.0.1:55432... npm test` after applying all migrations to a fresh local PostgreSQL | 13 passed, 0 failed |
| `npm run build` | Passed (TypeScript + Next.js production build) |
| `npm audit --omit=dev` | 0 vulnerabilities |
| `npm run migrate` (hosted Supabase) | Applied `20261222020000_harden_function_and_indexes`; all 3 migrations finished |
| `npm run test:ui` (Chrome, 390 and 1280 px) | Passed both widths |
| `npm run test:student` (Chrome, 390 and 1280 px, intercepted API) | Passed both widths: original item-conflict flow and new address-conflict recovery flow |
| `npx tsc --noEmit` | Passed |

## Integration test coverage (disposable local PostgreSQL)

- Room membership and host authorization; non-member access rejected.
- CAS revision conflicts on concurrent edits.
- Exact live bill split (2501/2500 paise for 50.01 total), price change rejection before order.
- Duplicate `place_food_order` prevention (one write for two concurrent requests).
- Ambiguous submission -> `uncertain`; explicit reconciliation (`o1`) and wrong-restaurant rejection (`o2`).
- Matching items at an unmapped/deleted Swiggy address -> address-only conflict, zero clears; non-destructive rebind via `update_food_cart`; blocked when provider keeps old address; room returns to `open` with lines intact.
- `get_payment_options` address echo cannot verify a cart with no returned address (place blocked).
- Partial failure after flush: clear succeeds, add fails -> specific message, Campus items preserved, next sync reuses empty cart without another clear.
- Concurrent replace: only one request wins the revision claim; one flush and one update.
- Solo/invite/hostel room checks, normalized hostel matching, 750 m pin check, private signal rows, no address leak in discovery.

## Unit/contract test coverage

- Largest-remainder split determinism; quantity aggregation.
- MCP envelope parsing (structuredContent, nested data, documented `get_food_cart` shape, errors, prose rejection, SSE parsing).
- Canonical cart comparison ignores renamed display names; variants/in-stock/quantity changes differ.
- Address classification: match, different+unmapped, unknown.
- Cart empty/unknown variants and conflicting address rejection.
- COD unavailable flag is respected; payment method extraction; ₹1,000 cap enforcement; missing address rejected in bill.

## Browser test coverage (intercepted API, no real accounts)

- Auth pages at 390/1280 px: sign-in, reset password, create account, no horizontal overflow, no page errors.
- Student flow: sign-in (mock), nearby discovery, dark theme, My orders empty state, hostel map search and pin, start solo/hostel cart, add item, change delivery address, sync conflict replacement on mobile, reach Confirm COD dialog (never clicks Confirm).
- Address-conflict regression: matching items at unmapped address shows explanation and full target address, hides Replace, shows "Move cart to this address", sends `addressSync` with fingerprint, reaches verified review state.

## Not verified here

- Live Swiggy account OAuth, live restaurant/menu/cart responses, real bill, and real order placement. No real order or payment was submitted.
- Real Supabase email verification/password-reset delivery.
- Production deployment on a public HTTPS origin.
- Visual screenshot review by a human; screenshots can be captured with `CAPTURE=1`.

## Rate-limit regression run

The production build passed. All 18 Node tests passed with three migrations applied to a disposable local Postgres. Chromium passed authentication, student checkout and stale-address recovery at 390 and 1280 px. At 412 px a simulated 429 disabled checkout until the timer ended. The test asserted a single review request during the pause, explicit consent for the unreadable cart, then bill review without submission.

Read-only checks on the connected Supabase project found RLS enabled on both Campus tables, no anonymous reads or authenticated direct updates, and only CampusSignal published to Realtime among those tables. No live Swiggy credentials, cart mutations or purchases were used. Provider response tests are simulations.

## Review-only regression run

The Next.js build and 19 automated tests passed. The isolated Postgres tests verify the host can recheck COD eligibility without changing the room revision, attempts to purchase are rejected in review-only mode, and a missing delivery address fails verification. The rate-limit tests distinguish HTTP responses from repeated local waits and cover generic busy errors.

The browser test uses a simulated provider. It verifies the purchase button is absent in review-only mode, performs the non-purchasing check, and loads an already placed fixture through a room refresh to exercise ETA and the meetup map. No real order is required to run these tests. The separate live OAuth attempt failed at consent before OTP verification, so neither authenticated checkout nor real tracking was verified.
