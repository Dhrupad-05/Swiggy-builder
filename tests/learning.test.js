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
import { open } from "../backend/database.js";
import { feedback, models } from "../backend/learning.js";
import { z } from "zod";
test("Feedback and reviewed observations train separate registered objectives", () => {
  const db = open(":memory:");
  db.exec("INSERT INTO users VALUES(1,'a','','')");
  for (let i = 1; i <= 15; i++) {
    const date = "2025-01-" + String(i).padStart(2, "0");
    feedback(
      db,
      1,
      {
        hostel: "kn101",
        meal: "Dinner",
        date,
        consent: false,
        ate: 1,
        side: 0,
        swiggy: 0,
        visit: 0,
        purchase: i % 2,
        satisfied: i % 2,
        quality: 3,
        spend: "",
      },
      { hostel: z.string(), meal: z.string() },
    );
    db.prepare("INSERT INTO observations VALUES(?,?,?,?,?,?,?)").run(
      "kn101",
      date,
      "Dinner",
      "Dal",
      i,
      "{}",
      "test",
    );
  }
  const results = models(db, 1, {
    hostel: "kn101",
    date: "2025-01-20",
    meal: "Dinner",
    menu: "Dal",
  });
  assert.equal(results.purchase.n, 15);
  assert.equal(results.hostel.n, 15);
  assert.equal(db.prepare("SELECT COUNT(*) n FROM models").get().n, 3);
});
