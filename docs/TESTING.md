# Verification
Run npm ci with Node 24, then npm test. Browser tests run with npm run test:ui. The browser runner starts and stops its own localhost server on port 3197. Set CHROME to a Chromium executable if /usr/bin/chromium is absent. For example in Windows PowerShell use

```powershell
$env:CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm run test:ui
```

Test with a disposable local browser profile only. The included runner launches a headless browser for local fixtures. Keep it away from live sign-in. SNAP=1 is an optional Linux screenshot mode.

| Gate | Checks |
|---|---|
| 0 | Single kitchen, empty removal, ₹365/345 totals, order status |
| 1 | Slot forecast updates, exclusions, protein ratio, replacement and side views |
| 2 | Walk, cutoff, capacity, hub restrictions and pickup code |
| 3 | Exact ceiling, coupon repricing and blocked checkout |
| 4 | Capacity, insufficient lead time, ₹24,715 package and post-delivery review |
| 5 | Offer cap, guest/weekend rules, confirmation and redemption |
| MCP | State rotation, redirect restriction, read-only allowlist, price unit guard and search prefill |

The UI suite checks 1280 and 390 pixel widths, JavaScript exceptions and horizontal document overflow. Before recording, manually test changed quantities, rejected kitchen switch, invalid pickup code, merchant refusal, refresh persistence and a cold start without credentials. Live integration validation is separate and requires an authorised user. No accuracy, load or production security certification is implied.

## Iteration 2 regression suite
Each gate ran npm test and npm run test:ui at both widths. The final suite includes 18 domain and adapter checks. The browser journey checks dish pricing, reload persistence, cancelled kitchen replacement, forecast holdouts and undo, hub access, availability, budget recovery, quote cancellation and download, merchant refusal and the combined pickup path. The final connected UI test uses routed fixtures for status and read requests. No test logs in to Swiggy.

Local HTTP smoke checks returned status 200, unauthenticated read 401, and a 302 redirect to Swiggy authorization for both services. This verifies the beginning of authentication only. No transaction, real offer redemption, delivery or field observation was performed.

## Full-stack regression
Use Node 24, npm ci and the following commands. Set CHROME as shown above for both browser runs.

- npm test runs the domain, MCP and HTTP tests, including a temporary server on 3255. It generates a synthetic menu image, reads it with real OCR and verifies database continuity after a restart. It also exercises invalid images, budget bypass attempts, account boundaries, stale-tab protection, duplicate requests and explicit sharing.
- npm run test:ui covers the original guest demo at widths 1280 and 390 on 3197.
- npm run test:student uses port 3196 and an in-memory database. It registers isolated accounts, uploads an English test image, loads artificial historical counts, checks the fitted forecast, restores a saved budget and basket, handles event and visit records, signs out and signs in again. Use disposable accounts only.

The dataset in tests is artificial. The training test checks directional learning and chronological separation, not measured campus accuracy. The OCR test covers printed English on a clear background. Multicolumn timetables and poor lighting require manual review.

## Location release
After npm ci run npm test, npm run test:ui and npm run test:student. The release passed 32 Node tests and two browser suites at 1280 and 390 px. Coverage includes alias resolution against all 54 entries, a v3 upgrade with shared data, scope checks, spatial overlap, H3 parent boundaries, GPS denial, restricted routes, parallel accounts competing for one slot, privacy suppression, menu extraction, feedback, temporal splits, model registration, nested provider menus and address selection. Browser provider responses are intercepted. No authenticated account or physical field test is implied.
