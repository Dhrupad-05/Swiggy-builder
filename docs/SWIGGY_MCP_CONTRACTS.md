# Swiggy MCP contracts

Checked against `https://mcp.swiggy.com/builders/docs/` on 22 December 2026 (Food reference, read-tool-results, order-food recipe, get_payment_options).

Transport: `POST https://mcp.swiggy.com/food`, JSON-RPC over Streamable HTTP, `MCP-Protocol-Version: 2025-06-18`. OAuth uses dynamic client registration, PKCE S256, callback `APP_ORIGIN/api/callback`, token in an encrypted HttpOnly cookie. The adapter accepts JSON or SSE responses and reads `structuredContent` first; `content` is used only as a fallback envelope, never parsed as structured commerce data.

## Capability matrix (used by this app)

| Tool | Auth | Input used | Response fields used | Side effects | Retry |
| --- | --- | --- | --- | --- | --- |
| `get_addresses` | Yes | `page` | `addresses[].id,addressLine,addressTag,addressCategory`, `pagination.hasMore` | Read-only | Bounded backoff |
| `search_restaurants` | Yes | `query`, `addressId` or `latitude/longitude`, `offset` | `restaurants[]` with `id,name,availabilityStatus,distanceKm,...`, `hasMore,nextOffset` | Read-only | Bounded backoff |
| `get_restaurant_menu` | Yes | `restaurantId`, `addressId`, `page`, `pageSize` (max 8) | `restaurant`, `categories[].items/subcategories[].items`, `hasMore` | Read-only | Bounded backoff |
| `get_food_cart` | Yes | `addressId`, `restaurantName` | `data.addressId`, `data.data.{restaurant,items,pricing,cart_id}`, `availablePaymentMethods` | Read-only | Bounded backoff |
| `get_payment_options` | Yes | `addressId` | `cod{available,id,displayName}`, `allMethods[]`, `addressId` (echo) | Read-only | Bounded backoff |
| `update_food_cart` | Yes | `restaurantId`, `addressId`, `restaurantName`, `cartItems[{menu_item_id,quantity}]` | `modifier_issue`, status fields | Mutates shared cart; different restaurant replaces the whole cart | Never retried |
| `flush_food_cart` | Yes | `{}` | `success,statusCode,statusMessage` | Clears shared cart | Never retried |
| `place_food_order` | Yes | `addressId`, `paymentMethod` (COD method id returned by Swiggy, e.g. `Cash`) | `orderId`, `status`, `normalizedStatus`, pending-payment fields | Places a real order, non-idempotent | Never retried |
| `get_food_orders` | Yes | `addressId`, `orderCount`, `activeOnly` | `orders[].orderId,restaurantId,restaurantName,orderTotal,orderStatus,orderedTime` | Read-only | Bounded backoff |
| `get_food_delivery_status` | Yes | `orderId` | `orderId,statusText,etaText,cancelled,delivered,disabled,pollIntervalSec` | Read-only | Bounded backoff; stops at terminal state |
| `search_menu` | Yes | query, saved address, optional vegetarian filter, offset or restaurant context | items with menu and restaurant IDs, stock, price, variants and add-ons | Read-only | Bounded backoff |
| `fetch_food_coupons` | Yes | restaurantId, addressId | coupon_sections, applicable codes and terms | Read-only | Bounded backoff |
| `apply_food_coupon` | Yes | couponCode, addressId, optional cartId | Re-read live cart and payment methods | Changes the shared cart | Never retried |
| `search_restaurants_dineout` | Yes | query, latitude, longitude | restaurants, offers, costForTwo | Read-only at /dineout with separate initialization and cooldown | Bounded backoff |

Unused tools (`create_address`, `delete_address`, UPI/`check_payment_status`/`confirm_order`, `track_food_order`, `report_error`) are not called. Addresses are never created or deleted by the app. UPI and Swiggy Money are not enabled.

## Verified contract notes

- `get_food_cart`: the cart payload sits under `data.data`; `addressId`, `availablePaymentMethods` and `paymentOptions` are siblings. The adapter traverses up to five wrapper levels and rejects conflicting address IDs across layers.
- `update_food_cart`: changing `restaurantId` replaces the whole cart and does not report removed items. Therefore any replacement requires explicit host consent bound to the inspected cart fingerprint and a fresh cart read immediately before `flush_food_cart`. Same-restaurant updates with the same items are used for address re-binding without clearing.
- `get_payment_options.addressId` is documented as an echo of the requested `addressId`. It is therefore never accepted as independent proof of cart address. Only `get_food_cart`'s returned `addressId` verifies the bill destination.
- Payment selection: only a cash/COD method actually offered by the provider is used. `cod.available === false` disables COD even if `allMethods` lists Cash. No fallback method is invented.
- ₹1,000 cart cap: bill validation rejects totals above 100000 paise (₹1,000) and amounts below 1 paise.
- `place_food_order`: only `normalizedStatus === "success"`, a non-empty `orderId` and `status !== "PENDING_PAYMENT"` become `placed`. Anything else after submission becomes `uncertain` and is reconciled via `get_food_orders` with explicit host confirmation.
- `get_food_delivery_status`: polling waits at least the returned `pollIntervalSec` (minimum 10 s) and stops on `delivered`, `cancelled` or `disabled`.
- Session: one MCP initialize handshake per signed-in token, remembered in process memory and never shared across users. 401 maps to reconnect.

## Error classification

| Case | Handling |
| --- | --- |
| HTTP 401 | `SWIGGY_RECONNECT_REQUIRED` (401 to client) |
| HTTP 429 | `PROVIDER_RATE_LIMITED`, honours `Retry-After`; pauses calls for the supplied delay or 60 seconds, with no automatic replay |
| JSON-RPC `-32000` | Explicit limit or retry interval pauses requests. A generic busy response gives `PROVIDER_UNAVAILABLE` without a quota countdown. |
| Timeout/abort | `PROVIDER_TIMEOUT`, no automatic retry |
| Other non-2xx | `PROVIDER_UNAVAILABLE`, one retry for transient read failures only |
| Invalid JSON | `INVALID_RESPONSE` |
| MCP `isError` / `success:false` / JSON-RPC error | Surfaced as an application `Issue` with the provider message (truncated) |
| Cart conflict | `CART_CONFLICT` with `kind`, `preview`, `fingerprint`, `canSyncAddress` |

No tokens, addresses or credentials are logged.
