import { createHash } from "node:crypto";
import { Issue } from "./model";

export function emptyMessage(value: unknown) {
  return (
    typeof value === "string" &&
    /^(?:(?:your|the) )?(?:(?:swiggy|food|delivery) )*cart (?:is |is currently )?empty[.!]?$|^(?:empty(?: food)?(?: cart)?|no items in (?:your |the )?cart|cart not found)[.!]?$/i.test(
      value.trim().replace(/[_-]+/g, " "),
    )
  );
}
export function cartState(cart: any): "populated" | "empty" | "unknown" {
  const { items, pricing } = cart;
  if (Array.isArray(items) && items.length) return "populated";
  if (items != null && !Array.isArray(items)) return "unknown";
  const counts = [cart.item_count, cart.itemCount, cart.total_items].filter(
    (x) => x != null,
  );
  const amounts = [pricing?.to_pay, pricing?.item_total, pricing?.toPay].filter(
    (x) => x != null,
  );
  if ([...counts, ...amounts].some((n) => !/^(0+)(\.0+)?$/.test(String(n))))
    return "unknown";
  if (
    [cart.cartItems, cart.cart_items, cart.lineItems].some(
      (x) => x != null && (!Array.isArray(x) || x.length),
    )
  )
    return "unknown";
  if (
    Array.isArray(items) ||
    counts.length ||
    cart.is_empty === true ||
    cart.isEmpty === true ||
    [
      cart.result,
      cart.status,
      cart.message,
      cart.statusMessage,
      cart.code,
    ].some(emptyMessage)
  )
    return "empty";
  return "unknown";
}
export class CartConflict extends Issue {
  constructor(
    message: string,
    readonly fingerprint: string,
  ) {
    super(message);
  }
}
// Tie destructive consent to the host, room revision and cart just inspected.
// Exclude volatile ETA and payment offers, which can change on every read.
export function fingerprint(
  room: string,
  revision: number,
  host: string,
  current: any,
) {
  const c = current.data;
  return createHash("sha256")
    .update(
      JSON.stringify([
        room,
        revision,
        host,
        current.addressId,
        c.cart_id,
        c.restaurant?.id,
        c.items,
        c.cart_items,
        c.cartItems,
        c.lineItems,
        c.item_count,
        c.itemCount,
        c.pricing?.to_pay,
        cartState(c),
      ]),
    )
    .digest("hex");
}
