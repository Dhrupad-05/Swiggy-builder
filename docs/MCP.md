# Read-only discovery

Open http://localhost:3100 and use Connect Food or Connect Dineout. Complete sign-in yourself. The callback is /api/callback. Numeric loopback is for the demo. This connection is separate from ChatGPT and the campus account. Only one service is active at once.

The SDK handles dynamic registration and OAuth with PKCE. State is rotated on callback. Sessions expire after 30 minutes in memory. Near expiry the bridge asks the SDK to refresh if possible. Reconnect after server restart or expiration. Local disconnect does not revoke the upstream grant.

GET /api/connect accepts channel=dineout or defaults to food. GET /api/status returns the channel. GET /api/disconnect clears the session. POST /api/read accepts a JSON operation and validated arguments. Tool discovery checks the advertised input schema before invoking any allowlisted read.

| op | Tool | Inputs |
|---|---|---|
| addresses | get_addresses | page |
| food, menu | search_restaurants, search_menu | q and addressId or latitude/longitude, optional offset |
| restaurant | get_restaurant_menu | restaurantId and location, page |
| cart | get_food_cart | addressId |
| coupons | fetch_food_coupons | addressId and restaurantId |
| track | track_food_order | active orders |
| status | get_food_delivery_status | orderId |
| dineout | search_restaurants_dineout | q, latitude and longitude |

The primary page offers live discovery and an explicit Hybrid view. Demo checkout is isolated. Projected fields include provider identifiers, names, safe images, availability, category and offer text, explicit prices and units when supplied. Missing units remain unknown. Numeric prices are never silently divided by 100. No actual placement, reservation, coupon application, payment or cart change is supported.

See the [official Food](https://mcp.swiggy.com/builders/docs/reference/food/) and [Dineout](https://mcp.swiggy.com/builders/docs/reference/dineout/) references. Runtime schemas, environment and account coverage can vary.
