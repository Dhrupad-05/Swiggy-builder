import { CartConflict, cartState, fingerprint } from "./cart";
import { hostelKey, metres } from "./location";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type CampusRoom } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { Issue, check, price, quantities, type State } from "./model";
import { dishes, session, foodCart } from "./swiggy";
import { isDeepStrictEqual } from "node:util";
const globalDB = globalThis as unknown as { campus?: PrismaClient };
const db = (globalDB.campus ??= new PrismaClient({
  adapter: new PrismaPg({
    connectionString: process.env.DATABASE_URL,
    max: 4,
    connectionTimeoutMillis: 8000,
  }),
})).campusRoom;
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
      rows.push(...a.addresses);
      if (!a.pagination?.hasMore) break;
    }
    return rows.map((d: any) => ({
      id:
        typeof d.id === "number" && Number.isSafeInteger(d.id)
          ? String(d.id)
          : d.id,
      address: d.addressLine,
      tag: d.addressTag || d.addressCategory,
    }));
  }
  if (op === "addresses") return addresses();
  if (op === "search" || op === "nearby") {
    const location = b.pin
      ? pinSchema.parse(b.pin)
      : { addressId: id.parse(b.addressId) };
    const offset = z.number().int().nonnegative().default(0).parse(b.offset);
    const find = async (query: string) =>
      call("search_restaurants", { ...location, query, offset });
    // Search requires a nonempty cuisine or restaurant. Merge, deduplicate and rank actual matches.
    const pages =
      op === "nearby"
        ? [await find("North Indian")]
        : [await find(id.parse(b.query))];
    if (op === "nearby") {
      for (const category of ["Biryani", "South Indian"]) {
        try {
          pages.push(await find(category));
        } catch {
          break;
        }
      }
    }
    const unique = new Map<string, any>();
    for (const page of pages)
      for (const k of page.restaurants ?? []) {
        if (k.id && k.availabilityStatus === "OPEN") unique.set(k.id, k);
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
      m.restaurant?.id === restaurant && m.restaurant.isOpen !== false,
      "This kitchen is unavailable.",
    );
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
      menu: dishes(m),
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
  const cart = async () =>
    foodCart(await call("get_food_cart", { addressId, restaurantName }));
  async function checkSavedAddress() {
    const current = (await addresses()).find((a: any) => a.id === addressId);
    check(
      current?.address,
      "This room’s saved address is no longer in your Swiggy account. Choose a delivery address again.",
    );
    check(
      addressLine(current.address) === addressLine(s.address),
      "The saved delivery details changed. Choose the updated address to confirm it.",
    );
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
      menu.restaurant?.id === restaurantId && menu.restaurant.isOpen !== false,
      "This restaurant is unavailable at the selected address.",
    );
    s.addressId = selected;
    s.address = next.address;
    delete s.bill;
    return commit();
  }
  async function confirmAddress(current: ReturnType<typeof foodCart>) {
    check(
      !current.addressId || current.addressId === addressId,
      "Swiggy returned a bill for a different address. Nothing was ordered. Check the address and sync again.",
    );
    const payments = await call("get_payment_options", { addressId });
    const paymentAddress = payments.addressId ?? payments.address_id;
    check(
      paymentAddress == null || String(paymentAddress) === addressId,
      "Swiggy payment options refer to a different address. Nothing was ordered. Refresh the bill before paying.",
    );
    check(
      current.addressId || String(paymentAddress) === addressId,
      "Swiggy did not return a delivery address for this bill. Reconnect Swiggy and review again.",
    );
    return price(s, { ...current, addressId, paymentOptions: payments });
  }
  async function quote() {
    return confirmAddress(await cart());
  }
  const cartItems = quantities(s.lines);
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
    check(t.orderId === s.order, "Swiggy returned a different order.");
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
  if (op === "review" && ["open", "review"].includes(s.phase)) {
    check(cartItems.length && b.confirm === true, "Confirm cart sync first.");
    await checkSavedAddress();
    const before = await cart();
    const status = cartState(before.data);
    const key = fingerprint(row.id, row.revision, u, before);
    const replace = b.replace === true;
    if (replace)
      check(
        b.fingerprint === key,
        "This cart changed. Check it again before clearing anything.",
      );
    // Empty carts can retain the previous delivery address. Bind the first
    // update to the verified room address, then require a fresh matching quote.
    const different = before.addressId && before.addressId !== addressId;
    if (different && status !== "empty" && !replace) {
      throw new CartConflict(
        "The existing Swiggy cart points to another address. Keep it or explicitly replace it for the room’s delivery address.",
        key,
      );
    }
    if (status === "populated" && !different) {
      try {
        s.bill = await confirmAddress(before);
        s.phase = "review";
        return commit();
      } catch (err) {
        if (
          !(err instanceof Issue) ||
          !err.message.startsWith("Swiggy cart differs")
        )
          throw err;
        if (!replace)
          throw new CartConflict(
            "Swiggy cart differs from your selection. Keep it or replace its contents with this order.",
            key,
          );
      }
    }
    if (status === "unknown" && !replace)
      throw new CartConflict(
        "Swiggy didn’t report whether your cart is empty. Check it in Swiggy before choosing to replace it.",
        key,
      );
    s.phase = "review";
    delete s.bill;
    await commit();
    if (replace) {
      const cleared = await call("flush_food_cart", {});
      check(
        cleared?.success !== false &&
          (cleared?.success === true ||
            cleared?.statusCode === 0 ||
            cleared?.statusCode === 200),
        "Swiggy did not confirm clearing the cart. Check Swiggy before retrying.",
      );
    }
    await call("update_food_cart", {
      addressId,
      restaurantId,
      restaurantName,
      cartItems,
    });
    s.bill = await quote();
    return commit();
  }
  check(
    op === "place" &&
      b.confirm === true &&
      s.phase === "review" &&
      s.bill?.cash,
    "Review the bill and confirm cash on delivery first.",
  );
  check(
    !s.limit || s.bill.total <= s.limit,
    "This order exceeds your room budget.",
  );
  await checkSavedAddress();
  const latest = await quote();
  check(
    isDeepStrictEqual(JSON.parse(JSON.stringify(latest)), s.bill),
    "Prices or payment options changed. Refresh the bill.",
  );
  // Winning the revision claim is required before the non-idempotent call.
  s.phase = "sending";
  await commit();
  try {
    const order = await call("place_food_order", {
      addressId,
      paymentMethod: latest.paymentMethod,
    });
    check(
      order.normalizedStatus === "success" &&
        order.orderId &&
        order.status !== "PENDING_PAYMENT",
      "Unconfirmed",
    );
    s.phase = "placed";
    s.order = order.orderId;
  } catch {
    s.phase = "uncertain";
  }
  return commit();
}
