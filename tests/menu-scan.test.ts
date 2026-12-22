import { test } from "node:test";
import assert from "node:assert/strict";
import { mealDate, readMeals } from "../lib/menu-scan";
test("OCR keeps Sunday at the end of the selected Monday-based week", () => {
  assert.equal(mealDate("2026-12-22", "Sun"), "2026-12-27");
  assert.equal(mealDate("2027-01-03", "Mon"), "2026-12-28");
});
test("OCR supports snack labels, weekday headings and aligned tables", () => {
  assert.deepEqual(
    readMeals("Monday Lunch Rice and Dal\nEvening Snacks: Samosa"),
    [
      { day: "Mon", meal: "Lunch", menu: "Rice and Dal" },
      { day: "Mon", meal: "Snacks", menu: "Samosa" },
    ],
  );
  const rows = readMeals(
    "Day | Breakfast | Lunch | Snacks | Dinner\nSUN | Idli | Dal | Tea | Roti\nMON   Poha   Rajma   Juice   Rice",
  );
  assert.equal(rows.length, 8);
  assert.deepEqual(rows[2], { day: "Sun", meal: "Snacks", menu: "Tea" });
  assert.equal(rows[7].menu, "Rice");
});
test("OCR skips incomplete tables rather than guessing the meal", () => {
  assert.deepEqual(
    readMeals("Breakfast   Lunch   Dinner\nTuesday   Poha   Curry"),
    [],
  );
});
