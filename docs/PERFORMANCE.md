# Performance notes

No latency measurement against the live Swiggy service was possible without the host's authenticated session. Do not treat fixture timings as provider latency.

## Baselines observed

- Production build: Next.js 16.5.3, webpack build completed in ~4–10 s locally; routes: `/` static, `/robots.txt` static, `/icon.svg` static, `/api/campus` and `/api/callback` dynamic.
- Unit/contract tests: ~1 s without DB; integration suite against local PostgreSQL: ~12 s including DB setup/teardown per test.
- Runtime DB connection pool: max 4 connections, 8 s connect timeout; transaction pooler on 6543.

## Optimizations present / added

- Read-only MCP failures use bounded exponential backoff with jitter and Retry-After, max 2 retries; mutations and order placement never auto-retry.
- Every tool call has a timeout (15 s reads/writes, 25 s `place_food_order`).
- Cart sync re-reads are limited to verification points; exact-match carts at a verified address reuse the existing cart without `update_food_cart` or `flush_food_cart`.
- Restaurant search is debounced/cancelled client-side with a request version counter; existing 7 s room poll / 12 s hostel board poll / provider tracking interval remain.
- Added indexes `CampusRoom_closes_idx`, `CampusRoom_updated_idx` for bounded board/history queries; existing GIN index on `members` and unique `invite` index retained.
- Realtime `CampusSignal` carries only a timestamp row per recipient, not room JSON.
- No new caching layer or Redis was added; purchase-critical data is always re-fetched.

## Future measurements to run with live access

Measure time to first restaurant result, menu load, cart sync round trip, bill fetch, and SDK bundle size with the host's real session before making further performance claims.
