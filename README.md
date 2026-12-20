# Swiggy Campus · KIIT
Private student competition prototype. No official affiliation, payments or live orders. Keep the repository, demo video and material private pending Swiggy approval.

## Run locally
Use Node.js 24 LTS and npm. From the cloned repository run

```sh
npm ci
npm start
```

Open [localhost:3100](http://localhost:3100). The demo works without credentials. For a different port set PORT before launch. Use a fresh browser profile for a clean recording. Clear localhost site data to reset the demo. Local state persists across refreshes.

## Demo in 90 seconds
1. Search for pizza. Set BudgetLock to ₹350 and toggle it on. With direct pickup and no coupon the ₹270 pizza costs ₹365 and disappears. Apply CAMPUS20 to bring it to ₹345.
2. Open Mess+, choose KP 7 and Thursday dinner. Expand the forecast, compare Saturday lunch and return to Thursday dinner. Add a side and choose shared delivery. Compare grams per ₹100.
3. In GateSync choose the main gate. Use 20:25 and 21:00 to show why some dishes will miss pickup. Check the soya masala cart and place a demo order. Advance it and enter its displayed demo code.
4. If time permits, request a catering quote, simulate delivery and rate the kitchen. Check a Dineout offer and demonstrate a refusal.
5. For real read-only discovery open Swiggy MCP through localhost and complete sign-in. See [connection details](docs/MCP.md). Never film account data.

## Iteration 2
See [TASKS.md](TASKS.md) for completed checks. Inspect a dish by selecting its photo and sort by speed or inclusive cost. BudgetLock can recover a blocked cart. Shared capacity is per day, zone and quarter hour. In the forecast, compare two or more completed weeks with the preceding week and undo mistakes. Catering offers downloadable demo estimates. Dineout requires a new visit after a recorded outcome.

Run npm test and npm run test:ui with CHROME set to your local browser executable. The browser suite uses intercepted test responses for connected views and does not require an account.

## Project guide
- [Product requirements](docs/PRD.md) and [technical requirements](docs/TRD.md)
- [Workflow](docs/WORKFLOW.md), [test plan](docs/TESTING.md) and [pilot](docs/PILOT.md)
- [Agent rules](AGENTS.md) and [autonomous working prompt](MASTER_PROMPT.md)

The browser interface uses native HTML, CSS and JavaScript with a Node server. No build step, paid LLM or database is required. Images are illustrative Unsplash photographs. For public/N.jpg the source is https://images.unsplash.com/photo- followed by line N in [photo IDs](docs/photo-ids.txt). Line 2 is unused. These photos are not restaurant listings.
