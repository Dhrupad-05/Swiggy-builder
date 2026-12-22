# Local contracts

Use [backend](BACKEND.md) for the original campus routes. Same-origin JSON writes require the student cookie and the UI sends X-Campus-User. A 400 indicates malformed input, 401 missing session, 403 origin or role, 409 stale state or capacity and 429 a rate limit.

| Route | Additional behaviour |
| --- | --- |
| GET /campus/directory | Directory places with IDs, aliases, source metadata, geometry and configured policy |
| GET /campus/density | Current Indian calendar month, cell and voluntary purchases after suppression |
| GET /campus/me | Includes role, selected hostel, approved menus and booked slot totals for an account |
| POST /campus/preference | Supply hostel ID. Unambiguous historical names also resolve |
| POST /campus/feedback | hostel, ISO date, meal, binary satisfied, ate, side, purchase, swiggy, visit, quality 1–5, spend band or empty string and consent boolean |
| POST /campus/versions | Latest 30 replaced menu texts for this user |
| POST /campus/forecast | Menu fields with optional pickup and restaurant IDs. Earlier rows only |
| POST /campus/manage | op request, review, close, import, policy, observation or approve. Server derives role and campus |
| POST /campus/order | Optional pickupId requires shared mode and rechecks the configured policy inside the transaction |

Check [MCP](MCP.md) for the isolated provider routes. No public interface accepts a role assignment.
