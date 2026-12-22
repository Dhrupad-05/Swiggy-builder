# Campus backend and storage
Node 24 runs the same-origin frontend, the authenticated /campus API and the independent /api MCP adapter. The server creates .data/campus.sqlite on first start. CAMPUS_DB can override the path. SQLite enables foreign keys, WAL and a busy timeout. Do not copy the database while the server is running. Stop it before backing up the data directory. The schema initialises idempotently. Keep .data, journals, uploaded images and session secrets out of Git.

## Student routes
GET /campus/me returns the signed-in profile or a null name. Other methods below use POST with a same-origin Origin header and JSON except scan. Requests use the HttpOnly student cookie, scoped to /campus. The UI also sends the current username as a stale-tab guard. The server always derives ownership from the session. Sessions expire after 24 hours. Password derivation uses Node scrypt with an independent salt per account, N 131072, r 8, p 1. The database stores token digests. Authentication attempts are limited by local address and hashing concurrency.

| Path under /campus | Purpose |
|---|---|
| register, login, logout | Establish or clear a student session. Username 3–30 ASCII letters, numbers or underscores. Password 12–128 characters. |
| cart, budget | Store the validated single-kitchen cart and account budget lock. |
| order, advance | Recompute the total and feasible collection, save a demo order and check the expected state before advancing. |
| scan | Submit the raw JPEG, PNG or WebP bytes up to 5 MiB. Sharp checks format and limits decoded pixels to 16 million. Tesseract.js uses bundled English data. Only extracted text and confidence are returned. |
| menu, remove | Upsert or remove one entry per user, date, hostel and meal. Sharing defaults off. Replacement clears old sharing unless explicitly selected. Maximum 300 saved entries per account. |
| forecast | Fit using only this account's earlier labelled entries. Return sample size, prediction and holdout metrics when eligible. |
| event, stage | Recompute capacity, quote and lead time, then accept, cancel, deliver or review an event. |
| visit | Check eligibility and confirmation terms before logging a simulated redemption outcome. |

Creation operations for orders, events and visits accept a request UUID. Writes use prepared statements and synchronous transactions for the read-check-write steps. Accounts are separate from Swiggy OAuth. Demo order IDs and four-digit pickup codes are fixtures for demonstration only. No credit card details, passwords in plaintext, Swiggy responses or menu images are persisted by the app.

## Learning contract
The response variable is the count of external orders for one completed hostel meal. Unknown is null. Zero means an observed zero. Only dates before today in India can have counts. Each prediction uses up to 250 most recent labelled rows earlier than the target date. The minimum is six observations across four dates. This is a software threshold, not a statement of statistical sufficiency.

The server tokenizes the reviewed dish names, limits them to 32 tokens and adds hostel, weekday, lunch/dinner and period features. It fits log(1 + orders) using a fixed mean intercept and L2-regularized linear weights with 120 full-batch gradient steps. It converts the result back to a rounded count in 0–10,000. Fitting runs on demand, so editing or removing a label affects subsequent forecasts. No saved model artifact or external inference service is required.

For evaluation, split at the date of the observation near the 80th percentile and keep same-day meals together. If at least four earlier training examples remain, compute mean absolute error on later rows against a training-mean benchmark. Refit on the eligible history for prediction. The model estimate drives the selected meal's peak suggestion using the existing 80-order threshold. The weekly demonstration chart remains clearly separate. A poor score, limited history, seasonal changes and noisy counts all reduce reliability. No individual order or vote is treated as an observed campus count.

## Location release
See API.md for added routes, DATABASE_SCHEMA.md for migrations and ML_SPEC.md for feedback training. Hostels now resolve to place IDs. Legacy count fields are still account-specific. Official aggregate observations are entered separately with a source by a campus administrator.
