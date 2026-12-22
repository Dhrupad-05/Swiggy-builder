# Engineering audit

Date: 22 December 2026. Application: Swiggy Campus (Next.js 16, TypeScript, Prisma 7, Supabase PostgreSQL/Auth/Realtime, Swiggy Food MCP).

## Baseline (commit a17445c)

- `node -v` = v24.12.0, `npm -v` = 11.19.1.
- `npm test`: 5 passed, 2 skipped (room tests need a local PostgreSQL).
- `npm run build`: passed. `npm audit --omit=dev`: 0 findings.
- Connected Supabase project `kzzgrowfzqrdaxejdocq` was reachable through both the transaction pooler (6543) and the session pooler (5432). `CampusRoom` had 4 rows, `CampusSignal` 2 rows at baseline. Those rows were not changed or removed.
- Browser tests use intercepted API responses. No live Swiggy account session was present. No real order, payment or destructive Swiggy cart action was tested.

## Root cause of the checkout conflict

Evidence from the code path and the official tool contract (`get_food_cart`, `update_food_cart`, `get_payment_options`, `place_food_order`):

1. `get_food_cart` returns `addressId` next to the cart `data`. Swiggy can keep an existing cart at an address ID that is no longer in `get_addresses` (for example after the saved address was removed or changed in the Swiggy app). The old `cartPreview` and UI called this "Address unavailable".
2. `lib/rooms.ts` classified every populated cart whose returned address differed from the room address as a conflict. Even when restaurant, item IDs and quantities matched exactly, the only actions were "Check again" (same failure) and "Replace existing items…" which cleared the whole Swiggy cart. This produced the endless loop: matching items, unmapped cart address, repeated "Swiggy returned another address. Nothing has been cleared."
3. `confirmAddress` allowed `get_payment_options.addressId` to substitute for a missing cart address. The docs say that field is an echo of the requested `addressId`, so an echo could make an unverified cart look verified.
4. `review` performed `flush_food_cart`/`update_food_cart` before claiming the room revision. Two host requests with the same revision could both mutate the external cart; the losing request only failed after the external change.
5. A failure after clearing but before adding items was reported as an unclear generic error, and there was no host action to reconcile a `sending`/`uncertain` order.

## Fixes implemented

| Priority | Finding | Fix | Files |
| --- | --- | --- | --- |
| P0 | Matching cart at an unmapped/stale address forced clearing or a retry loop | Separate canonical item comparison from address check. Matching items at a different/unknown address return an address-only conflict (`kind: "address"`, `canSyncAddress`). "Move cart to this address" calls `update_food_cart` with the same items and the selected saved address, without `flush_food_cart`, then re-reads and verifies the cart. | `lib/cart.ts`, `lib/rooms.ts`, `app/page.tsx` |
| P0 | `get_payment_options` address echo treated as verification | A bill or purchase requires the cart itself to return the selected saved address. Missing or different cart address blocks the bill. Echo alone never passes. | `lib/rooms.ts`, `lib/model.ts` |
| P0 | Display-name comparison broke matching after provider renames | Cart matching and bill validation use item IDs, quantities, stock, variants/addons and subtotal. Display names are presentation only. | `lib/model.ts`, `lib/cart.ts` |
| P0 | Concurrent review could mutate the shared Swiggy cart twice | `review` claims the room revision and sets phase `syncing` before any external mutation. Other host requests fail the revision check and member edits fail the phase check. Stale `syncing` states older than 60 s can be retried by the host. | `lib/rooms.ts` |
| P0 | Unclear partial failure after clear | Distinct message when the clear succeeded and adding items failed. The Campus cart stays intact and editable; no automatic retry or destructive loop. | `lib/rooms.ts` |
| P0 | Uncertain order had no recovery | Durable attempt metadata is stored before `place_food_order`. New host-only `reconcile` op lists recent Swiggy orders and links one only after explicit host confirmation and restaurant check. | `lib/rooms.ts`, `app/page.tsx` |
| P0 | Cart mutation responses were trusted | Every sync re-reads `get_food_cart` and verifies address, items and pricing. `modifier_issue` is surfaced. | `lib/rooms.ts` |
| P1 | MCP error/timeout handling was coarse | Typed provider errors, JSON and SSE parsing, bounded backoff with jitter for read-only tools only, Retry-After support, no retry for cart mutations or `place_food_order`. | `lib/swiggy.ts`, `app/api/campus/route.ts` |
| P1 | Multipurpose API route lacked input limits | 64 KB body limit, JSON validation, per-user in-process rate limit, request IDs, stable error codes, sanitized error logging. | `app/api/campus/route.ts` |
| P1 | Single global loading state | Independent loading for addresses/status boot, restaurant search, hostel board, orders, and contextual labels/spinners on checkout actions and conflict recoveries. Added route loading/error/not-found pages. | `app/page.tsx`, `app/loading.tsx`, `app/error.tsx`, `app/not-found.tsx` |
| P1 | Conflict modal truncated addresses and offered destructive-only recovery | Two equal-width cards, full saved address text, address-specific copy and recovery, explicit item-replacement flow, sticky-width action group, disabled duplicate actions, responsive stacking. | `app/page.tsx`, `app/style.css` |
| P2 | No SEO metadata/robots; indexing must remain off | Metadata, Open Graph, theme colour, icon, `robots.ts` disallow all (competition publication rule). | `app/layout.tsx`, `app/robots.ts`, `app/icon.svg` |
| P2 | DB hardening/indexes | Revoked public/anon/authenticated EXECUTE on trigger function; added indexes on `CampusRoom.closes` and `CampusRoom.updated`. | migration `20261222020000_harden_function_and_indexes` |

## Database / Supabase audit summary

See `docs/DATABASE_AUDIT.md`. RLS was enabled on both tables. Only `CampusSignal` had an authenticated SELECT policy and grant; `CampusRoom` had no anon/authenticated grants. The trigger function had EXECUTE granted to anon/authenticated at baseline; the new migration revoked it. Prisma migration history matched the schema after applying the additive migration.

## Remaining limitations and unverified items

- No live Swiggy OAuth session was available, so the real provider response for the host's account, real menu/bill and real order placement were not exercised. Provider tests use fixtures based on the current published contract.
- A real `place_food_order` call was not made. No payment was initiated.
- Supabase email delivery (verification/reset email) was not tested with a real mailbox.
- `get_food_cart` address changes caused by `update_food_cart` are verified by re-reading; if Swiggy keeps the old address, the app blocks and suggests changing the address or replacing.
- Variants/add-ons and UPI/Swiggy Money are intentionally not enabled; COD only, as before. Items with variants are shown as unavailable.
- Rate limiting is process-local; multi-instance deployments need a shared limiter.
- No local background worker for reconciliation; the host triggers it from the room UI while signed in.
- Hosted production deployment was not performed.
