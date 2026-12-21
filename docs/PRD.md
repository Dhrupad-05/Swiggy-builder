# Product requirements
## Hypothesis
A KIIT resident reports unusual demand for outside food at Thursday lunch, Thursday dinner and Saturday lunch. Test whether students who keep part of their mess meal will pay for a side within budget and collect it on time. The observation is from one resident. No campus-wide order counts have been established.

## Acceptance criteria
| Module | Student or operator outcome | Evidence in the demo |
|---|---|---|
| 0 Food | Search kitchens and dishes, filter vegetarian items, change quantity, see costs, simulate checkout | Confirm switching kitchens. Inspect dish charges, sort and persist recent orders and status |
| 1 Mess+ | Pick a hostel and meal, edit the menu, vote, choose a side or replacement and compare protein value | Slot forecast, peak suggestion, reversible observations and rolling forecast comparison, sample protein and cost |
| 2 GateSync | Identify feasible pickup and when to leave | Deny unsafe times, exhausted per-window slots and unauthorised hub use. Simulate collection by code |
| 3 BudgetLock | Stay under a chosen final total | Reprice on changes and block over-limit checkout. Show feasible cart replacements and coupon effect |
| 4 Catering | Request a bulk quote within capacity and budget | Diet counts, deadline, backup, downloadable demo quote and seven post-delivery scores |
| 5 Dineout | Understand conditions and confirm acceptance | Separate eligibility from merchant reply and simulated redemption feedback. Bind replies to unchanged terms and allow a single report per visit |

Primary metric is incremental completed food orders per eligible resident per target meal. Monitor contribution, missed pickups, cancellations, partner waiting and full-meal substitution. Expansion modules have separate metrics for completed event orders and honoured eligible offers.

## Boundaries
Food and dining only. The prototype does not confer university access, guarantee restaurant discounts, issue tax invoices or charge accounts. Ratings and nutrition are sample inputs. No automated diet or health claims. Full dispatch, restaurant inventory, signed passes, calibrated forecasts and production ordering need partner systems and approval.

## Contribution and account requirements
Keep guest demo access. Let signed-in students submit one meal photo, review extracted English text, edit it and save without a count. Store the reviewed text only. Make sharing explicit. Another signed-in student on the same server may review a copy without receiving contributor metadata or labels. Keep count observations account-specific. Show the cold-start state until enough dated examples exist. Compare prediction error with a historical benchmark and label the source of each estimate.

## Location release
A student in a lecture can look up nearby places without changing hostel delivery. The experience must flag ambiguous blocks, distinguish a saved search address from a delivery destination, show live listings in Food or Dineout, and keep demonstration checkout separate. Measure corrected block selections, discovery success by source, skipped meals, paid sides and missed pickup windows. Support Us collects voluntary feedback without requiring order counts. Campus operators review missing places and approved paths separately.
