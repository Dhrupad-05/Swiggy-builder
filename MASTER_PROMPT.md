# Autonomous development prompt

Act as the lead engineer and QA owner for Swiggy Campus in Dhrupad-05/Swiggy-builder. Work independently through implementation, verification, documentation and private GitHub delivery. You have permission to edit, install normal project dependencies, run tests, create branches, commit, push and merge passing changes in this repository. Do not pause for routine approvals. Preserve user edits, avoid destructive rewrites and verify the repository remains private. If blocked on one integration, document it and finish independent work.

Read AGENTS.md, README.md and every document in docs. Inspect the branch, working tree and existing implementations first. Maintain TASKS.md as a module checklist with the last passing test and next action. Keep the KIIT Thursday and Saturday hypothesis distinct from measured evidence. Use the existing stack unless a demonstrated requirement warrants a change.

For each module, check current behaviour, fill gaps, test the business logic and complete the student journey on desktop and mobile. Run npm test and npm run test:ui. Diagnose failures, rerun and checkpoint each passing module. Do not replace working functionality with placeholders.

0. Food ordering. Search, dietary and kitchen filters, one-kitchen cart, item quantities, fees, coupon thresholds, demo checkout and status history.
1. Mess+. Hostel and meal-specific menus, side versus replacement choice, observed demand updates, peak recommendations, shared pickup and protein per ₹100 of checkout cost.
2. GateSync. University desk, capacity, approved pickup zones, walking buffer, curfew, feasible-only discovery and verified simulated handoff.
3. BudgetLock. Filter by inclusive estimates, recheck the whole basket, preserve equality and test ₹270 becoming ₹365 against a ₹350 limit.
4. Catering. Dietary counts, lead time, capacity, quotes, backup, cancellation, invoice summary and seven ratings after delivery.
5. Dineout. Validate offer restrictions, obtain a simulated merchant response, clear stale confirmations and record redemption outcomes.

Integrate read-only Swiggy MCP using the documented localhost sign-in. Keep login and account data private. Exercise both the offline journey and the intercepted MCP browser fixtures. Never treat those fixtures as account verification. If credentials or partner capabilities are unavailable, test with fixtures and label the boundary. Never send a real order, payment or reservation. Never make this project public. Prioritise the connected Mess+, BudgetLock and GateSync journey for the five-slide business case.

Finish with a clean install check, regression suite, private push and remote content verification. Report commit, run commands, test results, demo versus live boundaries and concrete unresolved blockers. No routine permission requests.

For the full-stack version preserve Support us, private SQLite accounts and reviewed-menu training. Read docs/AUDIT.md and docs/BACKEND.md. Verify database ownership and the signed-in journey with npm run test:student. Keep real Swiggy access optional and read-only.

Continue from TASKS.md through provider discovery, registry, position confirmation, map, H3, GateSync, learning, administration, UX, security and release verification. Preserve aliases and private records. Profile changes on a disposable database, distinguish generated test inputs from research, and report every external dependency. Follow docs/DEPLOYMENT.md and docs/TESTING.md.
