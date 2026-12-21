# Full-stack audit · KIIT pilot

## Scope and baseline
Reviewed private main at 8cfabf8, the tracked application, server, MCP adapter, sample assets and data, dependency manifest and lock, tests and operating documents. Local and remote Git histories use separate commit identifiers. The baseline content tree was b5b8792a99438849af4d6d7c313718946c4b15c4. Changes are delivered through the GitHub connector with matching tree hashes.

| Finding in the previous version | Consequence | Current control and remaining scope |
|---|---|---|
| The actual UI was browser JavaScript. Node served assets and proxied read-only MCP. | No durable student identity. Clearing browser data lost state. | Campus accounts, SQLite sessions and owned records. Guest mode remains browser-local. |
| OAuth authenticated Swiggy access only. | An MCP connection could be mistaken for a student login. | Separate account flow and path-scoped cookies. Switching accounts clears the local MCP cookie. |
| Browser calculated charges, slots and statuses alone. | A submitted total or status could not serve as a reliable server record. | Signed-in orders reprice from the catalogue, validate budget, kitchen, slot and pickup transitions. Request keys prevent repeated writes on retries. |
| Forecast blended illustrative counts with a mean. | No model learned menu effects. | Preserve the labelled demo benchmark and fit a separate regularized regression from dated observations. No field accuracy claim. |
| Manual menu edits only. | Students had to transcribe everything. | Local OCR, review, correction, opt-in sharing, delete and model feedback. |
| Bulk requests, reviews and deal outcomes lived on one device. | No account continuity. | Stored event stages, reviews and eligible reported redemptions. Merchant response and monetary values are simulated. |
| Mobile controls could shrink or wrap. | Important actions were hard to find. | Two-row navigation, quick actions, responsive contribution form, desktop and narrow-screen browser checks. |
| No upload or persistence tests. | Passing demo tests alone gave little backend evidence. | Actual HTTP, temporary SQLite restart, generated image recognition, account isolation, training and authenticated browser tests. |

## Remaining risks before broader deployment
This build is a private local pilot, not a production commerce service. Do not enable public access. The server binds to loopback. Other students can use separate accounts on this instance. Different laptops running separate databases do not sync. An approved multi-user deployment needs TLS, secure cookies, trusted origin configuration, verified campus affiliation, password recovery, account deletion, moderation, privacy/retention policy, backups, resource limits and deployment review. The username is self-selected. Never reuse a campus or Swiggy password.

The simulated university desk, pass, clock, capacity and restaurant responses are user-controlled scenarios. They must never grant access or redeem money. Capacity is per account and simulated weekday window. Active views use the latest 500 records per type and display six recent orders. Concurrent tabs can overwrite cart changes. Limit the current build to one active client per account.

English OCR can misread glare, handwriting and tables. A contributed menu is unverified. No real campus dataset, permissions, restaurant nutrition, offer acceptance or transaction is asserted. Database operators can read saved text and counts. The shared feed hides account names but free text can identify people. Never upload personal information. Previously copied contributions remain separate entries after deletion.

## Verification boundary
The production npm audit returned zero known vulnerabilities at audit time. This is a registry result, not a penetration test. Testing uses isolated temporary accounts and scripted data. No live credentials were handled. No orders or messages were sent.

## Follow-up audit of 51abbac
The fixed coordinates, three-hostel validation, static-only homepage and lossy MCP adapter were confirmed. The location release adds transient provider discovery, stable IDs, optional tiles, indexed points, scoped review and configured reservations. Earlier prototype limitations above describe the prior baseline. Current limits are tracked in LIMITATIONS.md.
