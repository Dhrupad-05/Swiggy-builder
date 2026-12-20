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
