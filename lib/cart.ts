import { createHash } from "node:crypto";
import { Issue } from "./model";

export function emptyMessage(value: unknown) {
  return (
    typeof value === "string" &&
    /^(?:(?:your|the) )?(?:(?:swiggy|food|delivery) )*cart (?:is |is currently |is now )?empty(?:[.!] add items to (?:get started|your cart|continue))?[.!]?$|^(?:empty(?: food)?(?: cart)?|no items in (?:your |the )?cart|cart not found)[.!]?$/i.test(
      value.trim().replace(/[\s_-]+/g, " "),
    )
  );
}
export function cartState(cart: any): "populated" | "empty" | "unknown" {
  if (!cart || typeof cart !== "object") return "unknown";
  const { items, pricing } = cart;
  if (Array.isArray(items) && items.length) return "populated";
  if (items != null && !Array.isArray(items)) return "unknown";
  if (cart.is_empty === false || cart.isEmpty === false) return "unknown";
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
    [items, cart.cartItems, cart.cart_items, cart.lineItems].some(
      Array.isArray,
    ) ||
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
// A delivery ID or payment echo alone says nothing about cart contents.
export function cartStatus(response: any) {
  return cartState(response?.data);
}
export function canCheckEmpty(c: any) {
  return (
    cartState(c) === "unknown" &&
    c.isEmpty !== false &&
    c.is_empty !== false &&
    [c.items, c.cartItems, c.cart_items, c.lineItems].every(
      (x) => x == null || (Array.isArray(x) && !x.length),
    ) &&
    [
      c.item_count,
      c.itemCount,
      c.total_items,
      c.pricing?.to_pay,
      c.pricing?.toPay,
      c.pricing?.item_total,
    ].every((x) => x == null || Number(x) === 0)
  );
}
// Compare canonical selections: item IDs, quantities, stock and customizations.
// Display names and presentation fields can change without changing the order.
export function selectionsMatch(
  cart: any,
  expected: { menu_item_id: string; quantity: number }[],
) {
  const items = Array.isArray(cart?.items) ? cart.items : undefined;
  if (!items || items.length !== expected.length) return false;
  return expected.every((item) => {
    const rows = items.filter(
      (r: any) => r?.menu_item_id === item.menu_item_id,
    );
    if (rows.length !== 1) return false;
    const row = rows[0];
    return (
      Number(row.quantity) === item.quantity &&
      row.in_stock !== false &&
      !(Array.isArray(row.variants) && row.variants.length) &&
      !(Array.isArray(row.addons) && row.addons.length) &&
      Number.isFinite(Number(row.subtotal))
    );
  });
}
export type AddressCheck = {
  state: "match" | "different" | "unknown";
  label?: string;
  unmapped?: boolean;
};
// Keep the requested room address and the cart's returned address separate.
// An ID that is not in the saved list is "different and unmapped", not "unknown".
export function addressStatus(
  current: any,
  saved: { id: string; address: string }[],
  selected: string,
): AddressCheck {
  const id = current?.addressId;
  if (id == null || id === "") return { state: "unknown" };
  if (String(id) === String(selected)) return { state: "match" };
  const found = saved.find((a) => String(a.id) === String(id));
  return {
    state: "different",
    label: found?.address,
    unmapped: !found,
  };
}
// Return only display fields to the authenticated host. Never store these in the room.
export function cartPreview(
  current: any,
  saved: { id: string; address: string }[],
) {
  const c = current.data ?? {};
  const lines = [c.items, c.cartItems, c.cart_items, c.lineItems].find(
    (x) => Array.isArray(x) && x.length,
  );
  const address = saved.find(
    (a) => String(a.id) === String(current.addressId),
  )?.address;
  const returnedId = current.addressId;
  const addressUnknown = returnedId == null || returnedId === "";
  return {
    canCheckEmpty: canCheckEmpty(c),
    address: typeof address === "string" ? address : undefined,
    addressUnmapped: !addressUnknown && !address,
    addressUnknown,
    restaurant:
      typeof c.restaurant?.name === "string" ? c.restaurant.name : undefined,
    items: (lines || []).map((i: any) => {
      const name =
        typeof i?.name === "string" && i.name.trim() ? i.name : "Unnamed item";
      return /^[1-9]\d*$/.test(String(i?.quantity))
        ? i.quantity + " × " + name
        : name;
    }) as string[],
  };
}
export type ConflictKind = "address" | "items" | "unknown";
export class CartConflict extends Issue {
  constructor(
    message: string,
    readonly fingerprint: string,
    readonly preview: ReturnType<typeof cartPreview>,
    readonly kind: ConflictKind = "items",
    readonly canSyncAddress = false,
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
  const c = current.data ?? {};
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
        c.total_items,
        c.pricing?.toPay,
        c.pricing?.item_total,
        c.pricing?.to_pay,
        cartState(c),
      ]),
    )
    .digest("hex");
}
