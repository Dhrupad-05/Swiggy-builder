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
        syncs = 0,
        writes = 0,
        hasCart = false,
        total = 50.01;
      async function call(name: string, args?: any): Promise<any> {
        switch (name) {
          case "get_addresses":
            return { addresses: [{ id: "a", addressLine: "gate" }] };
          case "get_restaurant_menu":
            return {
              restaurant: { id: "k", name: "kitchen" },
              categories: [
                { items: [{ name: "meal", id: "i", price: 20, inStock: 1 }] },
              ],
            };
          case "update_food_cart":
            assert.equal(args.cartItems[0].quantity, 2);
            syncs++;
            hasCart = true;
            return {};
          case "get_payment_options":
            return {
              addressId: "a",
              cod: { available: true, id: "Cash" },
              allMethods: [],
            };
          case "get_food_cart":
            if (!hasCart) return preflight;
            return {
              addressId: ambiguous ? "a" : undefined,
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
        await assert.rejects(review(), /empty cart/);
        preflight = { addressId: "other", data: { items: [] } };
        await assert.rejects(review(), /different delivery address/);
        preflight = { data: { items: [{ name: "unrelated" }] } };
        await assert.rejects(review(), /differs/);
        assert.equal(syncs, 0);
        assert.equal((await host("room", { id })).phase, "open");
        preflight = ambiguous
          ? { addressId: "a", data: {} }
          : { data: { items: [], item_count: 0 } };
        r = await review();
        r = await review();
        assert.equal(syncs, 1);
        assert.deepEqual(r.bill.shares, { a: 2501, b: 2500 });
        const place = () =>
          host("place", { id, revision: r.revision, confirm: true });
        total++;
        await assert.rejects(place());
        assert.equal(writes, 0);
        total--;
        await Promise.allSettled([place(), place()]);
        assert.equal(writes, 1);
        assert.equal(
          (await host("room", { id })).phase,
          ambiguous ? "uncertain" : "placed",
        );
        await assert.rejects(place());
        assert.equal(writes, 1);
      } finally {
        await db.campusRoom.delete({ where: { id } });
      }
    }
    await db.$disconnect();
  },
);
