import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient, type CampusRoom } from "@prisma/client";
import { randomBytes } from "node:crypto";
import { z } from "zod";
import { check, price, quantities, type State } from "./model";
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
const id = z.string().trim().min(1).max(160);
const name = z.string().trim().min(1).max(38);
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
    invite: host ? row.invite : undefined,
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
      id: d.id,
      address: d.addressLine,
      tag: d.addressTag || d.addressCategory,
    }));
  }
  if (op === "addresses") return addresses();
  if (op === "search") {
    const r = await call("search_restaurants", {
      query: id.parse(b.query),
      addressId: id.parse(b.addressId),
      offset: z.number().int().nonnegative().default(0).parse(b.offset),
    });
    return {
      results: r.restaurants.filter(
        (k: any) => k.id && k.availabilityStatus === "OPEN",
      ),
      next: r.hasMore && r.nextOffset != null ? Number(r.nextOffset) : null,
    };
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
    const { label, nick, addressId, restaurant, minutes, limit } = z
      .object({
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
    const state: State = {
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
          closes: new Date(Date.now() + minutes * 60000),
          state,
        },
      }),
      u,
    );
  }
  let row = await db.findUnique({
    where:
      op === "join"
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
  const differentAddress =
    "Your Swiggy cart uses a different delivery address. Check your saved address and start a new room if it changed.";
  async function checkSavedAddress() {
    const current = (await addresses()).find((a: any) => a.id === addressId);
    check(current?.address === s.address, differentAddress);
  }
  async function confirmAddress(current: ReturnType<typeof foodCart>) {
    check(
      !current.addressId || current.addressId === addressId,
      differentAddress,
    );
    const payments = await call("get_payment_options", { addressId });
    const paymentAddress = payments.addressId ?? payments.address_id;
    check(
      paymentAddress == null || String(paymentAddress) === addressId,
      differentAddress,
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
    const t = await call("get_food_delivery_status", { orderId: s.order });
    return { status: t.statusText, eta: t.etaText };
  }
  if (op === "edit" && s.phase === "review") {
    s.phase = "open";
    delete s.bill;
    return commit();
  }
  if (op === "review" && ["open", "review"].includes(s.phase)) {
    check(cartItems.length && b.confirm === true, "Confirm cart sync first.");
    const before = await cart();
    const { items, item_count, pricing, restaurant, result } = before.data;
    const populated = Array.isArray(items) && items.length > 0;
    const empty =
      (Array.isArray(items) && !items.length) ||
      item_count === 0 ||
      /^(empty|empty_cart|cart_empty|cart is empty)$/i.test(result ?? "");
    // An empty cart may not yet be bound to a delivery address. Verify the
    // original saved address before writing. Never assume an unknown cart is empty.
    if (populated) {
      s.bill = await confirmAddress(before);
      s.phase = "review";
      return commit();
    }
    check(
      (items == null || Array.isArray(items)) &&
        (item_count == null || item_count === 0) &&
        !pricing?.to_pay &&
        (empty ||
          (!restaurant &&
            before.addressId === addressId &&
            Object.keys(before.data).every((k) =>
              [
                "addressId",
                "address_id",
                "success",
                "data",
                "availablePaymentMethods",
                "paymentOptions",
                "message",
              ].includes(k),
            ))),
      "Swiggy could not verify an empty cart. Check your cart in Swiggy and try again.",
    );
    check(
      !before.addressId || before.addressId === addressId,
      differentAddress,
    );
    if (!before.addressId) {
      check(empty, "Check the cart address in Swiggy.");
      await checkSavedAddress();
    }
    s.phase = "review";
    delete s.bill;
    await commit();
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
