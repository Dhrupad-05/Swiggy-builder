import { test } from "node:test";
import assert from "node:assert/strict";
import { run } from "../lib/rooms";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "@prisma/client";

test(
  "partial rebuild failure preserves Campus items; concurrent review claims once; uncertain order reconciles explicitly",
  { skip: process.env.TEST_ROOMS !== "1" },
  async () => {
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    let clears = 0,
      updates = 0,
      writes = 0,
      failUpdate = false,
      placeFails = true;
    let external: any = {
      addressId: "a",
      restaurant: { id: "k" },
      items: [
        { menu_item_id: "old", name: "other", quantity: 1, subtotal: 30 },
      ],
      pricing: { to_pay: 30, delivery_charge: 0 },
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
          return { addressId: external.addressId, data: external };
        case "get_payment_options":
          return {
            addressId: args.addressId,
            cod: { available: true, id: "Cash" },
            allMethods: [],
          };
        case "flush_food_cart":
          clears++;
          external = { addressId: "a", items: [], item_count: 0 };
          return { success: true };
        case "update_food_cart":
          updates++;
          if (failUpdate) {
            failUpdate = false;
            throw Error("network");
          }
          external = {
            addressId: "a",
            restaurant: { id: "k" },
            items: [
              { menu_item_id: "i", name: "meal", quantity: 1, subtotal: 20 },
            ],
            pricing: { to_pay: 25, delivery_charge: 5 },
          };
          return {};
        case "get_food_orders":
          return {
            orders: [
              {
                orderId: "o1",
                restaurantId: "k",
                restaurantName: "kitchen",
                orderTotal: "25",
                orderStatus: "Confirmed",
                orderedTime: new Date().toISOString(),
              },
              {
                orderId: "o2",
                restaurantId: "other",
                restaurantName: "elsewhere",
                orderTotal: "25",
                orderStatus: "Confirmed",
                orderedTime: new Date().toISOString(),
              },
            ],
          };
        case "place_food_order":
          writes++;
          if (placeFails) throw Error("timeout");
          return {
            orderId: "o1",
            normalizedStatus: "success",
            status: "CONFIRMED",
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
          assert.equal(e.kind, "items");
          fingerprint = e.fingerprint;
          return true;
        },
      );
      failUpdate = true;
      await assert.rejects(
        host("review", {
          id,
          revision: r.revision,
          confirm: true,
          replace: true,
          fingerprint,
        }),
        /cleared the cart, but adding your items failed/,
      );
      assert.equal(clears, 1);
      assert.equal(updates, 1);
      let room = await host("room", { id });
      assert.equal(room.phase, "open");
      assert.equal(room.bill, undefined);
      assert.deepEqual(room.lines, [{ id: "i", user: "a", qty: 1 }]);
      // Empty cart after the partial failure syncs without another clear.
      r = await host("review", {
        id,
        revision: room.revision,
        confirm: true,
      });
      assert.equal(r.phase, "review");
      assert.equal(clears, 1);
      assert.equal(updates, 2);
      // Concurrent replace from the same revision: only one request wins.
      external = {
        addressId: "a",
        restaurant: { id: "k" },
        items: [
          { menu_item_id: "old", name: "other", quantity: 1, subtotal: 30 },
        ],
        pricing: { to_pay: 30, delivery_charge: 0 },
      };
      await assert.rejects(
        host("review", { id, revision: r.revision, confirm: true }),
        (e: any) => {
          fingerprint = e.fingerprint;
          return e.kind === "items";
        },
      );
      const beforeClears = clears,
        beforeUpdates = updates;
      const results = await Promise.allSettled([
        host("review", {
          id,
          revision: r.revision,
          confirm: true,
          replace: true,
          fingerprint,
        }),
        host("review", {
          id,
          revision: r.revision,
          confirm: true,
          replace: true,
          fingerprint,
        }),
      ]);
      assert.equal(results.filter((x) => x.status === "fulfilled").length, 1);
      assert.equal(results.filter((x) => x.status === "rejected").length, 1);
      assert.equal(clears, beforeClears + 1);
      assert.equal(updates, beforeUpdates + 1);
      r = await host("room", { id });
      assert.equal(r.phase, "review");
      const failed = await host("place", {
        id,
        revision: r.revision,
        confirm: true,
      });
      assert.equal(failed.phase, "uncertain");
      assert.equal(writes, 1);
      const check = await host("reconcile", { id, revision: failed.revision });
      assert.equal(check.candidates.length, 2);
      await assert.rejects(
        host("reconcile", {
          id,
          revision: failed.revision,
          orderId: "o2",
          confirm: true,
        }),
        /another restaurant/,
      );
      const linked = await host("reconcile", {
        id,
        revision: failed.revision,
        orderId: "o1",
        confirm: true,
      });
      assert.equal(linked.phase, "placed");
      assert.equal(linked.order, "o1");
      assert.equal(writes, 1);
    } finally {
      await db.campusRoom.delete({ where: { id } }).catch(() => {});
      await db.$disconnect();
    }
  },
);

test(
  "unmapped address with no items requires checked-empty consent and verified readback",
  { skip: process.env.TEST_ROOMS !== "1" },
  async () => {
    assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
    const db = new PrismaClient({
      adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }),
    });
    let clears = 0,
      updates = 0;
    let external: any = {};
    let externalAddress = "stale-address";
    const call = async (name: string, args?: any): Promise<any> => {
      switch (name) {
        case "get_addresses":
          return {
            addresses: [{ id: "a", addressLine: "Gate A" }],
          };
        case "get_restaurant_menu":
          return {
            restaurant: { id: "k", name: "kitchen", isOpen: true },
            categories: [
              { items: [{ id: "i", name: "meal", price: 20, inStock: 1 }] },
            ],
          };
        case "get_food_cart":
          // Live empty response: only an addressId, no items or pricing fields.
          return { addressId: externalAddress, data: external };
        case "get_payment_options":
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
          externalAddress = "a";
          external = {
            addressId: "a",
            restaurant: { id: "k" },
            items: [
              { menu_item_id: "i", name: "meal", quantity: 1, subtotal: 20 },
            ],
            pricing: { to_pay: 25, delivery_charge: 5 },
          };
          return {};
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
      const review = (args: object = {}) =>
        host("review", { id, revision: r.revision, confirm: true, ...args });
      let fingerprint = "";
      await assert.rejects(review(), (e: any) => {
        fingerprint = e.fingerprint;
        return (
          e.kind === "unknown" &&
          e.preview.canCheckEmpty &&
          e.preview.addressUnmapped
        );
      });
      await assert.rejects(
        review({ checkedEmpty: true, fingerprint: "wrong" }),
        /changed/,
      );
      assert.equal(updates, 0);
      r = await review({ checkedEmpty: true, fingerprint });
      assert.equal(r.phase, "review");
      assert.equal(r.bill.total, 2500);
      assert.deepEqual(r.bill.shares, { a: 2500 });
      assert.equal(clears, 0);
      assert.equal(updates, 1);
    } finally {
      await db.campusRoom.delete({ where: { id } }).catch(() => {});
      await db.$disconnect();
    }
  },
);
