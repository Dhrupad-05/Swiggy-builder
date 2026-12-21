# Swiggy Campus · location-aware pilot
Private student competition prototype. No official affiliation, payments or live orders. Keep the repository, demo video and material private pending Swiggy approval.

## Location release
Start with **Campus Map**. Search KP-7C, a QC block or an academic destination. The KIIT directory includes 54 hostel and block entries, 21 numbered campus destinations and 24 cafeterias. A pin does not establish a boundary or delivery permission. The former KP 7 choice is preserved for historical data and asks for confirmation.

Choose **Connect Food** from Food on localhost. Sign in privately and choose a saved address or a block. Live and Hybrid use Swiggy lookups on the main page. Demo prices and transactions always stay separate. Read [diagnostics](docs/MCP_DIAGNOSTICS.md) and [limitations](docs/LIMITATIONS.md) before recording.

- [Local installation and PowerShell](docs/DEPLOYMENT.md) · [Campus administration](docs/CAMPUS_REGISTRY.md) · [Sources](docs/DATA_SOURCES.md)
- [System design](docs/SYSTEM_DESIGN.md) · [Map and routes](docs/GEOSPATIAL.md) · [API](docs/API.md) · [Security](docs/SECURITY.md)
- [Feedback and models](docs/ML_SPEC.md) · [Evaluation](docs/MODEL_EVALUATION.md) · [Acceptance tests](docs/TESTING.md)

## Run locally
Use Node.js 24 LTS and npm. From the cloned repository run

```sh
npm ci
npm start
```

Open [localhost:3100](http://localhost:3100). The demo works without credentials. For a different port set PORT before launch. Use a fresh browser profile for a clean recording. Clearing site data resets guest mode only. Signed-in data persists in SQLite on the server. Run one Node process for the frontend and all APIs. No separate database, Python, system Tesseract, API key or cloud account is needed. npm ci downloads native image support and English OCR data on initial installation. Keep optional dependencies enabled.

## Try the new full-stack flow
1. Choose a specific hostel in Campus Map. Open Support us → Create account. Use a new local username and a unique password of at least 12 characters. This is independent of Swiggy OAuth.
2. Choose a hostel, date and meal. Upload a cropped photo of one English menu entry. Review the extracted dishes or type them manually. Never include IDs, names or contact information.
3. Leave the order count blank unless you know the actual external order count for that completed meal. Sharing is optional and off by default. Save to open Mess+ and compare sides.
4. Repeat with earlier dated, labelled meals. Open a later menu using My menus → Use. With six earlier observations across at least four dates, the backend trains on your data and reports a prediction. The separate weekly chart is a demo benchmark.
5. Sign out through your username. Use the same login on the same server to restore saved menus, cart, budget and demo records. Guest orders are separate and are not imported.

See [audit findings](docs/AUDIT.md) and [API, storage and ML](docs/BACKEND.md). The server listens on loopback only. Users of different installations do not share data.

## Demo in 90 seconds
1. Search for pizza. Set BudgetLock to ₹350 and toggle it on. With direct pickup and no coupon the ₹270 pizza costs ₹365 and disappears. Apply CAMPUS20 to bring it to ₹345.
2. Open Mess+, choose the legacy KP 7 demo entry and Thursday dinner. Expand the forecast, compare Saturday lunch and return to Thursday dinner. Add a side and choose shared delivery. Compare grams per ₹100.
3. In GateSync choose the main gate. Use 20:25 and 21:00 to show why some dishes will miss pickup. Check the soya masala cart and place a demo order. Advance it and enter its displayed demo code.
4. If time permits, request a catering quote, simulate delivery and rate the kitchen. Check a Dineout offer and demonstrate a refusal.
5. For real read-only discovery open Swiggy MCP through localhost and complete sign-in. See [connection details](docs/MCP.md). Never film account data.

## Iteration 2
See [TASKS.md](TASKS.md) for completed checks. Inspect a dish by selecting its photo and sort by speed or inclusive cost. BudgetLock can recover a blocked cart. Shared capacity is per day, zone and quarter hour. In the forecast, compare two or more completed weeks with the preceding week and undo mistakes. Catering offers downloadable demo estimates. Dineout requires a new visit after a recorded outcome.

Run npm test and npm run test:ui and npm run test:student with CHROME set to your local browser executable. The browser suite uses intercepted test responses for connected views and does not require an account.

## Project guide
- [Product requirements](docs/PRD.md) and [technical requirements](docs/TRD.md)
- [Workflow](docs/WORKFLOW.md), [test plan](docs/TESTING.md) and [pilot](docs/PILOT.md)
- [Agent rules](AGENTS.md) and [autonomous working prompt](MASTER_PROMPT.md)

The browser interface uses native HTML, CSS and JavaScript with a Node server. No build step, paid LLM or external database service is required. Images are illustrative Unsplash photographs. For public/N.jpg the source is https://images.unsplash.com/photo- followed by line N in [photo IDs](docs/photo-ids.txt). Line 2 is unused. These photos are not restaurant listings.
