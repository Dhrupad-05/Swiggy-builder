import { z } from "zod";
import { point, directory } from "./registry.js";
import { rankGates } from "../public/routes.js";
import { fail } from "./account.js";
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
export const policy = z
  .object({
    allowed: z.boolean(),
    days: z.array(z.enum(["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"])),
    open: time,
    close: time,
    curfew: time,
    capacity: z.number().int().min(1).max(300),
    paths: z
      .array(
        z.object({ from: z.string(), line: z.array(point).min(2).max(250) }),
      )
      .default([]),
  })
  .refine((x) => x.open < x.close);
export function loads(db) {
  return Object.fromEntries(
    db
      .prepare("SELECT slot,count(*) n FROM reservations GROUP BY slot")
      .all()
      .map((r) => [r.slot, r.n]),
  );
}
export function reserve(db, state, eta) {
  const pick = rankGates(directory(db), state, eta, loads(db)).find(
    (x) => x.id === state.pickupId,
  );
  if (!pick || pick.reason)
    fail(409, pick?.reason || "Choose an approved pickup.");
  db.prepare("INSERT INTO reservations VALUES(?,?)").run(
    state.request,
    pick.slot,
  );
  return pick;
}
