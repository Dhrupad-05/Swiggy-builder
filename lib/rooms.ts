import {
  CartConflict,
  addressStatus,
  cartPreview,
  canCheckEmpty,
  cartStatus,
  fingerprint,
  selectionsMatch,
  type ConflictKind,
} from "./cart";
import { hostelKey, metres } from "./location";

import { type CampusRoom } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Issue, check, price, quantities, type State } from "./model";
import { ProviderError, dishes, session, foodCart } from "./swiggy";
import { isDeepStrictEqual } from "node:util";
import { prisma } from "./db";
const db = prisma.campusRoom;
function standardDish(d: any) {
  return (
    d?.restaurant_id &&
    d.restaurant_name &&
    d.menu_item_id &&
    d.name &&
    d.inStock === 1 &&
    Number.isFinite(d.price) &&
    d.price > 0 &&
    !d.hasVariants &&
    !d.variantsV2?.length &&
    !d.variations?.length &&
    !d.addons?.some?.((a: any) => a.minAddons > 0)
  );
}
const pinSchema = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
function matches(s: State, b: any) {
  return (
    s.mode === "hostel" &&
    s.hostelKey === hostelKey(name.parse(b.hostel)) &&
    s.pin &&
    metres(s.pin, pinSchema.parse(b.pin)) <= 750
  );
}
const id = z.string().trim().min(1).max(160);
const name = z.string().trim().min(1).max(38);
function addressLine(value: string) {
  return value
    .normalize("NFC")
    .toLowerCase()
    .replace(/\s*,\s*/g, ",")
    .replace(/\s+/g, " ")
    .trim();
}
const conflict = "Your group updated the cart. Refresh before trying again.";
function view(row: CampusRoom, u: string) {
  const { addressId, address, order, ...s } = row.state as unknown as State,
    host = row.owner === u;
  return {
    ...s,
    host,
    reviewOnly: process.env.SWIGGY_REVIEW_ONLY === "true",
    order: host ? order : undefined,
    address: host ? address : "",
    id: row.id,
    invite: host && s.mode !== "solo" ? row.invite : undefined,
    closes: row.closes,
    revision: row.revision,
  };
}
export async function run(u: string, b: any, call: ReturnType<typeof session>) {
  const op = b.op;
  async function addresses() {
    const rows = [];
    for (let page = 1; page <= 10; page++) {
      const a = await call("get_addresses", { page });
      check(
        a && Array.isArray(a.addresses),
        "Swiggy returned an unreadable address list. Try again.",
      );
      rows.push(...a.addresses);
      if (!a.pagination?.hasMore) break;
    }
    return rows.flatMap((d: any) => {
      if (!d || d.id == null) return [];
      if (typeof d.id !== "string" && !Number.isSafeInteger(d.id)) return [];
      if (typeof d.addressLine !== "string" || !d.addressLine.trim()) return [];
      return [
        {
          id: String(d.id),
          address: d.addressLine,
          tag: d.addressTag || d.addressCategory,
        },
      ];
    });
  }
  if (op === "addresses") return addresses();
  if (op === "dishes") {
    const query = id.parse(b.query),
      addressId = id.parse(b.addressId);
    const r = await call("search_menu", {
      query,
      addressId,
      vegFilter: b.veg ? 1 : 0,
      offset: z.number().int().nonnegative().default(0).parse(b.offset),
    });
    check(
      Array.isArray(r?.items),
      "No readable dish results. Try another search.",
    );
    return {
      items: r.items
        .filter((d: any) => standardDish(d) && (!b.veg || d.isVeg === true))
        .map((d: any) => ({
          id: String(d.menu_item_id),
          restaurant: String(d.restaurant_id),
          kitchen: String(d.restaurant_name),
          name: String(d.name),
          price: Math.round(d.price * 100),
          veg: d.isVeg === true,
          image: d.imageUrl,
        })),
      next: r.hasMore ? r.nextOffset : null,
    };
  }
  if (op === "search" || op === "nearby") {
    const location = b.pin
      ? pinSchema.parse(b.pin)
      : { addressId: id.parse(b.addressId) };
    const offset = z.number().int().nonnegative().default(0).parse(b.offset);
    const find = async (query: string) => {
      const page = await call("search_restaurants", {
        ...location,
        query,
        offset,
      });
      check(
        page && Array.isArray(page.restaurants),
        "Swiggy returned unreadable search results. Try again.",
      );
      return page;
    };
    // Fetch one cuisine per interaction. Other categories load on demand.
    const pages =
      op === "nearby"
        ? [await find("North Indian")]
        : [await find(id.parse(b.query))];
    const unique = new Map<string, any>();
    for (const page of pages)
      for (const k of page.restaurants ?? []) {
        if (k?.id && k.availabilityStatus === "OPEN") unique.set(k.id, k);
      }
    const results = [...unique.values()];
    if (op === "nearby")
      results.sort(
        (a, b) => (a.distanceKm ?? Infinity) - (b.distanceKm ?? Infinity),
      );
    return {
      results,
      next:
        op === "search" && pages[0].hasMore && pages[0].nextOffset != null
          ? Number(pages[0].nextOffset)
          : null,
    };
  }
  if (op === "board") {
    const key = hostelKey(name.parse(b.hostel));
    check(key.length >= 2, "Enter a hostel name.");
    const pin = pinSchema.parse(b.pin);
    const rows = await db.findMany({
      where: {
        closes: { gt: new Date() },
        state: { path: ["hostelKey"], equals: key },
      },
      orderBy: { closes: "asc" },
      take: 80,
    });
    return rows.flatMap((r) => {
      const s = r.state as unknown as State;
      if (
        !matches(s, b) ||
        s.phase !== "open" ||
        r.members.length >= 20 ||
        r.members.includes(u)
      )
        return [];
      return [
        {
          id: r.id,
          kitchen: s.kitchen,
          restaurant: s.restaurant,
          label: s.label,
          count: r.members.length,
          closes: r.closes,
          distance: Math.round(metres(pin, s.pin!) / 50) * 50,
        },
      ];
    });
  }
  if (op === "orders") {
    const history = await call("get_food_orders", {
      addressId: id.parse(b.addressId),
      orderCount: 5,
    });
    check(
      history && Array.isArray(history.orders),
      "Swiggy returned unreadable order history. Try again.",
    );
    return history.orders.map((o: any) => ({
      id: o.orderId,
      name: o.restaurantName,
      status: o.orderDeliveryStatus || o.orderStatus,
      total: o.orderTotal,
      time: o.orderedTime,
    }));
  }
  if (op === "list") {
    const rows = await db.findMany({
      where: { members: { has: u } },
      orderBy: { updated: "desc" },
      take: 30,
    });
    return rows.map((r) => {
      const s = view(r, u);
      return {
        id: r.id,
        label: s.label,
        phase: s.phase,
        kitchen: s.kitchen,
        closes: s.closes,
        count: r.members.length,
      };
    });
  }
  if (op === "create") {
    const { label, nick, addressId, restaurant, minutes, limit, mode, pin } = z
      .object({
        mode: z.enum(["solo", "invite", "hostel"]).default("invite"),
        pin: pinSchema.optional(),
        label: name,
        nick: name,
        addressId: id,
        restaurant: id,
        minutes: z.number().int().min(1).max(60),
        limit: z.number().int().min(0).max(100000),
      })
      .parse(b);
    const address = (await addresses()).find(
      (a: any) => a.id === addressId,
    )?.address;
    check(address, "Choose a saved address.");
    const m = await call("get_restaurant_menu", {
      addressId,
      page: 1,
      restaurantId: restaurant,
      pageSize: 8,
    });
    check(
      m?.restaurant?.id === restaurant && m.restaurant.isOpen !== false,
      "This kitchen is unavailable.",
    );
    const menu = dishes(m);
    if (b.focus) {
      const focus = z.object({ id, name: id }).parse(b.focus);
      if (!menu.some((d) => d.id === focus.id)) {
        const lookup = await call("search_menu", {
          addressId,
          query: focus.name,
          restaurantIdOfAddedItem: restaurant,
        });
        const d = lookup?.items?.find(
          (x: any) =>
            String(x.restaurant_id) === restaurant &&
            String(x.menu_item_id) === focus.id,
        );
        check(
          standardDish(d),
          "Dish unavailable at this delivery address. Search again.",
        );
        menu.unshift({
          id: focus.id,
          name: String(d.name),
          price: Math.round(d.price * 100),
          section: "Your search",
          available: true,
          veg: d.isVeg,
          image: d.imageUrl,
        });
      } else
        menu.sort(
          (a, c) => Number(c.id === focus.id) - Number(a.id === focus.id),
        );
    }
    if (mode === "hostel")
      check(
        pin && hostelKey(label).length >= 2,
        "Choose a hostel and pin the shared pickup point.",
      );
    const state: State = {
      mode,
      ...(mode === "hostel" ? { hostelKey: hostelKey(label), pin } : {}),
      label,
      address,
      addressId,
      restaurant,
      kitchen: m.restaurant.name,
      people: { [u]: nick },
      menu,
      next: m.hasMore ? 2 : null,
      phase: "open",
      lines: [],
      limit,
    };
    return view(
      await db.create({
        data: {
          owner: u,
          members: [u],
          invite: randomBytes(10).toString("hex"),
          closes: new Date(
            Date.now() + (mode === "solo" ? 1440 : minutes) * 60000,
          ),
          state,
        },
      }),
      u,
    );
  }
  let row = await db.findUnique({
    where:
      op === "join" && !b.board
        ? {
            invite: z
              .string()
              .regex(/^[a-f0-9]{20}$/)
              .parse(b.invite),
          }
        : { id: id.parse(b.id) },
  });
  check(
    row && (op === "join" || row.members.includes(u)),
    "Room unavailable. Check your invite.",
  );
  const s = row.state as unknown as State,
    host = row.owner === u;
  if (op === "join" && !row.members.includes(u)) {
    check(
      s.mode !== "solo" && (!b.board || matches(s, b)),
      "Room unavailable. Check your hostel and pickup point.",
    );
  }
  async function commit(open = false) {
    const update = await db.updateMany({
      where: {
        id: row!.id,
        revision: row!.revision,
        ...(open ? { closes: { gt: new Date() } } : {}),
      },
      data: {
        revision: { increment: 1 },
        state: s,
        members: Object.keys(s.people),
      },
    });
    check(update.count === 1, conflict);
    row = { ...row!, state: s, revision: row!.revision + 1 };
    return view(row, u);
  }
  if (op === "room" || (op === "join" && row.members.includes(u)))
    return view(row, u);
  if (op === "join" || op === "change" || op === "more") {
    check(
      s.phase === "open" && row.closes.getTime() > Date.now(),
      "This cart is closed for edits.",
    );
    if (op === "join") {
      check(row.members.length < 20, "Room is full.");
      const nick = name.parse(b.nick);
      check(
        !Object.values(s.people).some(
          (n) => n.toLowerCase() === nick.toLowerCase(),
        ),
        "Choose a different display name.",
      );
      s.people[u] = nick;
    } else if (op === "change") {
      check(row.revision === b.revision, conflict);
      const item = s.menu.find((d) => d.id === b.item);
      check(item?.available, "Item unavailable.");
      const qty = z.number().int().min(0).max(15).parse(b.qty);
      s.lines = s.lines.filter((l) => l.id !== item.id || l.user !== u);
      if (qty) s.lines.push({ id: item.id, user: u, qty });
    } else {
      check(host && s.next, "Only the host can load more categories.");
      const m = await call("get_restaurant_menu", {
        restaurantId: s.restaurant,
        addressId: s.addressId,
        page: s.next,
        pageSize: 8,
      });
      s.menu.push(
        ...dishes(m).filter((d) => !s.menu.some((i) => i.id === d.id)),
      );
      s.next = m.hasMore ? s.next + 1 : null;
    }
    return commit(true);
  }
  check(host, "Only the host can do that.");
  check(row.revision === b.revision, conflict);
  const { addressId, restaurant: restaurantId, kitchen: restaurantName } = s;
  const staleSync =
    s.phase === "syncing" && Date.now() - row.updated.getTime() > 60000;
  const cart = async () =>
    foodCart(await call("get_food_cart", { addressId, restaurantName }));
  async function checkSavedAddress() {
    const saved = await addresses();
    const current = saved.find((a: any) => a.id === addressId);
    check(
      current?.address,
      "This room’s saved address is no longer in your Swiggy account. Choose a delivery address again.",
    );
    check(
      addressLine(current.address) === addressLine(s.address),
      "The saved delivery details changed. Choose the updated address to confirm it.",
    );
    return saved;
  }
  if (op === "delivery") {
    check(
      ["open", "review"].includes(s.phase) && b.confirm === true,
      "This order can’t change delivery address.",
    );
    const selected = id.parse(b.addressId);
    const next = (await addresses()).find((a: any) => a.id === selected);
    check(
      next?.address && next.address === b.addressLine,
      "Saved address changed. Refresh the address list before confirming.",
    );
    const menu = await call("get_restaurant_menu", {
      addressId: selected,
      restaurantId,
      page: 1,
      pageSize: 8,
    });
    check(
      menu?.restaurant?.id === restaurantId && menu.restaurant.isOpen !== false,
      "This restaurant is unavailable at the selected address.",
    );
    s.addressId = selected;
    s.address = next.address;
    delete s.bill;
    return commit();
  }
  // A bill is verified only when the cart itself returns the selected address.
  // get_payment_options echoes the requested addressId, so its value alone is
  // not proof that the cart belongs to that address.
  async function confirmAddress(current: ReturnType<typeof foodCart>) {
    check(
      current.addressId != null && String(current.addressId) === addressId,
      current.addressId == null
        ? "Swiggy did not return a delivery address for this bill. Nothing was ordered. Reconnect Swiggy and review again."
        : "Swiggy returned a bill for a different address. Nothing was ordered. Check the address and sync again.",
    );
    const payments = await call("get_payment_options", { addressId });
    const paymentAddress = payments?.addressId ?? payments?.address_id;
    check(
      paymentAddress == null || String(paymentAddress) === addressId,
      "Swiggy payment options refer to a different address. Nothing was ordered. Refresh the bill before paying.",
    );
    return price(s, { ...current, addressId, paymentOptions: payments });
  }
  async function quote() {
    return confirmAddress(await cart());
  }
  const cartItems = quantities(s.lines);
  if (op === "budget") {
    check(["open", "review"].includes(s.phase), "Budget is locked.");
    s.limit = z.number().int().nonnegative().max(100000).parse(b.limit);
    return commit();
  }
  if (op === "coupons" || op === "coupon") {
    check(s.phase === "review" && s.bill, "Review the live cart first.");
    await checkSavedAddress();
    const verified = await quote();
    check(
      isDeepStrictEqual(JSON.parse(JSON.stringify(verified)), s.bill),
      "Bill changed. Refresh before checking offers.",
    );
    if (op === "coupons") {
      const offers = await call("fetch_food_coupons", {
        restaurantId,
        addressId,
      });
      check(Array.isArray(offers?.coupon_sections), "Offers unavailable.");
      return offers.coupon_sections
        .flatMap((section: any) =>
          Array.isArray(section.coupons) ? section.coupons : [],
        )
        .filter((c: any) => c.applicable === true && typeof c.id === "string")
        .map((c: any) => ({
          code: c.id,
          title: String(c.title || c.description || ""),
          terms: Array.isArray(c.terms_and_conditions?.bullet_texts)
            ? c.terms_and_conditions.bullet_texts.map(String)
            : [],
        }));
    }
    check(b.confirm === true, "Confirm the coupon first.");
    const couponCode = id.parse(b.couponCode);
    s.phase = "syncing";
    delete s.bill;
    await commit();
    try {
      await call("apply_food_coupon", {
        couponCode,
        addressId,
        ...(verified.cartId ? { cartId: verified.cartId } : {}),
      });
      s.bill = await quote();
      s.phase = "review";
    } catch (error) {
      s.phase = "open";
      await commit();
      throw error;
    }
    return commit();
  }
  if (op === "settle" && s.phase === "placed" && s.bill) {
    check(
      typeof b.member === "string" &&
        b.member !== u &&
        Object.hasOwn(s.bill.shares, b.member),
      "Select a diner.",
    );
    const paid = new Set(s.settled);
    if (paid.has(b.member)) paid.delete(b.member);
    else paid.add(b.member);
    s.settled = [...paid];
    return commit();
  }
  if (op === "track" && s.phase === "placed" && s.order) {
    if (s.tracking && (s.tracking.done || s.tracking.next > Date.now()))
      return view(row, u);
    const t = await call("get_food_delivery_status", { orderId: s.order });
    check(t?.orderId === s.order, "Swiggy returned a different order.");
    const now = Date.now();
    s.tracking = {
      status: t.cancelled
        ? "Cancelled"
        : t.delivered
          ? "Delivered"
          : t.statusText || "Awaiting a delivery update",
      eta: t.etaText,
      updated: now,
      done: !!(t.cancelled || t.delivered || t.disabled),
      next: now + 1000 * Math.max(10, Number(t.pollIntervalSec) || 30),
    };
    return commit();
  }
  if (op === "edit" && s.phase === "review") {
    s.phase = "open";
    delete s.bill;
    return commit();
  }
  if (op === "reconcile" && ["sending", "uncertain"].includes(s.phase)) {
    const saved = await addresses();
    const aid = saved.find((a: any) => a.id === addressId)?.id ?? saved[0]?.id;
    check(aid, "Add a saved Swiggy address before checking orders.");
    const history = await call("get_food_orders", {
      addressId: aid,
      activeOnly: false,
      orderCount: 10,
    });
    check(
      history && Array.isArray(history.orders),
      "Swiggy returned unreadable order history. Try again.",
    );
    const since = (s.attempt?.at ?? row.updated.getTime()) - 10 * 60000;
    const candidates = history.orders
      .filter((o: any) => o?.orderId)
      .filter((o: any) => {
        const time = Date.parse(o.orderedTime);
        return !Number.isFinite(time) || time >= since;
      })
      .map((o: any) => ({
        id: String(o.orderId),
        name: o.restaurantName,
        status: o.orderDeliveryStatus || o.orderStatus,
        total: o.orderTotal,
        time: o.orderedTime,
        restaurantId: o.restaurantId,
      }));
    if (b.orderId == null) return { candidates };
    check(b.confirm === true, "Confirm the matching order first.");
    const match = candidates.find((o: any) => o.id === String(b.orderId));
    check(match, "That order is not in the recent Swiggy history.");
    check(
      !match.restaurantId || match.restaurantId === restaurantId,
      "That order is for another restaurant.",
    );
    s.phase = "placed";
    s.order = match.id;
    return commit();
  }
  if (op === "review" && (["open", "review"].includes(s.phase) || staleSync)) {
    check(cartItems.length && b.confirm === true, "Confirm cart sync first.");
    const restorePhase: "open" | "review" =
      s.phase === "review" && !staleSync ? "review" : "open";
    const saved = await checkSavedAddress();
    const before = await cart();
    const status = cartStatus(before);
    if (status === "unknown")
      console.error(
        JSON.stringify({
          event: "cart_unclassified",
          operation: "review",
          shape: before.shape,
        }),
      );
    const key = fingerprint(row.id, row.revision, u, before);
    const replace = b.replace === true;
    const fixAddress = b.addressSync === true;
    if (replace)
      check(
        b.fingerprint === key,
        "This cart changed. Check it again before clearing anything.",
      );
    if (fixAddress)
      check(
        b.fingerprint === key,
        "This cart changed. Check it again before syncing the address.",
      );
    const addr = addressStatus(before, saved, addressId);
    const mismatch = (
      message: string,
      kind: ConflictKind,
      canSyncAddress = false,
    ) =>
      new CartConflict(
        message,
        key,
        cartPreview(before, saved),
        kind,
        canSyncAddress,
      );
    const restaurantMatches = before.data?.restaurant?.id === restaurantId;
    const itemsMatch =
      status === "populated" &&
      restaurantMatches &&
      selectionsMatch(before.data, cartItems);

    // Claim the room revision before any external cart mutation. Only one
    // request can hold the "syncing" state, so member edits and other host
    // requests fail with a conflict instead of racing the Swiggy cart.
    const claim = async () => {
      const previous = s.phase;
      s.phase = "syncing";
      delete s.bill;
      const update = await db.updateMany({
        where: { id: row!.id, revision: row!.revision },
        data: {
          revision: { increment: 1 },
          state: s,
          members: Object.keys(s.people),
        },
      });
      check(update.count === 1, conflict);
      row = { ...row!, state: s, revision: row!.revision + 1 };
      return previous;
    };
    const abort = async (
      previous: string,
      error: unknown,
      cleared: boolean,
      updated: boolean,
    ) => {
      s.phase = previous as State["phase"];
      delete s.bill;
      try {
        const done = await db.updateMany({
          where: { id: row!.id, revision: row!.revision },
          data: {
            revision: { increment: 1 },
            state: s,
            members: Object.keys(s.people),
          },
        });
        if (done.count === 1)
          row = { ...row!, state: s, revision: row!.revision + 1 };
      } catch {}
      if (
        error instanceof ProviderError &&
        error.code === "PROVIDER_RATE_LIMITED"
      )
        throw error;
      if (error instanceof CartConflict) throw error;
      if (cleared && !updated)
        throw new Issue(
          "Swiggy cleared the cart, but adding your items failed. Your Campus items are safe. Swiggy’s cart may now be empty. Check Swiggy, then try Sync and review again.",
        );
      if (error instanceof Issue && error.message) {
        if (updated || cleared)
          throw new Issue(
            error.message.replace(/\.?$/, ".") + " Your Campus items are safe.",
          );
        throw error;
      }
      throw new Issue(
        cleared || updated
          ? "Swiggy may have changed your cart before the connection failed. Check Swiggy, then try Sync and review again. Your Campus items are safe."
          : "Swiggy cart sync did not finish. Your Campus items are safe. Try Sync and review again.",
      );
    };
    const sync = async (needFlush: boolean) => {
      const previous = await claim();
      let cleared = false;
      let updated = false;
      try {
        if (needFlush) {
          const clearedRes = await call("flush_food_cart", {});
          check(
            clearedRes?.success !== false &&
              (clearedRes?.success === true ||
                clearedRes?.statusCode === 0 ||
                clearedRes?.statusCode === 200),
            "Swiggy did not confirm clearing the cart. Check Swiggy before retrying.",
          );
          cleared = true;
        }
        const result = await call("update_food_cart", {
          addressId,
          restaurantId,
          restaurantName,
          cartItems,
        });
        updated = true;
        check(
          !result?.modifier_issue && !result?.data?.modifier_issue,
          "Swiggy reported a customization problem with an item. Remove it or choose a standard item, then try again.",
        );
        // Always read the cart back. A mutation response alone is not proof.
        const after = await cart();
        const afterAddr = addressStatus(after, saved, addressId);
        check(
          afterAddr.state === "match",
          afterAddr.state === "unknown"
            ? "Swiggy updated the cart but did not return a delivery address. Nothing was ordered. Reconnect Swiggy and check again."
            : "Swiggy updated the cart but kept a different delivery address. Nothing was ordered. Change the delivery address or choose Replace.",
        );
        s.bill = await confirmAddress(after);
        s.phase = "review";
        return await commit();
      } catch (error) {
        return abort(previous, error, cleared, updated);
      }
    };

    // Existing cart already matches the room items and the verified address.
    if (status === "populated" && addr.state === "match" && itemsMatch) {
      try {
        s.bill = await confirmAddress(before);
        s.phase = "review";
        return await commit();
      } catch (error) {
        if (
          !(error instanceof Issue) ||
          !error.message.startsWith("Swiggy cart differs")
        )
          throw error;
      }
    }
    // Matching items with an unverified or different address: never clear the
    // cart. Rebind the same selection to the selected saved address instead.
    if (status === "populated" && itemsMatch && addr.state === "different") {
      if (!fixAddress)
        throw mismatch(
          "Your items match this cart, but Swiggy returned another delivery address. Nothing has been cleared.",
          "address",
          true,
        );
      return await sync(false);
    }
    if (status === "populated" && itemsMatch && addr.state === "unknown") {
      if (!fixAddress)
        throw mismatch(
          "Swiggy did not return a delivery address for this cart. Nothing has been cleared.",
          "unknown",
          true,
        );
      return await sync(false);
    }
    if (status === "empty") {
      // An empty cart can switch address without clearing any items.
      return await sync(false);
    }
    // Explicitly authorized update after the host checked an unreadable cart in Swiggy.
    // Do not flush. A restaurant switch can still discard items, so require fresh consent.
    if (status === "unknown" && b.checkedEmpty === true) {
      check(
        canCheckEmpty(before.data) && !replace && b.fingerprint === key,
        "This cart changed. Check it again before syncing.",
      );
      return await sync(false);
    }
    if (status === "unknown" && !replace)
      throw mismatch("Swiggy could not confirm an empty cart.", "unknown");
    if (!replace) {
      if (status === "populated") {
        if (addr.state === "different")
          throw mismatch(
            "Swiggy returned another address and different items. Nothing has been cleared.",
            "items",
          );
        throw mismatch(
          "Swiggy cart differs from your selection. Nothing has been cleared.",
          "items",
        );
      }
      throw mismatch(
        "Swiggy could not confirm this cart. Nothing has been cleared.",
        "unknown",
      );
    }
    // Explicit replacement consent is bound to the inspected cart fingerprint.
    // Re-read right before clearing to detect changes after the comparison.
    const fresh = await cart();
    check(
      fingerprint(row.id, row.revision, u, fresh) === key,
      "This cart changed. Check it again before clearing anything.",
    );
    return await sync(true);
  }
  check(
    (op === "place" || op === "verify") &&
      b.confirm === true &&
      s.phase === "review" &&
      s.bill?.cash,
    "Review the bill and confirm cash on delivery first.",
  );
  check(
    !s.limit || s.bill.total <= s.limit,
    "This order exceeds your room budget.",
  );
  check(
    op !== "place" || process.env.SWIGGY_REVIEW_ONLY !== "true",
    "Purchase disabled in review-only mode.",
  );
  await checkSavedAddress();
  const latest = await quote();
  check(
    isDeepStrictEqual(JSON.parse(JSON.stringify(latest)), s.bill),
    "Prices or payment options changed. Refresh the bill.",
  );
  if (op === "verify") {
    const fresh = await db.findUnique({
      where: { id: row.id },
      select: { revision: true },
    });
    check(fresh?.revision === row.revision, conflict);
    return { verified: true, total: latest.total };
  }
  // Winning the revision claim is required before the non-idempotent call.
  s.attempt = { id: randomBytes(8).toString("hex"), at: Date.now() };
  s.phase = "sending";
  await commit();
  try {
    const order = await call("place_food_order", {
      addressId,
      paymentMethod: latest.paymentMethod,
    });
    check(
      order?.normalizedStatus === "success" &&
        order.orderId &&
        order.status !== "PENDING_PAYMENT",
      "Unconfirmed",
    );
    s.phase = "placed";
    s.order = String(order.orderId);
  } catch {
    s.phase = "uncertain";
  }
  return commit();
}
