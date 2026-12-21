import { indexPlace } from "./spatial.js";
import { readFileSync } from "node:fs";
import { z } from "zod";
import kinks from "@turf/kinks";
import kiit from "../data/kiit.json" with { type: "json" };
const id = z.string().regex(/^[a-zA-Z0-9_-]{1,48}$/);
const name = z
  .string()
  .trim()
  .min(1)
  .max(100)
  .regex(/^[^<>&"]+$/);
export const point = z.tuple([
  z.number().min(-90).max(90),
  z.number().min(-180).max(180),
]);
const ring = z
  .array(point)
  .min(4)
  .max(500)
  .refine(
    (r) =>
      String(r[0]) === String(r.at(-1)) &&
      new Set(r.map(String)).size >= 3 &&
      !kinks({ type: "Polygon", coordinates: [r] }).features.length &&
      Math.abs(
        r.slice(1).reduce((a, [x, y], i) => a + x * r[i][1] - y * r[i][0], 0),
      ) > 1e-12,
  );
const place = z.object({
  id,
  name,
  kind: z.enum([
    "hostel",
    "gate",
    "pickup",
    "academic",
    "zone",
    "university",
    "campus",
    "mess",
    "cafeteria",
    "venue",
    "restaurant",
    "restricted",
    "delivery",
  ]),
  point: point.optional(),
  aliases: z.array(name).default([]),
  boundary: ring.optional(),
  legacy: z.boolean().optional(),
  parent: id.optional(),
  mess: id.optional(),
});
export function ingest(db, raw) {
  const {
    university: u,
    campus: c,
    places,
    source,
    date,
  } = z
    .object({
      university: z.object({ id, name, state: name, city: name }),
      campus: z.object({ id, name }),
      places: z.array(place),
      source: z.url({ protocol: /^https$/ }),
      date: z.iso.date(),
    })
    .parse(raw);
  if (new Set(places.map((p) => p.id)).size !== places.length)
    throw Error("Repeated ID");
  db.prepare(
    "INSERT INTO universities VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,state=excluded.state,city=excluded.city",
  ).run(u.id, u.name, u.state, u.city);
  if (
    !db
      .prepare(
        "INSERT INTO campuses VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name WHERE university=excluded.university",
      )
      .run(c.id, u.id, c.name).changes
  )
    throw Error("Campus conflict");
  for (const { id, kind, name, ...p } of places) {
    const old = db.prepare("SELECT * FROM places WHERE id=?").get(id);
    if (old && (old.campus !== c.id || old.kind !== kind))
      throw Error("Location conflict");
    if (old)
      p.aliases = [
        ...new Set([
          ...p.aliases,
          ...JSON.parse(old.info).aliases,
          ...(old.name === name ? [] : [old.name]),
        ]),
      ];
    const info = {
      ...p,
      source,
      date,
      status: p.legacy ? "confirm" : "directory",
      precision: p.point ? "navigation pin" : "unknown",
      confidence: p.legacy ? "unknown" : "source listed",
    };
    db.prepare(
      "INSERT INTO places VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,info=excluded.info",
    ).run(id, c.id, kind, name, JSON.stringify(info));
    if (db.prepare("PRAGMA user_version").get().user_version >= 5)
      indexPlace(db, id, p.point);
  }
}
export const directory = (db) =>
  db
    .prepare(
      "SELECT p.*,pol.body policy,c.name campusName,u.id university,u.name universityName,u.city,u.state FROM places p LEFT JOIN campus_policies pol ON pol.place=p.id JOIN campuses c ON c.id=p.campus JOIN universities u ON u.id=c.university ORDER BY p.rowid",
    )
    .all()
    .map(({ info, policy, ...x }) => ({
      ...x,
      ...JSON.parse(info),
      policy: JSON.parse(policy),
    }));
export function resolve(db, value) {
  const norm = (x) =>
    x
      .toLowerCase()
      .replace(/block/g, "")
      .replace(/[^a-z0-9]/g, "");
  const rows = directory(db).filter((r) => r.kind === "hostel");
  const match = rows.filter((r) =>
    [r.name, ...r.aliases].some((v) => norm(v) === norm(value)),
  );
  return (
    rows.find((r) => r.id === value)?.id ??
    (match.length === 1 ? match[0].id : null)
  );
}
export function migrate(db) {
  if (db.prepare("PRAGMA user_version").get().user_version >= 4) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    db.exec(
      readFileSync(new URL("../migrations/004.sql", import.meta.url), "utf8"),
    );
    ingest(db, kiit);
    for (const r of db.prepare("SELECT * FROM menus").all())
      db.prepare("INSERT INTO menu_copy VALUES(?,?,?,?,?,?)").run(
        r.user,
        resolve(db, r.hostel),
        r.date,
        r.meal,
        r.menu,
        r.count,
      );
    db.exec(
      "DROP TABLE menus; ALTER TABLE menu_copy RENAME TO menus; CREATE TABLE shared(user INTEGER,hostel TEXT,date TEXT,meal TEXT,PRIMARY KEY(user,hostel,date,meal),FOREIGN KEY(user,hostel,date,meal) REFERENCES menus ON DELETE CASCADE)",
    );
    for (const r of db.prepare("SELECT * FROM old_shared").all())
      db.prepare("INSERT INTO shared VALUES(?,?,?,?)").run(
        r.user,
        resolve(db, r.hostel),
        r.date,
        r.meal,
      );
    db.exec("DROP TABLE old_shared; PRAGMA user_version=4; COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
import academic from "../data/academic.json" with { type: "json" };
import cafeterias from "../data/cafeterias.json" with { type: "json" };
export function sites(db) {
  if (db.prepare("PRAGMA user_version").get().user_version >= 9) return;
  db.exec("BEGIN IMMEDIATE");
  try {
    for (const p of academic.places) {
      const campus =
        p.kind === "campus"
          ? { id: "site-" + p.id, name: p.name }
          : academic.campus;
      ingest(db, { ...academic, campus, places: [p] });
    }
    ingest(db, cafeterias);
    db.exec("PRAGMA user_version=9; COMMIT");
  } catch (e) {
    db.exec("ROLLBACK");
    throw e;
  }
}
