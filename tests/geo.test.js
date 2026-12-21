import kiit from "../data/kiit.json" with { type: "json" };
import test from "node:test";
import assert from "node:assert/strict";
import { nearby, valid } from "../frontend/geo.js";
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
import { rankGates } from "../frontend/routes.js";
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
