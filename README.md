# Swiggy Campus

**A campus-first food ordering, dining and fulfilment prototype for India's college students.**

Swiggy Campus helps students make better food decisions around their mess timetable, limited allowance and hostel access rules. It combines demand-aware meal alternatives, affordable ordering and coordinated campus pickup in one experience, with dedicated flows for student events and dining out.

*Private hackathon project · KIIT University pilot · Functional web prototype · Python backend*

> This is an independent student competition submission, not an official Swiggy service. Keep the repository, demo footage and submission material private unless Swiggy grants prior approval. No real orders, payments, reservations or merchant commitments are made by this application.

[Campus insight](#campus-insight) · [Product](#product) · [Architecture](#architecture) · [Run locally](#run-locally) · [Demo walkthrough](#demo-walkthrough) · [Pilot and business impact](#pilot-and-business-impact)

## The hackathon challenge

What should Swiggy build next for India's college students? The challenge asks for an unmet student need, campus-level validation, student value, sustainable business impact and a realistic path to scale. The business case carries 70% of the evaluation and the prototype 30%.

Our central hypothesis is that **recurring dissatisfaction with particular mess meals creates predictable, underserved demand for affordable outside food**, concentrated around particular hostels and meal windows. Swiggy can serve this demand through its existing food discovery, restaurant network, delivery and dining ecosystem. Better coordination could turn irregular ordering into repeat engagement while reducing fulfilment friction for restaurants and delivery partners.

## Campus insight

A KIIT hostel resident reports that Thursday lunch, Thursday dinner and Saturday lunch are particularly unpopular and that students frequently buy food outside around those meals. This is a qualitative starting observation from one resident. It does not establish campus-wide demand, order volumes or willingness to pay.

| Student friction | Opportunity |
| --- | --- |
| Students have already paid for mess food but may dislike a particular dish or meal. | Offer a small complementary side or an affordable replacement when needed. |
| The same meal windows may generate concentrated demand. | Forecast demand by hostel and meal, and prepare appropriate restaurant capacity. |
| Hostel access, collection windows and curfews can complicate delivery. | Coordinate permissible pickup points and shared delivery slots. |
| Fees and taxes can push an apparently affordable meal over a student's allowance. | Make the final payable amount part of discovery and checkout. |
| Student organisers need dependable bulk food supply; diners may encounter uncertainty about offers. | Compare event quotes and clarify Dineout terms before a visit. |

**Validation status.** The initial observation informed Mess+ and GateSync. Formal campus research remains outstanding. Before submission, conduct short interviews or a concept test across several hostel blocks, compare those three target meal windows with typical meals, and record observed outside purchases, all-inclusive spend, wait time and meal choices. Report sample size, dates, denominators and recruitment method. The app's contribution flow enables future research; generated demo records and test data must never be reported as research results. See [pilot and validation protocol](docs/PILOT.md).

## Product

| Module | Core experience | Student and ecosystem value |
| --- | --- | --- |
| **M0 · Food Ordering** | Search dishes and kitchens, inspect prices, filter and sort, manage a single-kitchen cart and simulate checkout. | Familiar food discovery and a common foundation for the other modules. |
| **M1 · Mess+** | Hostel and meal-specific menus, OCR contribution, side or replacement recommendations, demand forecasting and grams of protein per ₹100 of total cost. | Target repeat meal gaps economically and help partners plan for recurring demand. |
| **M2 · GateSync** | Campus pickup selection, reviewed walking routes, shared slots, capacity, curfew-aware feasibility and simulated pickup codes. | Fewer avoidable gate trips and a path to more efficient collection. |
| **M3 · BudgetLock** | User-defined spending ceiling, inclusive pricing, affordable discovery, cart repricing and coupon or replacement suggestions. | Reduce budget surprises and help students complete an affordable order. |
| **M4 · Campus Catering** | Event meal counts, dietary needs, budget, delivery deadline, eligible quotes, backup options and post-delivery ratings. | Make bulk food procurement easier for clubs and event organisers, and open larger order opportunities for kitchens. |
| **M5 · Dineout Offer Confirmation** | Check spend and offer conditions, simulate acceptance or refusal, invalidate stale confirmations and record the visit outcome. | Improve clarity around student dining offers and surface redemption problems. |

### What makes the solution distinctive

- **Mess-aware discovery.** The existing mess meal becomes context for recommendations. A student can keep the food they have already paid for and purchase only the missing side.
- **Affordability across the journey.** BudgetLock evaluates the actual demo checkout total, including delivery, platform fees, packaging, illustrative GST and available coupons. Protein value uses that inclusive price.
- **Campus-specific fulfilment.** Hostels and pickup points have stable identities, distinct from generic campus search addresses. Collection windows consider walking time, ETA, restricted paths and curfew.
- **A consent-based learning loop.** Students can contribute reviewed mess menus and meal feedback. Personal signals, verified aggregate counts and synthetic demonstrations remain separate.
- **A connected Swiggy experience.** Read-only MCP discovery can provide authorised Food and Dineout results. The prototype remains independently demonstrable without a Swiggy account.

These modules share location, meal and affordability context. Mess+, BudgetLock and GateSync form the primary daily-use journey; catering and Dineout extend the same ecosystem to campus events and dining occasions.

## Engineering bottlenecks and mitigations

| Bottleneck | Implemented mitigation | Remaining dependency |
| --- | --- | --- |
| Hard-coded hostel choices and ambiguous location names | Source-backed registry, aliases, explicit block confirmation, Leaflet map and H3 indexing | Approved boundaries, verified campus membership and additional campus data |
| Missing, noisy or biased demand data | Menu review, optional feedback, reviewed count labels, chronological validation and cold-start states | Representative observations and measured out-of-time accuracy |
| Unreadable mess menu photographs | Pillow preprocessing, local English Tesseract OCR, weekly menu extraction and manual correction | Image quality, other languages and complex tables |
| Gate congestion, overlapping orders and curfew | Reviewed paths, walking buffers, policy checks and transactional capacity reservations for configured pickups | University permissions, agreed capacity and actual delivery operations |
| Price changes and bypassed budget checks | Inclusive-price filtering, recalculation and server-side validation for signed-in demo checkout | Authoritative live checkout quotes and merchant pricing |
| Unreliable bulk delivery or restaurant offer acceptance | Capacity/lead-time checks, backup quotes, multi-dimensional reviews and acknowledgement bound to unchanged offer terms | Actual merchant commitment and live redemption or catering contracts |
| Empty or unavailable MCP results | OAuth, schema-checked read allowlist, diagnostics, explicit Demo/Live/Hybrid modes | Authenticated service availability, provider tool coverage and account-specific results |
| Browser-only state and privacy risks | Python API, durable SQLite accounts, hashed sessions, scoped access, opt-in sharing and ephemeral provider responses | Verified identity, production hosting, moderation and independent security review |

## Architecture

The application uses a single localhost FastAPI server. Browser-native HTML, CSS and JavaScript handle the guest experience and responsive UI. Python owns authenticated application logic, spatial indexing, OCR, learning and the MCP bridge.

```mermaid
flowchart TD
    U[Student / Campus administrator] --> UI[Responsive browser interface]
    UI --> MAP[Leaflet and H3 map]
    MAP --> OSM[OpenStreetMap street tiles]
    UI <-->|HTTP / JSON| API[Python FastAPI / Uvicorn]
    API --> A[Campus API and commerce]
    API --> L[OCR and learning]
    API --> M[Read-only MCP bridge]
    A --> DB[(SQLite)]
    L <--> DB
    M <-->|OAuth and discovery| S[Swiggy MCP]
```

| Layer | Implementation |
| --- | --- |
| Frontend | `frontend/` · native HTML/CSS/JS, demo calculations and views |
| API and authentication | `server.py`, `backend/api.py` · FastAPI, Uvicorn, salted scrypt passwords and scoped session cookies |
| Business rules | `backend/commerce.py` · signed-in orders, pricing, pickup feasibility, reservations, catering and dining workflows |
| Geospatial and campus administration | `backend/database.py`, `backend/admin.py`, `frontend/map.js`, `frontend/grid.js` · SQLite, H3, Shapely, Leaflet |
| Learning and menu contributions | `backend/learning.py`, `backend/ocr.py` · Python regression/classification, Pillow and Tesseract |
| Provider integration | `backend/swiggy.py` · Python MCP SDK, HTTPX, OAuth and tool schema validation |
| Data and verification | `data/`, `migrations/`, `tests/` · sourced directory, sample catalogue, storage migrations, unit/integration and Playwright browser tests |

### Campus mapping and H3

The KIIT directory contains **54 hostel/block entries, 21 numbered campus destinations and 24 cafeteria destinations** sourced from KIIT's published navigation directory. These are directory entries, not necessarily distinct buildings or participating restaurants. The data model supports additional universities after sourced imports and operator review.

Leaflet displays actual OpenStreetMap streets in Campus Map and Mess+. Search a block such as KP-7C or use **Locate me** to obtain a one-time location reading. Confirm the destination when the position is ambiguous. The map remains usable through directory pins and search if street tiles are unavailable; the Streets toggle controls viewport requests to OpenStreetMap.

| H3 resolution | Application |
| --- | --- |
| 7 | Nearby candidate lookup |
| 8 | Campus-scale clusters |
| 9 | Demand visualization |
| 10 | Hostel vicinity |
| 11 | Pickup surroundings |

Select a scale in **Campus Map** to display the hexagonal overlay. The monthly demand layer displays only cells with at least five distinct consenting local accounts; it represents reported outside purchases, not verified Swiggy order volume. H3 cells and map pins do not establish actual campus boundaries, walkability or authorisation to enter a gate.

### Mess+ learning pipeline

```mermaid
flowchart TD
    I[Mess menu photo] --> O[Local OCR]
    O --> R[Review and correct meal text]
    R --> F[Date, hostel and meal features]
    P[Personal feedback] --> F
    C[Reviewed historical counts] --> F
    F --> T[Past-only training and holdout]
    T --> M[Prediction and evaluation metrics]
    M --> S[Mess+ recommendations and batch planning]
```

Menu uploads are processed in memory. Students review extracted English text before saving it, and can record personal satisfaction or outside purchases without guessing campus totals. The engine uses regularised logistic regression for binary outcomes and regularised log-count regression for reviewed demand counts. The separate personal count benchmark requires at least six earlier observations across four dates; the additional models require at least ten across six dates and sufficient training examples. The UI displays a cold-start state when necessary. Training uses earlier dates only, with chronological holdouts, baseline comparisons and recorded model metrics. **The weekday demo chart and its synthetic counts are illustrative. No measured campus accuracy is claimed.**

### Swiggy MCP

The provider bridge is separate from local campus accounts. It requests advertised, validated read-only capabilities for address discovery, restaurant and menu search, cart/coupon lookup, order status and Dineout search. Actual tool availability depends on the authorised account and service.

| Mode | Behaviour |
| --- | --- |
| Demo | Local sample catalogue and simulated journeys, without provider authentication. |
| Live | Read-only Swiggy results, with errors or unavailable data shown explicitly. |
| Hybrid | Clearly separated provider and demonstration results. |

Use **Connect Food** or **Connect Dineout** on `http://localhost:3100`, complete sign-in privately and select a saved address or confirmed location. Do not capture account details in the competition video. MCP sessions and tokens remain in memory; the application never places real orders or modifies the provider cart. OAuth initiation and fixture-backed reads were exercised in development. Authenticated upstream reads remain unverified. Consult [MCP diagnostics](docs/MCP_DIAGNOSTICS.md) for empty results.

## Run locally

### Prerequisites

- Git and access to this private repository
- Python 3.12 and Node.js 24 LTS with npm
- Tesseract OCR 5 with English (`eng`) language data for menu scanning (manual entry works without OCR)

No paid API key, external database or cloud service is required for Demo. Internet access is needed for installation, street tiles and optional live provider discovery.

### Windows (PowerShell)

```powershell
git clone https://github.com/Dhrupad-05/Swiggy-builder.git
Set-Location Swiggy-builder

py -3.12 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r requirements.txt
npm.cmd ci
.\.venv\Scripts\python.exe server.py
```

Install Tesseract through a trusted Windows installer and include its English language data. The default `C:\Program Files\Tesseract-OCR\tesseract.exe` location is detected automatically. For a different installation, set `$env:TESSERACT_CMD` to the executable's full path before launch.

### Linux / macOS

Install Tesseract and English language data using the operating system's package manager, then run:

```bash
git clone https://github.com/Dhrupad-05/Swiggy-builder.git
cd Swiggy-builder

python3.12 -m venv .venv
source .venv/bin/activate
python -m pip install -r requirements.txt
npm ci
npm start
```

Open **[http://localhost:3100](http://localhost:3100)**. Stop the server with `Ctrl+C`. The first launch creates `.data/campus.sqlite`. Back up the stopped database before updates. Local accounts and data persist on that installation; independent installations do not synchronise. The server binds to loopback for the private prototype. No `.env` file or credentials are needed for Demo. Keep `.venv/`, local databases and any secrets out of Git.

To use a disposable database for a fresh demo, set `CAMPUS_DB=:memory:` in the process environment before launching. Set `PORT` if 3100 is occupied (use the matching localhost origin for OAuth). `npm start` also works on Windows when the Python virtual environment is active.

## Demo walkthrough

Suggested recording sequence for the prototype evaluation. Keep the daily-use journey central and use the other modules to demonstrate breadth.

1. **Campus Map:** search KP-7C, select the correct block, enable Streets and choose an H3 resolution. Show the distinction between a search pin and a delivery destination.
2. **Mess+:** choose the legacy KP 7 demo meal and compare Thursday dinner with Saturday lunch. Show the forecast, select a side or replacement and compare protein per ₹100. Open Support us to demonstrate real OCR or manual entry and reviewed feedback.
3. **BudgetLock:** search for pizza. At direct pickup with no coupon the ₹270 sample dish becomes ₹365. Set a ₹350 cap to exclude it; apply the demo coupon `CAMPUS20` to bring its price to ₹345.
4. **GateSync:** compare feasible and infeasible collection times, choose a shared slot and complete a simulated order and pickup. A real university gate is never opened by the app.
5. **Campus Catering:** specify event meal counts, budget and delivery deadline. Compare eligible kitchens, download a demo quote and show post-delivery ratings.
6. **Dineout:** check eligibility, simulate a merchant response and record the outcome. If authorised live discovery is available, show a Swiggy lookup separately and label it read-only.

### Test and quality checks

With the virtual environment active and dependencies installed, run:

```bash
npm test
npm run test:ui
npm run test:student
```

Browser tests require a local Chromium executable. The Linux default is `/usr/bin/chromium`. On Windows PowerShell, for example, activate the virtual environment or prepend its Scripts directory to `PATH`, and set:

```powershell
$env:Path = "$PWD\.venv\Scripts;$env:Path"
$env:CHROME = "C:\Program Files\Google\Chrome\Application\chrome.exe"
npm.cmd test
npm.cmd run test:ui
npm.cmd run test:student
```

The Python/Leaflet release passed 9 Python unit checks, 18 Node-based domain and HTTP tests, and guest and signed-in journeys at 1280 px and 390 px. Coverage includes real OCR on a generated image, account persistence, budget checks, temporal learning, campus selection, map toggles and simulated fulfilment. Browser provider fixtures do not establish live account access or real-world operational performance. The documentation refresh repeated all 27 automated checks successfully; a fresh browser rerun was blocked by the execution environment’s missing Chromium binary.

## Pilot and business impact

### Why Swiggy

Swiggy already connects food consumers, restaurants and delivery partners. Mess+ adds a recurring, campus-specific discovery signal; BudgetLock addresses price sensitivity; GateSync links the resulting demand to feasible collection. The commercial opportunity is incremental meal and side orders, repeat engagement and potentially more efficient fulfilment. Catering can add higher-value event orders, while clearer Dineout terms may improve offer completion. Each claim is a hypothesis to measure during a pilot.

### Two-week pilot proposal at KIIT

| Phase | Execution |
| --- | --- |
| Validate | Interview residents from participating blocks, collect meal preferences and baseline outside orders, and obtain campus and provider approvals. |
| Prepare | Select two hostel blocks, one authorised gate and two willing kitchens. Agree on capacity, pricing, cutoff, pickup process and exception handling. |
| Operate | Offer opt-in Mess+ sides and budget-aware shared pickup at Thursday lunch/dinner and Saturday lunch. Stagger activation across blocks and compare with baseline slots. |
| Evaluate | Review actual incremental orders, affordability, wait times, missed pickups, partner contribution and student feedback. Expand only after acceptable economics and reliable operations. |

| Metric | Measurement |
| --- | --- |
| Primary · incremental completed orders | Additional completed food orders per eligible resident per target meal, compared with baseline/comparison blocks. |
| Affordability | Final spend, checkout conversion within budget and side versus full replacement share. |
| Engagement | Opt-in adoption, repeat use and satisfaction. |
| Fulfilment | Rider waiting, missed pickup windows, cancellations and unsold portions. |
| Economics | Incremental contribution per slot after additional delivery, discounts, packaging, support, refunds and displaced existing contribution. |
| Adjacent use cases | Completed event orders, quote-to-book conversion and eligible offers honoured. |

Illustrative unit economics only: a ₹75 side at an assumed 18% commission provides ₹13.50 before fulfilment and other costs. At an assumed ₹60 trip cost, five such orders cover the trip component alone. The proposed field-test allowance is ₹2,220 (12 trips at ₹60, ₹500 signage and ₹1,000 contingency), excluding staff, food and additional trips. Actual merchant terms, operating costs, incentives and demand must be verified before spending; no budget or revenue uplift is approved or claimed.

Scaling requires campus-by-campus onboarding, sourced records, written gate policies, merchant agreements and independent operational validation. A larger deployment would also need production identity, secured hosting, moderation, durable backups, load-tested reservations and a spatial database strategy. See the [pilot plan](docs/PILOT.md) and [limitations](docs/LIMITATIONS.md).

### Submission alignment

| Business case (70%) | Where the evidence belongs in the five-slide deck |
| --- | --- |
| Slide 1 · Campus insight | Authentic primary research, target meal windows and observed student needs. |
| Slide 2 · Proposed solution | The integrated Mess+, BudgetLock and GateSync experience and the two adjacent use cases. |
| Slide 3 · User journey | Student discovery, reviewed menu, budget, pickup and value for restaurant/delivery partners. |
| Slide 4 · Business impact | Incremental orders, repeat use, inclusive spend and contribution assumptions with guardrails. |
| Slide 5 · Execution | Pilot design, cost, approvals, risks, measurement and scaling criteria. |

For prototype evaluation (30%), the walkthrough demonstrates problem-solution fit, the complete core journey, the available MCP discovery capabilities and functional feasibility. The README supports the deck and video; it does not replace mandatory campus validation or the video submission.

## Repository guide

- Product and engineering: [PRD](docs/PRD.md), [TRD](docs/TRD.md), [workflow](docs/WORKFLOW.md), [architecture](docs/ARCHITECTURE.md), [API](docs/API.md)
- Campus and models: [source register](docs/DATA_SOURCES.md), [geospatial design](docs/GEOSPATIAL.md), [H3 study](docs/H3_INDEXING.md), [ML specification](docs/ML_SPEC.md), [model evaluation](docs/MODEL_EVALUATION.md)
- Operations: [security](docs/SECURITY.md), [testing](docs/TESTING.md), [pilot](docs/PILOT.md), [limitations](docs/LIMITATIONS.md), [development checklist](TASKS.md)
- Contributor context: [engineering instructions](AGENTS.md), [autonomous development prompt](MASTER_PROMPT.md)

Several detailed technical documents describe earlier Node-based releases. For the current Python backend, use the startup commands and component paths in this README and the source code itself. The local operator CLI is `python -m backend.operator_cli` (see `--help`); run imports and role changes against a backed-up, stopped database.

## Data, privacy and attribution

- Directory sources: [KIIT Navigator](https://digital.kiit.ac.in/map/index.php?org=Hostels&search=) and the [source register](docs/DATA_SOURCES.md).
- Map data © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright), rendered with Leaflet. Standard tiles are subject to the [tile usage policy](https://operations.osmfoundation.org/policies/tiles/). Use the Streets toggle for a directory-only view.
- Food photography is illustrative; image references are in [photo-ids.txt](docs/photo-ids.txt). Sample nutrition, rates, timings, offers and reviews do not represent live restaurant commitments.
- Swiggy MCP capability references are recorded in [MCP.md](docs/MCP.md). Do not upload credentials, account information, personal addresses, private order data or identifying menu photographs. Keep competition materials private pending Swiggy approval.
