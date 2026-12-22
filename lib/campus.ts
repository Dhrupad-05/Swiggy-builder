import { latLngToCell, cellToBoundary } from "h3-js";
import directory from "./hostels.json";
import { z } from "zod";
import { createHash, randomBytes, randomInt } from "node:crypto";
import { prisma } from "./db";
import { check } from "./model";
import { hostelKey } from "./location";
import type { session } from "./swiggy";
import type { CampusRecord } from "@prisma/client";

const db = prisma.campusRecord;
const label = z.string().trim().min(1).max(100),
  notes = z.string().trim().min(1).max(600);
const amount = z.number().int().positive().max(10000000);
const count = z.number().int().min(0).max(10000);
const point = z.object({
  latitude: z.number().min(-90).max(90),
  longitude: z.number().min(-180).max(180),
});
const meal = z.enum(["Breakfast", "Lunch", "Snacks", "Dinner"]);
const date = z.string().date();
const hash = (...parts: any[]) =>
  createHash("sha256").update(JSON.stringify(parts)).digest("hex");
const day = (d: string) => new Date(d + "T00:00:00Z").getUTCDay();
const today = () => new Date(Date.now() + 19800000).toISOString().slice(0, 10);
const future = z
  .number()
  .int()
  .refine((x) => x > Date.now() && x < Date.now() + 366 * 86400000);
const obj = (r: CampusRecord) => r.state as Record<string, any>;
const fields = (r: CampusRecord) => ({ key: r.id, version: r.version });
function role(uid: string, scope: string) {
  return (process.env.CAMPUS_REVIEWERS || "")
    .split(",")
    .some((x) => x.trim() === uid + ":" + scope);
}
export function forecast(samples: number[]) {
  if (samples.length < 4) return null;
  const predict = (a: number[]) => a.slice(-4).reduce((x, y) => x + y, 0) / 4;
  const errors = samples
    .slice(4)
    .map((x, i) => Math.abs(x - predict(samples.slice(0, i + 4))));
  return {
    expected: Math.round(predict(samples)),
    weeks: samples.length,
    mae: errors.length
      ? Number((errors.reduce((x, y) => x + y, 0) / errors.length).toFixed(1))
      : null,
  };
}

async function dining(uid: string, b: any, call: ReturnType<typeof session>) {
  if (b.action === "visits") {
    const history = await db.findMany({
      where: { owner: uid, kind: "visit" },
      orderBy: { updated: "desc" },
      take: 20,
    });
    return history.map((r) => ({ ...fields(r), ...obj(r) }));
  }
  const query = label.parse(b.query),
    pin = point.parse(b.pin);
  const response = await call("search_restaurants_dineout", { query, ...pin });
  check(
    Array.isArray(response?.restaurants),
    "Dineout did not return a restaurant list.",
  );
  const options = response.restaurants.flatMap((r: any) => {
    if (!r.id || !r.name) return [];
    const offers = (Array.isArray(r.offers) ? r.offers : [])
      .filter((o: any) => typeof o.offerTitle === "string")
      .map((o: any) => {
        const terms = [o.offerTitle, o.offerDescription]
          .filter((x) => typeof x === "string")
          .join(" · ");
        return { terms, signature: hash(r.id, pin, terms) };
      });
    return [
      {
        venueId: String(r.id),
        name: String(r.name),
        area: String(r.locality || r.area || ""),
        cost: String(r.costForTwo || ""),
        offers,
      },
    ];
  });
  if (b.action === "dining") return options;
  const venue = options.find((v: any) =>
    v.offers.some((o: any) => o.signature === b.signature),
  );
  check(
    venue,
    "Offer changed or expired. Search again before logging a visit.",
  );
  const offer = venue.offers.find((o: any) => o.signature === b.signature);
  const spend = amount.parse(b.spend),
    guests = count.min(1).parse(b.guests),
    outcome = z.enum(["Honoured", "Declined", "Not used"]).parse(b.outcome);
  const visitDay = today();
  const record = {
    name: venue.name,
    terms: offer.terms,
    spend,
    guests,
    outcome,
    date: visitDay,
  };
  const result = await db.createMany({
    data: [
      {
        id: hash(uid, "visit", venue.venueId, offer.terms, visitDay),
        owner: uid,
        kind: "visit",
        scope: "private",
        state: record,
      },
    ],
    skipDuplicates: true,
  });
  check(result.count === 1, "Already logged this offer today.");
  return record;
}
export async function campus(
  uid: string,
  b: any,
  call: ReturnType<typeof session>,
) {
  const op = b.action;
  if (["dining", "visit", "visits"].includes(op)) return dining(uid, b, call);
  const owner = uid;
  const save = (kind: string, scope: string, state: any) =>
    db.create({ data: { kind, owner, scope, state }, select: { id: true } });
  if (op === "events") {
    const rows = await db.findMany({
      where: { owner, kind: "event" },
      orderBy: { updated: "desc" },
      take: 40,
    });
    return rows.map((r) => ({ ...fields(r), ...obj(r) }));
  }
  if (op === "event") {
    const event = z
      .object({
        title: label,
        veg: count,
        nonveg: count,
        deadline: future,
        venue: label,
        needs: notes,
        budget: amount,
      })
      .parse(b);
    check(event.veg + event.nonveg > 0, "Enter the number of meals.");
    return save("event", "private", {
      ...event,
      quotes: [],
      phase: "Collecting",
    });
  }
  if (["quote", "select", "delivered", "rating", "cancelEvent"].includes(op)) {
    const row = await db.findFirst({
      where: { id: label.parse(b.key), kind: "event", owner },
    });
    check(
      row && row.version === b.version,
      "Event changed. Refresh before editing.",
    );
    const data = obj(row);
    if (op === "quote") {
      check(
        data.phase === "Collecting" && data.quotes.length < 30,
        "Cannot add quotes at this stage.",
      );
      const q = z
        .object({
          supplier: label,
          price: amount,
          capacity: count.min(1),
          arrival: future,
          terms: notes,
          meets: z.boolean(),
        })
        .parse(b);
      const eligible =
        q.capacity >= data.veg + data.nonveg &&
        q.price <= data.budget &&
        q.arrival <= data.deadline &&
        q.meets;
      data.quotes.push({ ...q, eligible, id: randomBytes(10).toString("hex") });
      data.quotes.sort((a: any, c: any) => a.price - c.price);
    } else if (op === "select") {
      check(
        ["Collecting", "Selected"].includes(data.phase) &&
          data.quotes.some(
            (q: any) =>
              q.id === b.choice && q.eligible && q.arrival > Date.now(),
          ),
        "Choose an eligible, current quote.",
      );
      data.selected = b.choice;
      data.phase = "Selected";
    } else if (op === "delivered") {
      check(
        data.phase === "Selected" && b.received === true,
        "Confirm receipt first.",
      );
      data.phase = "Received";
    } else if (op === "rating") {
      check(data.phase === "Received", "Mark the delivery received first.");
      const star = z.number().int().min(1).max(5);
      data.rating = z
        .object({ quality: star, timing: star, value: star })
        .parse(b);
      data.phase = "Rated";
    } else {
      check(
        ["Collecting", "Selected"].includes(data.phase),
        "This event is closed.",
      );
      data.phase = "Cancelled";
    }
    return update(row, data);
  }
  const block = label.parse(b.block),
    scope = hostelKey(block);
  check(scope.length >= 2, "Choose your hostel block.");
  const reviewer = role(uid, scope);
  if (op === "slots") {
    const rows = await db.findMany({
      where: {
        kind: "slot",
        scope,
        updated: { gt: new Date(Date.now() - 31 * 86400000) },
      },
      take: 200,
      orderBy: { updated: "desc" },
    });
    return {
      reviewer,
      slots: rows
        .map((r) => {
          const { reservations, ...slot } = obj(r);
          const mine = reservations.find((x: any) => x.user === uid);
          return {
            ...fields(r),
            ...slot,
            used: reservations.length,
            code: mine?.code,
            collected: mine?.collected,
          };
        })
        .filter((x: any) => x.end > Date.now() || x.code)
        .sort((a: any, c: any) => a.start - c.start),
    };
  }
  if (op === "slot") {
    check(
      reviewer,
      "Only a reviewer assigned to this block can schedule pickups.",
    );
    const slot = z
      .object({
        gate: label,
        route: notes,
        walk: count.min(1).max(180),
        capacity: count.min(1).max(500),
        start: future,
        end: future,
        curfew: future,
        pin: point,
      })
      .parse(b);
    check(
      slot.start < slot.end &&
        slot.end < Date.now() + 30 * 86400000 &&
        slot.end + slot.walk * 60000 <= slot.curfew,
      "Check slot times, return walk and curfew. Schedule within 30 days.",
    );
    return save("slot", scope, { ...slot, reservations: [] });
  }
  if (["reserve", "release", "handoff", "closeSlot"].includes(op)) {
    const row = await db.findFirst({
      where: { kind: "slot", scope, id: label.parse(b.key) },
    });
    check(
      row && row.version === b.version,
      "Pickup changed. Refresh the slots.",
    );
    const s = obj(row),
      rs: any[] = s.reservations,
      now = Date.now(),
      mine = rs.find((r) => r.user === uid);
    if (op === "reserve") {
      const eta = count.max(240).parse(b.eta);
      check(
        !s.closed && !mine && rs.length < s.capacity,
        "This slot is full, closed or already reserved.",
      );
      check(
        now + Math.max(eta, s.walk + 5) * 60000 <= s.end &&
          s.end + s.walk * 60000 <= s.curfew,
        "Arrival or return conflicts with the slot or curfew.",
      );
      let code = "";
      do {
        code = String(randomInt(100000, 1000000));
      } while (rs.some((r) => r.code === code));
      rs.push({ user: uid, code, collected: false });
    } else if (op === "release") {
      check(mine && !mine.collected, "No open reservation.");
      s.reservations = rs.filter((r) => r.user !== uid);
    } else {
      check(reviewer, "Reviewer access required.");
      if (op === "closeSlot") s.closed = true;
      else {
        const match = rs.find((x) => x.code === b.code);
        check(
          !s.closed &&
            now >= s.start &&
            now <= s.end &&
            match &&
            !match.collected,
          "Code is invalid, used or outside the pickup window.",
        );
        match.collected = true;
      }
    }
    return update(row, s);
  }
  const when = date.parse(b.date),
    period = meal.parse(b.meal);
  const group = scope + ":" + period;
  if (op === "density") {
    // Only opt-in reports at exact public directory locations. Never use GPS or delivery pins.
    const cells = new Map(
      directory.places.map((h) => [
        hostelKey(h.name).replace("BLOCK", "") + ":" + period,
        latLngToCell(h.latitude, h.longitude, 9),
      ]),
    );
    const responses = await db.findMany({
      where: {
        kind: "feedback",
        scope: { in: [...cells.keys()] },
        AND: [
          { state: { path: ["date"], equals: when } },
          { state: { path: ["shared"], equals: true } },
        ],
      },
      select: { scope: true, owner: true },
    });
    const groups = new Map<string, Set<string>>();
    for (const row of responses) {
      const cell = cells.get(row.scope)!;
      const contributors = groups.get(cell) ?? new Set<string>();
      contributors.add(row.owner);
      groups.set(cell, contributors);
    }
    return [...groups]
      .filter(([, users]) => users.size >= 5)
      .map(([cell, users]) => ({
        points: cellToBoundary(cell),
        count: users.size,
      }));
  }
  if (op === "menu") {
    const menu = notes.parse(b.menu);
    return save("menu", group, {
      menu,
      date: when,
      shared: b.shared === true,
      approved: reviewer && b.shared === true,
    });
  }
  if (op === "withdraw" || op === "approve") {
    const row = await db.findFirst({
      where: { kind: "menu", scope: group, id: label.parse(b.key) },
    });
    check(row && row.version === b.version, "Menu changed.");
    if (op === "withdraw") {
      check(row.owner === uid, "Only the contributor may withdraw this menu.");
      return db.deleteMany({ where: { id: row.id, owner } });
    }
    check(reviewer && obj(row).shared, "Reviewer access required.");
    return update(row, { ...obj(row), approved: true });
  }
  if (op === "feedback" || op === "count") {
    check(when <= today(), "Use an observed meal date.");
    const id = hash(op, op === "feedback" ? uid : "reviewed", group, when);
    const state =
      op === "feedback"
        ? {
            date: when,
            choice: z.enum(["Mess", "Side", "Replacement"]).parse(b.choice),
            shared: b.shared === true,
          }
        : {
            date: when,
            total: count.parse(b.total),
            source: notes.parse(b.source),
          };
    check(
      op === "feedback" || reviewer,
      "Only reviewers may enter observed order counts.",
    );
    return db.upsert({
      where: { id },
      create: { id, scope: group, owner, kind: op, state },
      update: { state, owner },
      select: { id: true },
    });
  }
  check(op === "meals", "Unknown campus action.");
  const rows = await db.findMany({
    where: {
      scope: group,
      kind: { in: ["menu", "feedback", "count"] },
      state: { path: ["date"], equals: when },
    },
    orderBy: { updated: "desc" },
    take: 2000,
  });
  const menus = rows
    .filter(
      (r) =>
        r.kind === "menu" &&
        (r.owner === owner || (obj(r).shared && (reviewer || obj(r).approved))),
    )
    .map((r) => ({ ...fields(r), ...obj(r), mine: r.owner === uid }));
  const votes = rows.filter((r) => r.kind === "feedback" && obj(r).shared);
  const history = await db.findMany({
    where: { scope: group, kind: "count" },
    orderBy: { updated: "desc" },
    take: 500,
  });
  const past = history
    .map(obj)
    .filter((x) => x.date < when && day(x.date) === day(when))
    .sort((a, c) => a.date.localeCompare(c.date));
  const observed = rows.find((r) => r.kind === "count");
  const historyMine = (
    await db.findMany({
      where: { scope: group, owner, kind: "feedback" },
      orderBy: { updated: "desc" },
      take: 365,
    })
  )
    .map(obj)
    .filter((x) => x.date < when && day(x.date) === day(when));
  const mine = rows.find((r) => r.kind === "feedback" && r.owner === uid);
  return {
    reviewer,
    menus,
    choice: mine ? obj(mine).choice : null,
    signals:
      votes.length >= 5
        ? {
            sample: votes.length,
            outside: votes.filter((r) => obj(r).choice !== "Mess").length,
          }
        : null,
    forecast: forecast(past.map((x) => x.total)),
    observed: observed ? { total: obj(observed).total } : null,
    shared: mine ? obj(mine).shared : false,
    personal: {
      sample: historyMine.length,
      outside: historyMine.filter((x) => x.choice !== "Mess").length,
    },
  };
}
async function update(row: CampusRecord, state: any) {
  const done = await db.updateMany({
    where: { id: row.id, version: row.version },
    data: { state, version: { increment: 1 } },
  });
  check(
    done.count === 1,
    "Another update arrived. Refresh before trying again.",
  );
  return { saved: true };
}
