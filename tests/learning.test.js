import test from "node:test";
import assert from "node:assert/strict";
import { weekly } from "../public/weekly.js";
import { evaluate } from "../backend/learning.js";
test("Weekly segments tolerate columns and labels", () => {
  assert.equal(
    weekly(
      "Breakfast | Lunch | Dinner\nThursday | Poha | Dal | Rice\nFri Lunch: Chole Dinner: Roti",
    ).length,
    5,
  );
});
test("Personal probability and count metrics exclude target date and other hostels", () => {
  const rows = Array.from({ length: 20 }, (_, i) => ({
    hostel: "a",
    meal: "Dinner",
    date: "2025-01-" + String(i + 1).padStart(2, "0"),
    menu: i % 2 ? "Rice" : "Dal",
    count: i % 2,
  }));
  const target = rows[16];
  for (const b of [true, false]) {
    const r = evaluate([...rows, { ...rows[0], hostel: "b" }], target, b);
    assert.equal(r.n, 16);
    assert.equal(r.metrics.heldOut, 4);
    assert(Number.isFinite(r.metrics[b ? "brier" : "rmse"]));
    assert.equal(evaluate([], target, b).prediction, null);
  }
});
