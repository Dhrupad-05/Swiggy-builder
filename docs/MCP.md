# Read-only Swiggy MCP
Start the app at http://localhost:3100. Open Swiggy MCP and select Food or Dineout. Complete Swiggy's sign-in in your browser. Never send an OTP or token to a teammate or coding agent. The client uses dynamic registration, OAuth state and PKCE via the official MCP SDK. The return URL is http://localhost:3100/api/callback at the default port. Opening the server via a numeric IP supports demo mode only.

For Food, search restaurants near the sample KIIT coordinates, or open My addresses privately and enter a saved address ID to search dishes or read the existing cart. Mess+ preselects a dish search via Find on Swiggy. The live dialog displays raw responses. Only explicit rupee-denominated to_pay values are compared automatically with the budget. Never infer paise from an opaque number. For Dineout, disconnect and reconnect to the Dineout service to search venues. Listing data cannot verify merchant acceptance.

## HTTP surface
- GET /api/connect with optional channel=dineout starts a new 30-minute session. GET /api/callback validates state and exchanges the code. GET /api/status returns the connected channel. GET /api/disconnect drops the in-memory session.
- POST /api/read accepts same-origin JSON fields op, q and addressId. The only mapped tools are get_addresses, search_restaurants, search_menu, get_food_cart and search_restaurants_dineout. Requests are capped at 2048 characters. Unknown operations fail closed. No cart mutations, placements or reservations.
- Expect 401 before connection, 403 for invalid origin or service access, and 502 for upstream lookup failure. If the login link fails, use demo mode and check localhost, internet access, SDK version, OAuth policy and redirect eligibility. Do not weaken certificate verification.

Sessions are single-machine and memory-only. Close the dialog to remove the visible data and disconnect before screen sharing. Restart the server to discard sessions. Do not expose this server publicly. Local disconnect does not revoke the upstream grant.

## Verification
The unauthenticated Food endpoint required authentication. The local connect route completed discovery and reached the Swiggy authorization redirect. User sign-in, authenticated calls and account-specific schema compatibility are unverified. Adapter tests use a fake tool client. See [Swiggy Builders Club](https://mcp.swiggy.com/builders/docs/) for current external contracts.
