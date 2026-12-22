import { test } from "node:test";
import assert from "node:assert/strict";
import { campus, forecast } from "../lib/campus";
import { prisma } from "../lib/db";
import { run } from "../lib/rooms";

const local = { skip: process.env.TEST_ROOMS !== "1" };
const pin = { latitude: 20.35, longitude: 85.82 };
const call = async (name: string): Promise<any> => {
  throw Error("unexpected " + name);
};
function act(uid: string, action: string, extra: object = {}): Promise<any> {
  assert.equal(new URL(process.env.DATABASE_URL!).hostname, "127.0.0.1");
  return campus(
    uid,
    { block: "KP-25D", date: "2025-07-01", meal: "Lunch", action, ...extra },
    call,
  );
}
test(
  "Mess+ respects opt-in, reviewed menus and historical counts",
  local,
  async () => {
    process.env.CAMPUS_REVIEWERS = "reviewer:KP25D";
    const menu = await act("a", "menu", { menu: "Rice", shared: true });
    await act("a", "menu", { menu: "Private" });
    assert.equal((await act("b", "meals")).menus.length, 0);
    await assert.rejects(act("b", "approve", { key: menu.id, version: 0 }));
    await act("reviewer", "approve", { key: menu.id, version: 0 });
    assert.equal((await act("b", "meals")).menus.length, 1);
    await Promise.all(
      ["a", "b", "c", "d", "e"].map((u) =>
        act(u, "feedback", { choice: "Side", shared: u !== "e" }),
      ),
    );
    assert.equal((await act("a", "meals")).signals, null);
    await act("e", "feedback", { choice: "Mess", shared: true });
    assert.deepEqual((await act("a", "meals")).signals, {
      outside: 4,
      sample: 5,
    });
    for (const date of [
      "2025-06-03",
      "2025-06-10",
      "2025-06-17",
      "2025-06-24",
      "2025-07-01",
    ])
      await act("reviewer", "count", {
        date,
        total: date.endsWith("01") ? 200 : 10,
        source: "Observed",
      });
    assert.equal((await act("b", "meals")).forecast.expected, 10);
    assert.equal(forecast([1, 2, 3, 4, 5])?.mae, 2.5);
    await act("a", "withdraw", { key: menu.id, version: 1 });
    assert.equal((await act("b", "meals")).menus.length, 0);
  },
);
test(
  "Map hides small groups, private choices and individual identities",
  local,
  async () => {
    const args = { block: "QC 1", choice: "Mess", shared: true };
    for (const key of ["1", "2", "3", "4", "5"])
      await act(key, "feedback", { ...args, shared: key !== "5" });
    assert.deepEqual(await act("6", "density"), []);
    await act("5", "feedback", args);
    const areas = await act("6", "density");
    assert.equal(areas.length, 1);
    assert.equal(areas[0].count, 5);
    assert.deepEqual(Object.keys(areas[0]).sort(), ["count", "points"]);
  },
);
test(
  "GateSync enforces reviewer, curfew, final seat and private pickup codes",
  local,
  async () => {
    process.env.CAMPUS_REVIEWERS = "reviewer:KP25D";
    const t = Date.now(),
      slot = {
        pin,
        gate: "Public gate",
        route: "Reviewed route",
        walk: 5,
        capacity: 1,
        start: t + 5000,
        end: t + 1800000,
        curfew: t + 3600000,
      };
    await assert.rejects(act("b", "slot", slot));
    await assert.rejects(
      act("reviewer", "slot", { ...slot, curfew: slot.end }),
    );
    const key = (await act("reviewer", "slot", slot)).id;
    await assert.rejects(act("a", "reserve", { key, version: 0, eta: 80 }));
    const results = await Promise.allSettled(
      ["a", "b"].map((u) => act(u, "reserve", { key, version: 0, eta: 10 })),
    );
    assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
    const slots = await Promise.all(
      ["a", "b"].map(async (u) => (await act(u, "slots")).slots[0]),
    );
    assert.equal(slots.filter((x) => x.code).length, 1);
    assert.equal(slots[0].used, 1);
    assert.equal(slots[0].reservations, undefined);
    await assert.rejects(act("c", "reserve", { key, version: 1, eta: 10 }));
  },
);
test(
  "Catering rejects stale, another owner's and over-budget quotes",
  local,
  async () => {
    const deadline = Date.now() + 3600000;
    const { id: key } = await act("a", "event", {
      title: "Meeting",
      venue: "Hall",
      budget: 1000,
      deadline,
      veg: 2,
      nonveg: 4,
      needs: "Separate boxes",
    });
    const quote = {
      key,
      version: 0,
      supplier: "Kitchen",
      capacity: 6,
      price: 1100,
      arrival: deadline - 60000,
      terms: "Written",
      meets: true,
    };
    await assert.rejects(act("b", "quote", quote));
    await act("a", "quote", quote);
    await assert.rejects(act("a", "quote", quote));
    const bad = (await act("a", "events"))[0].quotes[0];
    await assert.rejects(
      act("a", "select", { key, choice: bad.id, version: 1 }),
    );
    await act("a", "quote", { ...quote, version: 1, price: 900 });
    const good = (await act("a", "events"))[0].quotes[0];
    await act("a", "select", { key, version: 2, choice: good.id });
    await act("a", "delivered", { key, version: 3, received: true });
    await act("a", "rating", {
      key,
      version: 4,
      quality: 4,
      timing: 3,
      value: 5,
    });
    assert.equal((await act("a", "events"))[0].phase, "Rated");
  },
);
test(
  "Dineout validates current terms and prevents duplicate reports",
  local,
  async () => {
    let terms = "Lunch only";
    const food = async () => ({
      restaurants: [
        { id: "k", name: "kitchen", offers: [{ offerTitle: terms }] },
      ],
    });
    const args = { query: "cafe", pin };
    const results: any = await campus("u", { action: "dining", ...args }, food);
    const visit = {
      action: "visit",
      ...args,
      signature: results[0].offers[0].signature,
      guests: 2,
      spend: 400,
      outcome: "Declined",
    };
    terms = "Dinner only";
    await assert.rejects(campus("u", visit, food), /changed/);
    terms = "Lunch only";
    await campus("u", visit, food);
    await assert.rejects(campus("u", visit, food), /Already/);
  },
);
test("Live dish discovery uses the chosen address and filters unavailable items", async () => {
  const result: any = await run(
    "u",
    { op: "dishes", query: "rice", addressId: "saved" },
    async (name, args: any) => {
      assert.equal(name, "search_menu");
      assert.equal(args.addressId, "saved");
      const item = {
        name: "rice",
        menu_item_id: "i",
        restaurant_id: "k",
        restaurant_name: "cafe",
        price: 59,
        inStock: 1,
      };
      return {
        items: [
          item,
          { ...item, inStock: 0 },
          { ...item, addons: [{ minAddons: 1 }] },
          { ...item, hasVariants: true },
        ],
      };
    },
  );
  assert.equal(result.items.length, 1);
  assert.equal(result.items[0].price, 5900);
});
test.after(async () => {
  await prisma.$disconnect();
});
