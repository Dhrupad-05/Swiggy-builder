import { manage, role } from "./admin.js";
import { models, feedback } from "./learning.js";
import { reserve, loads } from "./pickups.js";
import { resolve, directory } from "./registry.js";
import { z } from "zod";
import { randomInt } from "node:crypto";
import { open } from "./database.js";
import { authenticate, current, fail, throttle } from "./account.js";
import { scan } from "./ocr.js";
import { report } from "./forecast.js";
import * as M from "../public/model.js";
const db = open();
const int = (min, max) => z.number().int().min(min).max(max);
const time = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/);
const slot = {
  hostel: z
    .string()
    .max(100)
    .transform((v) => resolve(db, v))
    .pipe(z.string()),
  meal: z.enum(["Breakfast", "Lunch", "Dinner"]),
};
const menuSchema = z.object({
  pickup: z.string().optional(),
  restaurant: z.string().optional(),
  ...slot,
  shared: z.boolean().default(false),
  date: z.iso.date(),
  menu: z.string().trim().min(3).max(600),
  count: int(0, 10000).nullable(),
});
const cart = z.record(z.string().regex(/^(?:[0-9]|1[01])$/), int(1, 20));
const uuid = z.string().uuid();
const checkout = z.object({
  pickupId: z.string().max(48).optional(),
  ...slot,
  cart,
  day: z.enum(M.days),
  walk: int(1, 60),
  zone: z.enum(["Main gate", "Hostel hub"]),
  now: time,
  curfew: time,
  pool: z.boolean(),
  permit: z.boolean(),
  slots: int(0, 10),
  delay: z.union([z.literal(0), z.literal(15), z.literal(30)]),
  lock: z.boolean(),
  limit: int(1, 100000),
  offer: z.boolean(),
  request: uuid,
});
function kitchen(c) {
  const ids = Object.keys(c);
  if (new Set(ids.map((k) => M.menu[k].shop)).size > 1)
    fail(422, "Choose one kitchen.");
  return ids;
}
function records(user, kind) {
  return db
    .prepare(
      "SELECT id,body FROM records WHERE user=? AND kind=? ORDER BY id DESC LIMIT 500",
    )
    .all(user, kind)
    .map((r) => ({ ...JSON.parse(r.body), id: r.id }));
}
function find(user, kind, id) {
  const row = db
    .prepare("SELECT body FROM records WHERE user=? AND kind=? AND id=?")
    .get(user, kind, int(1, Number.MAX_SAFE_INTEGER).parse(id));
  if (!row) fail(404, "Record not found.");
  return JSON.parse(row.body);
}
function save(user, kind, request, body) {
  db.prepare(
    "INSERT INTO records(user,kind,request,body) VALUES (?,?,?,?)",
  ).run(user, kind, request, JSON.stringify(body));
}
function update(user, id, body) {
  db.prepare("UPDATE records SET body=? WHERE user=? AND id=?").run(
    JSON.stringify(body),
    user,
    id,
  );
}
function list(user) {
  return db
    .prepare(
      "SELECT hostel,date,meal,menu,count FROM menus WHERE user=? ORDER BY date DESC,meal",
    )
    .all(user);
}
function budget(user) {
  const b = db
    .prepare("SELECT ceiling,locked FROM budgets WHERE user=?")
    .get(user);
  return b ? { limit: b.ceiling, lock: !!b.locked } : null;
}
function summary(user) {
  const orders = records(user, "order");
  const reserved = {};
  for (const o of orders)
    if (o.slot) reserved[o.slot] = (reserved[o.slot] || 0) + 1;
  const menus = db
    .prepare(
      "SELECT hostel,date,meal,menu,count,shared.user IS NOT NULL AS shared FROM menus LEFT JOIN shared USING(user,hostel,date,meal) WHERE menus.user=? ORDER BY date DESC,meal",
    )
    .all(user)
    .map((x) => ({ ...x, shared: !!x.shared }));
  const sharedEntries = db
    .prepare(
      "SELECT DISTINCT hostel,date,meal,menu FROM menus JOIN shared USING(user,hostel,date,meal) WHERE menus.user<>? ORDER BY date DESC LIMIT 30",
    )
    .all(user);
  const reviews = {},
    honour = {};
  const events = records(user, "event");
  for (const e of events) if (e.ratings) (reviews[e.i] ??= []).push(e.ratings);
  for (const r of records(user, "visit"))
    if (r.outcome != null) (honour[r.restaurant] ??= []).push(r.outcome);
  return {
    ...budget(user),
    access: role(db, user),
    approved: db
      .prepare(
        "SELECT place hostel,date,meal,menu FROM approved ORDER BY date DESC LIMIT 100",
      )
      .all(),
    sharedEntries,
    orders: orders.slice(0, 6),
    reserved,
    loads: loads(db),
    entries: menus,
    reviews,
    honour,
    event: events.find((e) => e.stage < 3) || null,
    cart: JSON.parse(
      db.prepare("SELECT body FROM carts WHERE user=?").get(user)?.body || "{}",
    ),
  };
}
function action(user, op, input) {
  if (op === "manage") return manage(db, user, input);
  if (op === "feedback") return feedback(db, user, input, slot);
  if (op === "versions")
    return db
      .prepare(
        "SELECT * FROM versions WHERE user=? ORDER BY rowid DESC LIMIT 30",
      )
      .all(user);
  if (op === "preference") {
    const id = slot.hostel.parse(input.hostel);
    db.prepare("INSERT OR REPLACE INTO preferences VALUES(?,?)").run(user, id);
    return { ok: true };
  }
  if (op === "budget") {
    const { limit, lock } = z
      .object({ limit: int(1, 100000), lock: z.boolean() })
      .parse(input);
    db.prepare("INSERT OR REPLACE INTO budgets VALUES (?,?,?)").run(
      user,
      limit,
      Number(lock),
    );
    return { limit, lock };
  }
  if (op === "cart") {
    const c = cart.parse(input.cart);
    kitchen(c);
    db.prepare("INSERT OR REPLACE INTO carts VALUES (?,?)").run(
      user,
      JSON.stringify(c),
    );
    return { ok: true };
  }
  if (
    ["order", "event", "visit"].includes(op) &&
    db
      .prepare("SELECT id FROM records WHERE user=? AND kind=? AND request=?")
      .get(user, op, uuid.parse(input.request))
  )
    return summary(user);
  switch (op) {
    case "order": {
      const s = checkout.parse(input),
        ids = kitchen(s.cart);
      if (!ids.length) fail(422, "Empty cart.");
      const { total } = M.bill(s.cart, s.offer, s.pool);
      const saved = budget(user);
      if (saved?.lock && total > saved.limit)
        fail(409, "Above saved account limit. Refresh the budget.");
      if (s.lock && total > s.limit) fail(409, "Budget exceeded.");
      if (s.pickupId && !s.pool) fail(409, "Shared pickup required");
      const g = s.pickupId
        ? reserve(db, s, M.menu[ids[0]].eta)
        : M.gate(
            { ...s, reserved: summary(user).reserved },
            M.menu[ids[0]].eta,
          );
      if (g.reason) fail(409, g.reason);
      const code = String(randomInt(1000, 10000));
      save(user, op, s.request, {
        status: 0,
        total,
        slot: s.pool ? g.slot : null,
        code,
        items: ids.map((k) => s.cart[k] + " × " + M.menu[k].name).join(", "),
        pickup: [
          s.day,
          directory(db).find((p) => p.id === s.hostel).name,
          g.name || s.zone,
          "Leave " + g.leave,
          "Collect " + g.arrival,
          "Demo code " + code,
        ].join(" · "),
      });
      db.prepare("DELETE FROM carts WHERE user=?").run(user);
      break;
    }
    case "advance": {
      const o = find(user, "order", input.id);
      if (o.status !== input.status || o.status >= 2)
        fail(409, "Refresh order status.");
      if (o.status === 1 && o.code !== input.code)
        fail(422, "Incorrect pickup code.");
      o.status++;
      update(user, input.id, o);
      break;
    }
    case "menu": {
      const row = menuSchema.parse(input);
      const { hostel, date, meal, menu, count } = row;
      const today = new Date(Date.now() + 19800000).toISOString().slice(0, 10);
      if (count !== null && date >= today)
        fail(422, "Use a completed day for observed orders.");
      const rows = list(user);
      if (
        rows.length >= 300 &&
        !rows.some(
          (x) => x.hostel === hostel && x.date === date && x.meal === meal,
        )
      )
        fail(409, "Remove an older entry first.");
      db.prepare("INSERT OR REPLACE INTO menus VALUES (?,?,?,?,?,?)").run(
        user,
        hostel,
        date,
        meal,
        menu,
        count,
      );
      if (row.shared)
        db.prepare("INSERT INTO shared VALUES (?,?,?,?)").run(
          user,
          hostel,
          date,
          meal,
        );
      break;
    }
    case "remove": {
      const { hostel, date, meal } = menuSchema
        .pick({ hostel: true, date: true, meal: true })
        .parse(input);
      db.prepare(
        "DELETE FROM menus WHERE user=? AND hostel=? AND date=? AND meal=?",
      ).run(user, hostel, date, meal);
      db.prepare(
        "DELETE FROM versions WHERE user=? AND place=? AND date=? AND meal=?",
      ).run(user, hostel, date, meal);
      break;
    }
    case "forecast": {
      const target = menuSchema.parse(input);
      return {
        ...report(list(user), target),
        models: models(db, user, target),
      };
    }
    case "event": {
      const s = z
        .object({
          i: int(0, 2),
          v: int(0, 500),
          n: int(0, 500),
          fund: int(1, 500000),
          start: time,
          by: time,
          venue: z.enum(["Auditorium", "Sports ground", "Main gate"]),
        })
        .parse(input);
      const profile = summary(user);
      if (profile.event) fail(409, "Finish the current event first.");
      const q = M.quoteEvent({ ...s, reviews: profile.reviews }, s.i);
      if (q.reason) fail(422, q.reason);
      const backup =
        M.partners
          .map((_, i) => M.quoteEvent({ ...s, reviews: profile.reviews }, i))
          .find((other) => other.i !== s.i && !other.reason)?.name ||
        "No other eligible kitchen";
      save(user, op, input.request, { ...s, ...q, backup, stage: 0 });
      break;
    }
    case "stage": {
      const x = find(user, "event", input.id);
      if (x.stage !== input.stage || x.stage >= 3)
        fail(409, "Refresh the event.");
      if (input.cancel === true && x.stage < 2) x.stage = 4;
      else {
        if (x.stage === 2)
          x.ratings = z
            .array(z.coerce.number().int().min(1).max(5))
            .length(7)
            .parse(input.ratings);
        x.stage++;
      }
      update(user, input.id, x);
      break;
    }
    case "visit": {
      const d = z
        .object({
          restaurant: z.enum(M.partners.map((p) => p[0])),
          week: z.enum(["Weekday", "Weekend"]),
          visit: time,
          amount: int(1, 100000),
          people: int(1, 100),
          stacking: z.enum(["Yes", "No"]),
          outcome: int(0, 1),
        })
        .parse(input);
      const offer = M.deal(d);
      if (
        offer.reason ||
        input.ackKey !== offer.key ||
        input.ack !== "Confirmed"
      )
        fail(409, "Offer conditions changed.");
      save(user, op, input.request, d);
      break;
    }
    default:
      fail(404, "Unknown operation");
  }
  return summary(user);
}
async function read(req, max) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > max) fail(413, "File or request too large.");
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
export async function campus(req, res, op) {
  const json = (code, payload) =>
    res
      .writeHead(code, { "Content-Type": "application/json" })
      .end(JSON.stringify(payload));
  try {
    const { student, token } = current(db, req);
    if (op === "density" && req.method === "GET")
      return json(
        200,
        db
          .prepare(
            "SELECT cell,month,purchases FROM demand_aggregates WHERE month=strftime('%Y-%m','now','+330 minutes')",
          )
          .all(),
      );
    if (op === "directory" && req.method === "GET")
      return json(200, directory(db));
    if (op === "me" && req.method === "GET")
      return json(
        200,
        student
          ? {
              name: student.name,
              hostel: db
                .prepare("SELECT hostel FROM preferences WHERE user=?")
                .get(student.id)?.hostel,
              ...summary(student.id),
            }
          : { name: null },
      );
    if (
      req.method !== "POST" ||
      req.headers.origin !== "http://" + req.headers.host
    )
      fail(403, "Use this app on localhost.");
    if (
      req.headers["x-campus-user"] &&
      req.headers["x-campus-user"] !== student?.name
    )
      fail(409, "Your account changed. Refresh this page.");
    const login = ["login", "register", "logout"].includes(op);
    if (!login && !student) fail(401, "Please sign in again.");
    if (op === "scan") {
      throttle("scan" + student.id, 6);
      if (
        !["image/jpeg", "image/png", "image/webp"].includes(
          req.headers["content-type"],
        )
      )
        fail(415, "Use a PNG, JPEG or WebP.");
      return json(200, await scan(await read(req, 5 * 1024 * 1024)));
    }
    if (req.headers["content-type"]?.split(";")[0] !== "application/json")
      fail(415, "Expected JSON.");
    const body = JSON.parse(
      (await read(req, op === "manage" ? 524288 : 16384)).toString(),
    );
    if (!body || Array.isArray(body) || typeof body !== "object")
      fail(400, "Invalid request.");
    if (login)
      return json(200, await authenticate(db, req, res, op, body, token));
    if (op === "manage" || op === "feedback") throttle(op + student.id, 40);
    if (op === "forecast") throttle("forecast" + student.id, 60);
    db.exec("BEGIN IMMEDIATE");
    let result;
    try {
      result = action(student.id, op, body);
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
    return json(200, result);
  } catch (err) {
    if (err instanceof z.ZodError || err instanceof SyntaxError)
      return json(400, { error: "Check the supplied fields and try again." });
    return json(err.status || 500, {
      error: err.status ? err.message : "Cannot complete this operation.",
    });
  }
}
