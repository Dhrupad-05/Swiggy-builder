import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../lib/rooms";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";
test(
  "room authorization, CAS edits, exact bill, price change, duplicate prevention and ambiguous orders",
  { skip: process.env.TEST_ROOMS !== "1" },
  async () => {
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    for (const ambiguous of [true, false]) {
      let preflight: any = { data: { item_count: 1 } },
        paymentId = "a",
        savedLine = "gate",
        quoteId = "a",
        clears = 0,
        syncs = 0,
        writes = 0,
        hasCart = false,
        total = 50.01;
      async function call(name: string, args?: any): Promise<any> {
        switch (name) {
          case "get_addresses":
            return {
              addresses: [
                { id: "a", addressLine: savedLine },
                { id: "b", addressLine: "other gate" },
              ],
            };
          case "get_restaurant_menu":
            return {
              restaurant: { id: "k", name: "kitchen" },
              categories: [
                { items: [{ name: "meal", id: "i", price: 20, inStock: 1 }] },
              ],
            };
          case "flush_food_cart":
            clears++;
            return { success: true };
          case "update_food_cart":
            assert.equal(args.addressId, "a");
            assert.equal(args.cartItems[0].quantity, 2);
            syncs++;
            hasCart = true;
            return {};
          case "get_payment_options":
            return {
              addressId: paymentId,
              cod: { available: true, id: "Cash" },
              allMethods: [],
            };
          case "get_food_cart":
            if (!hasCart) return preflight;
            return {
              addressId: quoteId,
              availablePaymentMethods: ["Cash"],
              data: hasCart
                ? {
                    restaurant: { id: "k" },
                    items: [
                      {
                        menu_item_id: "i",
                        name: "meal",
                        quantity: 2,
                        subtotal: 40,
                      },
                    ],
                    pricing: { to_pay: total, delivery_charge: 5 },
                  }
                : {},
            };
          case "get_food_delivery_status":
            return {
              orderId: "o",
              statusText: "Delivered",
              delivered: true,
              pollIntervalSec: 30,
            };
          case "place_food_order":
            writes++;
            if (ambiguous) throw Error("timeout");
            return { orderId: "o", normalizedStatus: "success" };
          default:
            throw Error(name);
        }
      }
      const host = (op: string, data: object = {}) =>
        run("a", { op, ...data }, call) as Promise<any>;
      let r = await host("create", {
        label: "wing",
        nick: "host",
        addressId: "a",
        restaurant: "k",
        minutes: 10,
        limit: 0,
      });
      const id = r.id;
      try {
        await assert.rejects(run("x", { op: "room", id }, call));
        const g: any = await run(
          "b",
          { op: "join", invite: r.invite, nick: "guest" },
          call,
        );
        assert.equal(g.address, "");
        assert.equal(g.invite, undefined);
        await assert.rejects(
          run(
            "b",
            { op: "review", id, revision: g.revision, confirm: true },
            call,
          ),
        );
        const edit = {
          op: "change",
          id,
          item: "i",
          qty: 1,
          revision: g.revision,
        };
        r = await run("b", edit, call);
        await assert.rejects(run("a", edit, call));
        r = await run("a", { ...edit, revision: r.revision }, call);
        const review = () =>
          host("review", { id, revision: r.revision, confirm: true });
        let fingerprint = "";
        await assert.rejects(review(), (e: any) => {
          fingerprint = e.fingerprint;
          return !!fingerprint;
        });
        const reset = () =>
          host("review", {
            id,
            revision: r.revision,
            confirm: true,
            replace: true,
            fingerprint,
          });
        await assert.rejects(
          run(
            "b",
            {
              op: "review",
              id,
              revision: r.revision,
              confirm: true,
              replace: true,
              fingerprint,
            },
            call,
          ),
          /host/,
        );

        preflight = {
          addressId: "b",
          data: { items: [{ name: "previous", quantity: 2 }] },
        };
        const previous = preflight;
        await assert.rejects(review(), (e: any) => {
          assert.match(e.message, /another address/);
          assert.equal(e.preview.address, "other gate");
          assert.deepEqual(e.preview.items, ["2 × previous"]);
          fingerprint = e.fingerprint;
          return true;
        });
        assert.ok(
          !JSON.stringify(await host("room", { id })).includes("other gate"),
        );
        savedLine = "new gate";
        await assert.rejects(review(), /details changed/);
        savedLine = "  GATE  ";
        preflight = { data: { items: [{ name: "unrelated" }] } };
        await assert.rejects(review(), /differs/);
        await assert.rejects(reset(), /changed/);
        assert.equal(clears, 0);
        assert.equal(syncs, 0);
        assert.equal((await host("room", { id })).phase, "open");
        preflight = ambiguous
          ? previous
          : { addressId: "previous", data: { cart_items: [], item_count: 0 } };
        r = ambiguous ? await reset() : await review();
        assert.equal(clears, ambiguous ? 1 : 0);
        r = await review();
        assert.equal(syncs, 1);
        assert.deepEqual(r.bill.shares, { a: 2501, b: 2500 });
        const place = () =>
          host("place", { id, revision: r.revision, confirm: true });
        paymentId = "other";
        await assert.rejects(place(), /payment options/);
        paymentId = "a";
        if (ambiguous) {
          quoteId = "other";
          await assert.rejects(place(), /bill for a different address/);
          quoteId = "a";
        }
        total++;
        await assert.rejects(place());
        assert.equal(writes, 0);
        total--;
        const change = {
          id,
          revision: r.revision,
          addressId: "b",
          addressLine: "other gate",
          confirm: true,
        };
        await assert.rejects(
          run("b", { ...change, op: "delivery" }, call),
          /host/,
        );
        await assert.rejects(
          host("delivery", { ...change, addressLine: "edited" }),
          /changed/,
        );
        const changed = await host("delivery", change);
        assert.equal(changed.bill, undefined);
        assert.deepEqual(changed.lines, r.lines);
        assert.equal(changed.address, "other gate");
        await assert.rejects(place());
        r = await host("delivery", {
          ...change,
          addressId: "a",
          addressLine: savedLine,
          revision: changed.revision,
        });
        r = await review();
        await Promise.allSettled([place(), place()]);
        assert.equal(writes, 1);
        assert.equal(
          (await host("room", { id })).phase,
          ambiguous ? "uncertain" : "placed",
        );
        await assert.rejects(place());
        if (!ambiguous) {
          const placed = await host("room", { id });
          const tracked = await host("track", {
            id,
            revision: placed.revision,
          });
          assert.equal(tracked.tracking.done, true);
          const shared: any = await run("b", { op: "room", id }, call);
          assert.equal(shared.order, undefined);
          assert.equal(shared.tracking.status, "Delivered");
        }
        assert.equal(writes, 1);
      } finally {
        await db.campusRoom.delete({ where: { id } });
      }
    }
    await db.$disconnect();
  },
);
test(
  "private solo and invite rooms, normalized hostel matching, location checks and private signals",
  { skip: process.env.TEST_ROOMS !== "1" },
  async () => {
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    const pin = { latitude: 20.35, longitude: 85.82 };
    const call = async (name: string, args?: any): Promise<any> => {
      if (name === "get_addresses")
        return { addresses: [{ id: "a", addressLine: "gate" }] };
      if (name === "get_restaurant_menu")
        return { restaurant: { id: "k", name: "kitchen" }, categories: [] };
      if (name === "search_restaurants") {
        assert.ok(args.query);
        assert.equal(args.latitude, pin.latitude);
        assert.equal(args.addressId, undefined);
        return {
          restaurants: [
            { id: "k", availabilityStatus: "OPEN" },
            { id: "c", availabilityStatus: "CLOSED" },
          ],
        };
      }
      throw Error(name);
    };
    const guest = (args: object) =>
      run("guest", { hostel: "kp 25d", pin, ...args }, call) as Promise<any>;
    const created: string[] = [];
    try {
      for (const mode of ["solo", "invite", "hostel"]) {
        const r: any = await run(
          "host",
          {
            op: "create",
            mode,
            nick: "Owner",
            addressId: "a",
            restaurant: "k",
            label: "KP-25D",
            minutes: 10,
            limit: 0,
            pin,
          },
          call,
        );
        created.push(r.id);
        const join = { op: "join", board: true, id: r.id, nick: "Friend" };
        if (mode !== "hostel") {
          if (mode === "solo") assert.equal(r.invite, undefined);
          await assert.rejects(guest(join));
          assert.deepEqual(await guest({ op: "board" }), []);
          continue;
        }
        const board = await guest({ op: "board" });
        assert.equal(board.length, 1);
        assert.equal(board[0].restaurant, "k");
        for (const key of [
          "address",
          "pin",
          "invite",
          "members",
          "people",
          "menu",
        ])
          assert.equal(board[0][key], undefined);
        await assert.rejects(guest({ ...join, hostel: "KP-25C" }));
        await assert.rejects(guest({ ...join, pin: { ...pin, latitude: 21 } }));
        const member = await guest(join);
        assert.equal(member.host, false);
        assert.equal(member.address, "");
        assert.equal(
          await db.campusSignal.count({
            where: { recipient: { in: ["host", "guest"] } },
          }),
          2,
        );
      }
      assert.equal((await guest({ op: "nearby" })).results.length, 1);
    } finally {
      await db.campusRoom.deleteMany({ where: { id: { in: created } } });
      await db.$disconnect();
    }
  },
);

test(
  "matching items at a stale address rebound without clearing; echoed payment address is not proof",
  { skip: process.env.TEST_ROOMS !== "1" },
  async () => {
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    let clears = 0,
      updates = 0,
      writes = 0,
      acceptAddress = true,
      hideAddress = false;
    let external: any = {
      addressId: "deleted-address",
      restaurant: { id: "k" },
      items: [
        { menu_item_id: "i", name: "Renamed meal", quantity: 1, subtotal: 20 },
      ],
      pricing: { to_pay: 25, delivery_charge: 5 },
    };
    const call = async (name: string, args?: any): Promise<any> => {
      switch (name) {
        case "get_addresses":
          return {
            addresses: [
              { id: "a", addressLine: "Gate A" },
              { id: "b", addressLine: "Gate B" },
            ],
          };
        case "get_restaurant_menu":
          return {
            restaurant: { id: "k", name: "kitchen", isOpen: true },
            categories: [
              { items: [{ id: "i", name: "meal", price: 20, inStock: 1 }] },
            ],
          };
        case "get_food_cart":
          return {
            addressId: hideAddress ? undefined : external.addressId,
            paymentOptions: hideAddress ? { addressId: "a" } : undefined,
            data: hideAddress
              ? { ...external, addressId: undefined }
              : external,
          };
        case "fetch_food_coupons":
          return {
            coupon_sections: [
              {
                coupons: [
                  { id: "DEAL", applicable: true },
                  { id: "INVALID", applicable: false },
                ],
              },
            ],
          };
        case "apply_food_coupon":
          assert.equal(args.couponCode, "DEAL");
          external.pricing.to_pay = 24;
          return {};
        case "get_payment_options":
          assert.equal(args.addressId, "a");
          // Echoes the requested address even when the cart did not return one.
          return {
            addressId: args.addressId,
            cod: { available: true, id: "Cash" },
            allMethods: [],
          };
        case "flush_food_cart":
          clears++;
          return { success: true };
        case "update_food_cart":
          updates++;
          assert.equal(args.addressId, "a");
          assert.equal(args.cartItems[0].quantity, 1);
          if (acceptAddress) external = { ...external, addressId: "a" };
          return {};
        case "place_food_order":
          writes++;
          return {
            orderId: "ord-1",
            normalizedStatus: "success",
            status: "CONFIRMED",
          };
        case "get_food_delivery_status":
          return {
            orderId: "ord-1",
            delivered: true,
            statusText: "Delivered",
            pollIntervalSec: 30,
          };
        default:
          throw Error(name);
      }
    };
    const host = (op: string, data: object = {}) =>
      run("a", { op, ...data }, call) as Promise<any>;
    let id = "";
    try {
      let r = await host("create", {
        label: "wing",
        nick: "host",
        addressId: "a",
        restaurant: "k",
        minutes: 10,
        limit: 0,
      });
      id = r.id;
      r = await host("change", { id, item: "i", qty: 1, revision: r.revision });
      let fingerprint = "";
      await assert.rejects(
        host("review", { id, revision: r.revision, confirm: true }),
        (e: any) => {
          assert.equal(e.kind, "address");
          assert.equal(e.canSyncAddress, true);
          assert.equal(e.preview.address, undefined);
          assert.equal(e.preview.addressUnmapped, true);
          fingerprint = e.fingerprint;
          return true;
        },
      );
      assert.equal(clears, 0);
      assert.equal(updates, 0);
      acceptAddress = false;
      await assert.rejects(
        host("review", {
          id,
          revision: r.revision,
          confirm: true,
          addressSync: true,
          fingerprint,
        }),
        /kept a different delivery address/,
      );
      assert.equal(clears, 0);
      assert.equal(updates, 1);
      let room = await host("room", { id });
      assert.equal(room.phase, "open");
      assert.equal(room.bill, undefined);
      assert.deepEqual(room.lines, [{ id: "i", user: "a", qty: 1 }]);
      acceptAddress = true;
      await assert.rejects(
        host("review", { id, revision: room.revision, confirm: true }),
        (e: any) => {
          fingerprint = e.fingerprint;
          return e.kind === "address";
        },
      );
      r = await host("review", {
        id,
        revision: room.revision,
        confirm: true,
        addressSync: true,
        fingerprint,
      });
      assert.equal(r.phase, "review");
      assert.equal(clears, 0);
      assert.equal(r.bill.total, 2500);
      assert.deepEqual(r.bill.shares, { a: 2500 });
      const offers = await host("coupons", { id, revision: r.revision });
      assert.deepEqual(
        offers.map((x: any) => x.code),
        ["DEAL"],
      );
      r = await host("coupon", {
        id,
        revision: r.revision,
        confirm: true,
        couponCode: "DEAL",
      });
      assert.equal(r.bill.total, 2400);
      assert.deepEqual(r.bill.shares, { a: 2400 });
      process.env.SWIGGY_REVIEW_ONLY = "true";
      try {
        const request = { id, revision: r.revision, confirm: true };
        assert.deepEqual(await host("verify", request), {
          verified: true,
          total: 2400,
        });
        await assert.rejects(host("place", request), /disabled/);
        assert.equal(writes, 0);
        assert.equal((await host("room", { id })).revision, r.revision);
        hideAddress = true;
        await assert.rejects(
          host("verify", request),
          /did not return a delivery address/,
        );
      } finally {
        delete process.env.SWIGGY_REVIEW_ONLY;
      }
      hideAddress = true;
      await assert.rejects(
        host("place", { id, revision: r.revision, confirm: true }),
        /did not return a delivery address/,
      );
      hideAddress = false;
      assert.equal(writes, 0);
      const placed = await host("place", {
        id,
        revision: r.revision,
        confirm: true,
      });
      assert.equal(placed.phase, "placed");
      assert.equal(placed.order, "ord-1");
      assert.equal(writes, 1);
    } finally {
      await db.campusRoom.delete({ where: { id } }).catch(() => {});
      await db.$disconnect();
    }
  },
);
