import { open } from "../backend/database.js";
import { directory, resolve, ingest } from "../backend/registry.js";
import test from "node:test";
import assert from "node:assert/strict";
import kiit from "../data/kiit.json" with { type: "json" };
test("Source pins, aliases, duplicates and legacy", () => {
  const db = open(":memory:");
  ingest(db, kiit);
  const rows = directory(db).filter((x) => !x.legacy);
  assert.equal(rows.length, 54);
  assert.equal(new Set(rows.map((x) => String(x.point))).size, 49);
  for (const row of rows) assert.equal(resolve(db, row.aliases[0]), row.id);
  assert.equal(resolve(db, "KP-7"), "legacy7");
  assert.equal(resolve(db, "QC 13"), null);
});
