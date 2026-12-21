import { cellToChildren } from "h3-js";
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
import { nearby, valid } from "../public/geo.js";
test("Overlaps, poor accuracy and remote positions require correction", () => {
  const campus = {
    kind: "campus",
    campus: "a",
    boundary: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
  };
  assert.equal(nearby([campus, campus], [0.3, 0.4]).confidence, "Ambiguous");
  assert.equal(nearby([], [0, 0], 90).confidence, "Low accuracy");
  assert(!valid([null, 0]));
  assert.equal(nearby(kiit.places, [0, 0]).points.length, 0);
});
import { cellInfo } from "../backend/spatial.js";
test("Grid hierarchy, index and privacy threshold", () => {
  const db = open(":memory:");
  const point = kiit.places[1].point,
    x = cellInfo(point, 9);
  assert(cellToChildren(x.parent, 9).includes(x.cell));
  assert.notEqual(x.parent, cellInfo(point, 8).cell);
  assert(x.neighbors.includes(x.cell));
  assert.equal(db.prepare("SELECT count(*) n FROM h3_cells").get().n, 270);
  for (let i = 1; i <= 5; i++) {
    db.prepare("INSERT INTO users VALUES(?,?,?,?)").run(i, String(i), "", "");
    db.prepare("INSERT INTO signals VALUES(?,?,?,?,?,1)").run(
      i,
      "kn101",
      "2025-01-01",
      "Dinner",
      '{"purchase":1}',
    );
    assert.equal(
      db.prepare("SELECT * FROM demand_aggregates").all().length,
      Number(i === 5),
    );
  }
});
import { rankGates } from "../public/routes.js";
test("Unreviewed paths, restrictions and shared capacity fail closed", () => {
  const a = { id: "a", campus: "test", kind: "hostel", point: [0, 0] },
    b = {
      id: "b",
      campus: "test",
      kind: "gate",
      point: [0, 0.001],
      policy: {
        allowed: true,
        days: ["Thu"],
        capacity: 1,
        curfew: "21:00",
        open: "08:00",
        close: "22:00",
      },
    };
  const rows = [a, b],
    run = (used) =>
      rankGates(
        rows,
        { hostel: "a", now: "19:00", day: "Thu", curfew: "22:00" },
        20,
        used,
      )[0];
  assert.match(run().reason, /Estimate/);
  b.policy.paths = [{ from: "a", line: [a.point, b.point] }];
  assert.equal(run().reason, "");
  assert.match(run({ [run().slot]: 1 }).reason, /slots/);
  rows.push({
    campus: "test",
    kind: "restricted",
    boundary: [
      [-1, 0.0005],
      [1, 0.0005],
      [1, 0.0006],
      [-1, 0.0005],
    ],
  });
  assert.equal(run().reason, "Restricted");
});
