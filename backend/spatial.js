import {
  latLngToCell,
  gridDisk,
  cellToChildren,
  cellToParent,
  cellToBoundary,
} from "h3-js";
import { readFileSync } from "node:fs";
export function cellInfo(point, res = 9) {
  if (!Number.isInteger(res) || res < 7 || res > 11)
    throw Error("Invalid resolution");
  const cell = latLngToCell(...point, res);
  return {
    cell,
    boundary: cellToBoundary(cell),
    parent: cellToParent(cell, res - 1),
    children: cellToChildren(cell, res + 1),
    neighbors: gridDisk(cell, 1),
  };
}
export function indexPlace(db, id, point) {
  db.prepare("DELETE FROM h3_cells WHERE place=?").run(id);
  if (point)
    for (let res = 7; res <= 11; res++)
      db.prepare("INSERT INTO h3_cells VALUES(?,?,?)").run(
        id,
        res,
        latLngToCell(...point, res),
      );
}
export function spatial(db) {
  if (db.prepare("PRAGMA user_version").get().user_version >= 5) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(
      readFileSync(new URL("../migrations/005.sql", import.meta.url), "utf8"),
    );
    for (const x of db.prepare("SELECT id, info FROM places").all())
      indexPlace(db, x.id, JSON.parse(x.info).point);
    db.exec("PRAGMA user_version=5; COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
