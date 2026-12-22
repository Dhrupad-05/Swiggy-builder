# Technical requirements and decisions
Use Node 24, browser ES modules and the locked MCP SDK. Keep the local web server loopback-only. Serve a fixed directory with a basename allowlist. No public hosting. The competition permits simulated transactions. A single local user can play the resident, campus desk and merchant roles.

## Components
- frontend/index.html and style.css define the responsive app. frontend/app.js renders views and handles actions through data-do and data-key. Only guest mode persists in localStorage under campus. Signed-in data uses [the campus backend](BACKEND.md). Keep provider projections only in transient browser memory.
- frontend/model.js owns food fixtures and deterministic functions. Cart keys are numeric dish IDs pointing to positive quantities up to 20. One kitchen per cart. The interface displays six recent orders. Signed-in meals, observations, reviews, carts, budget locks, orders and visit outcomes use SQLite. Transient filters, votes and simulated desk settings remain local.
- server.js serves static files and passes /api requests to mcp.js. OAuth tokens, state and PKCE material reside in memory. See MCP.md for security limits.
- tests/core.test.js and tests/mcp.test.js exercise domain and adapter boundaries. tests/ui.js launches an isolated server and browser.

## Business rules
All food prices are whole demo rupees. Packaging, direct delivery and platform fees are ₹9/15/5 below ₹250 and ₹30/35/15 otherwise. Shared delivery replaces the delivery component with ₹5. Illustrative GST rounds 5% of food plus packaging. CAMPUS20 deducts ₹20 for food of ₹100 or more. These are synthetic fixtures. Budget recovery first checks the coupon, then suggests up to two single-portion replacements under the ceiling using the current coupon state. It preserves vegetarian baskets and filters infeasible handoffs. The food card quotes one portion while checkout recalculates the complete basket. Compare the final payable amount to the ceiling with equality allowed.

Protein value equals grams times 100 divided by single-portion total, rounded to one decimal. A personalised pick excludes exact dish names already in the edited menu. Peak picks require a listed ETA at most 25 minutes. This filter describes a scheduled preparation candidate and does not guarantee collection. GateSync rechecks timing separately.

The sample forecast per hostel/day/meal equals (2 × seed + sum of observed counts) / (2 + observation count), rounded. Thursday lunch and dinner and Saturday lunch have elevated seeds. Other sample hostels scale KP 7 counts by 0.8. Peak threshold is 80. Batch planning rounds demand up in groups of ten. No training or accuracy claim. Enter counts in chronological order and use Undo last week if needed. For each observation after the first, the app predicts using only prior counts and two synthetic baseline weeks. Errors are compared with the last observed count on the same holdouts. Underprediction counts only strict misses. In a pilot compare against a prior-week baseline with chronological holdouts, MAE and underforecast rate. Do not use future votes as past features.

Shared arrival rounds up to the next 15-minute boundary. Departure subtracts walk and two minutes. Reject if departure precedes the demo clock or arrival plus five exceeds cutoff. Optionally defer a shared arrival by 15 or 30 minutes, then recheck the cutoff. Each simulated reservation consumes capacity only within the selected weekday, zone and arrival. The repeating demo week has no real dates or time-based reset. Use fresh test accounts for independent trials. This is a capacity demonstration, not an actual order merge. Same-day times only.

Bulk pricing uses partner-specific vegetarian and non-vegetarian unit prices, a 5% food discount at 200 meals and ₹300 delivery. Reject below ten, over capacity, insufficient lead time and over budget. Average new scores with seed review counts and weight taste, quantity, price and punctuality at 20% each, packaging 10%, accuracy and communication 5% each.

## Production gaps
Replace fixtures with authorised data, integer paise and authoritative quotes. Extend the current transactional SQLite simulation with production concurrency controls, shared inventory and authenticated operational roles. Use expiring single-use pickup tokens. Add merchant and university approvals, exception handling, cancellation and accessibility testing before a pilot. Keep sample and live orders separate.

## Location release
See ARCHITECTURE.md, SYSTEM_DESIGN.md, DATABASE_SCHEMA.md and API.md for the current system. The registry is authoritative for destination IDs. See GEOSPATIAL.md, H3_INDEXING.md and MAPS.md for geometry and privacy rules. Only a configured account pickup reserves a shared server slot. Generic desk capacity remains a simulation. The legacy demo meal uses its original base series. See ML_SPEC.md and MODEL_EVALUATION.md for additional targets.
