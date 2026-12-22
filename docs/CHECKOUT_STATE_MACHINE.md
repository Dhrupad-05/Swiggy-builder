# Checkout state machine

Server-authoritative phases stored in `CampusRoom.state.phase`:

`open -> review -> sending -> placed`
`open -> syncing -> review` (or back to previous phase on failure)
`review -> open` (unlock)
`sending -> uncertain -> placed` (explicit reconciliation)
`open/review -> syncing` (stale after 60 s can be retried by the host)

## Transitions

| Operation | Actor | Allowed phase | Guard |
| --- | --- | --- | --- |
| `join` / `change` / `more` | member / host | `open`, before `closes` | revision match (change), room not full, member only edits own lines |
| `delivery` | host | `open`, `review` | selected address exists and address text unchanged, restaurant open at new address, bill discarded |
| `review` | host | `open`, `review`, stale `syncing` | cart non-empty, saved address unchanged, `confirm: true` |
| `review` with `addressSync` | host | same | fingerprint matches inspected cart; only when items already match; no flush |
| `review` with `replace` | host | same | fingerprint matches inspected cart; fresh re-read matches fingerprint before `flush_food_cart` |
| `edit` | host | `review` | returns to `open`, clears bill |
| `place` | host | `review` | COD available, budget ok, saved address unchanged, fresh quote deep-equals stored bill, revision claim before call |
| `reconcile` | host | `sending`, `uncertain` | explicit `orderId` + `confirm: true`; order must be in recent history and match restaurant |
| `track` | host | `placed` | respects provider `pollIntervalSec`, stops at terminal state |
| `settle` | host | `placed` | member must exist in bill shares |

## Concurrency and fencing

- Every mutation is a compare-and-swap on `CampusRoom.revision` via `updateMany`.
- `review` claims the revision and writes `phase: "syncing"` before any external cart call. This blocks member edits (`phase` must be `open`) and competing host requests (revision mismatch). A later commit or rollback performs a second CAS on the claimed revision, so a request that lost its claim cannot overwrite newer state.
- `place` writes `attempt { id, at }` and `phase: "sending"` with a revision CAS before calling `place_food_order`. Only one request can pass.
- No database transaction is held open during Swiggy calls.
- The lock relies on room revisions and state, not on external provider locks. Changes made directly in the Swiggy app cannot be prevented and are detected by fresh reads.

## Verification before purchase

- Saved address must still exist in `get_addresses` with the same normalized address text.
- Fresh `get_food_cart` must return the selected `addressId` (payment-option echo is ignored as proof), the room restaurant, matching item IDs/quantities/subtotal, no variants/add-ons and no out-of-stock item.
- Fresh `get_payment_options` must not refer to a different address, and COD must be explicitly available.
- Fresh bill must deep-equal the stored bill, including every member share; otherwise confirmation is required again.

## Failure handling

- Clear succeeded, add failed: message says Swiggy may now have an empty cart; Campus lines are kept; room returns to editable phase.
- Add succeeded but cart read-back shows a different/missing address or different items: blocked with the provider message; no order placed; host can change address or replace.
- Submission timeout/error: phase becomes `uncertain`; no automatic retry. Host uses "Check Swiggy orders", then explicitly links the matching order.

## Known gaps

- Reconciliation is host-triggered while signed in; there is no background worker.
- Provider account binding is the encrypted browser cookie, not a separate account ID lock in the database.
- UPI pending payment states are not implemented; only COD is supported.
