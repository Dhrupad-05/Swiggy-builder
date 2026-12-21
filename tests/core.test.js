import test from "node:test";
import assert from "node:assert/strict";
import * as m from "../frontend/model.js";
test("0 cart, coupon and single kitchen", () => {
  assert.equal(m.change({ 1: 1 }, 0, 1), null);
  assert.deepEqual(m.change({ 1: 1 }, 1, -1), {});
  assert.equal(m.bill({ 4: 1 }).total, 365);
  assert.equal(m.bill({ 4: 1 }, true).total, 345);
  assert.equal(m.bill({ 7: 1 }, true).discount, 0);
});
test("M1 Mess+ forecast and protein value", () => {
  assert.equal(m.forecast("Thu", "Dinner", "KP 7", {}).expected, 135);
  assert.equal(
    m.forecast("Thu", "Dinner", "KP 7", { "KP 7/Thu/Dinner": [30] }).expected,
    100,
  );
  assert.equal(m.value({ protein: 25 }, 65), 38.5);
});
test("M2 GateSync pickup slots and curfew", () => {
  let s = { now: "20:25", walk: 6, curfew: "21:00", slots: 1 };
  assert.equal(m.gate(s, 25).leave, "20:42");
  assert.ok(m.gate(s, 31).reason);
  assert.ok(m.gate({ ...s, pool: true, slots: 0 }, 12).reason);
  assert.ok(m.gate({ ...s, zone: "Hostel hub" }, 12).reason);
});
test("M3 BudgetLock and alternative quotes", () => {
  assert.equal(m.over(m.bill({ 4: 1 }).total, 350), 15);
  assert.equal(m.over(m.bill({ 4: 1 }, true).total, 350), 0);
  assert.equal(m.over(350, 350), 0);
});
test("M4 Bulk meal quotes, capacity and event reviews", () => {
  const s = {
    v: 150,
    n: 100,
    fund: 30000,
    start: "10:30",
    by: "13:00",
    reviews: {},
  };
  assert.equal(m.quoteEvent(s, 1).reason, "Capacity exceeded");
  assert.equal(m.quoteEvent(s, 0).total, 24715);
  assert.equal(
    m.quoteEvent({ ...s, by: "10:45" }, 0).reason,
    "Too little lead time",
  );
});
test("M5 Dineout eligibility and merchant acknowledgement", () => {
  const s = { amount: 1700, people: 5, week: "Weekday", visit: "17:00" };
  assert.equal(m.deal(s).save, 250);
  assert.equal(m.deal({ ...s, week: "Weekend" }).save, 0);
  assert.equal(m.deal({ ...s, people: 7 }).save, 0);
});
test("Only display unambiguous live prices", () => {
  assert.equal(m.payable([{ to_pay: "₹350.50" }]), 350.5);
  assert.equal(m.payable({ to_pay: 35000 }), null);
});
test("Peak picks filter slow dishes and skip existing menu items", () => {
  assert.deepEqual(
    m.suggested(m.menu, true, "Rice, dal makhani").map((d) => d.id),
    [0, 1, 3, 5, 7, 8, 9],
  );
});
test("Food search handles crossed terms and fees", () => {
  assert.equal(m.findFood("house butter", "", "Fastest")[0].id, 0);
  assert.equal(
    m.findFood(
      "",
      "Curry House",
      "Lowest total",
      (d) => m.bill({ [d.id]: 1 }).total,
    )[0].name,
    "Egg curry",
  );
});
test("Slot backtest only predicts unseen weeks", () => {
  const key = "KP 7/Thu/Dinner";
  const f = m.forecast("Thu", "Dinner", "KP 7", { [key]: [105, 140] });
  assert.deepEqual(f.comparison, { mae: 15, naive: 35, n: 1, under: 1 });
  assert.equal(
    m.forecast("Thu", "Lunch", "KP 7", { [key]: [105, 140] }).comparison,
    null,
  );
});
test("Shared capacity is scoped to pickup day, time and zone", () => {
  const s = {
    day: "Thu",
    zone: "Main gate",
    now: "20:00",
    walk: 6,
    curfew: "21:00",
    pool: true,
    slots: 1,
    reserved: { "Thu/Main gate/20:30": 1 },
  };
  assert.equal(m.gate(s, 20).free, 0);
  assert.equal(m.gate({ ...s, delay: "15" }, 20).reason, "");
  assert.equal(m.gate({ ...s, day: "Sat" }, 20).free, 1);
  assert.ok(m.gate({ ...s, delay: "30" }, 20).reason);
});
test("Budget repairs preserve vegetarian meals, check curfew and respect equality", () => {
  const s = {
    cart: { 4: 1 },
    limit: 345,
    lock: true,
    now: "20:25",
    curfew: "21:00",
    walk: 6,
  };
  const fixes = m.rescue(s, false);
  assert.equal(fixes[0].total, 345);
  assert.ok(fixes.slice(1).every((x) => m.menu[x.act.split(":")[1]].veg));
  assert.deepEqual(m.rescue({ ...s, limit: 10 }, false), []);
});
test("Catering quote reconciles at the 200 portion boundary", () => {
  const s = {
    v: 200,
    n: 0,
    reviews: {},
    fund: 30000,
    start: "09:00",
    by: "13:00",
  };
  const x = m.quoteEvent(s, 0);
  assert.equal(x.discount, 900);
  assert.equal(m.quoteEvent({ ...s, v: 199 }, 0).discount, 0);
  assert.match(m.quoteText({ ...x, ...s }), /Total ₹17400/);
});
test("Offer decisions bind to the original terms and block duplicate logging", () => {
  const s = {
    restaurant: "Curry House",
    week: "Weekday",
    amount: 750,
    visit: "18:30",
    people: 4,
    stacking: "No",
    ack: "Confirmed",
  };
  s.ackKey = m.deal(s).key;
  assert.ok(m.canRespond(s, "Recorded"));
  assert.ok(!m.canRespond({ ...s, amount: 760 }, "Recorded"));
  assert.ok(!m.canRespond({ ...s, ack: "Recorded" }, "Recorded"));
});
import demo from "../data/demo.json" with { type: "json" };
test("Browser previews match Python checkout inputs", () => {
  assert.deepEqual(m.menu, demo.menu);
  assert.deepEqual(m.partners, demo.partners);
});
test("Hostel Group Orders splits fees and matches combined total", () => {
  const gb = m.groupBill(
    [
      { name: "You", room: "Host", items: { 0: 1 } },
      { name: "Aarav", room: "304", items: { 5: 1 } },
      { name: "Riya", room: "312", items: { 8: 1 } },
    ],
    true,
    true,
  );
  assert.equal(gb.shop, "Curry House");
  assert.equal(gb.shares.length, 3);
  assert.equal(
    gb.shares.reduce((a, s) => a + s.pay, 0),
    gb.bill.total,
  );
  assert.ok(gb.savedVsSolo > 0);
});
