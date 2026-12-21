import { open } from "../backend/database.js";
import kiit from "../data/kiit.json" with { type: "json" };
import test from "node:test";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import sharp from "sharp";
import { report } from "../backend/forecast.js";
const base = "http://127.0.0.1:3255";
function account() {
  let cookie = "";
  return async (op, data, expected = 200, origin = base, actor) => {
    const img = Buffer.isBuffer(data);
    const res = await fetch(base + "/campus/" + op, {
      method: data ? "POST" : "GET",
      headers: {
        cookie,
        ...(actor ? { "X-Campus-User": actor } : {}),
        origin,
        "Content-Type": img ? "image/png" : "application/json",
      },
      body: img ? data : JSON.stringify(data),
    });
    const result = await res.json();
    assert.equal(
      res.status,
      expected,
      op + " " + (result.error || "unexpected status"),
    );
    cookie = res.headers.get("set-cookie")?.split(";")[0] ?? cookie;
    return result;
  };
}
const fixture = {
  hostel: "KP 7",
  meal: "Dinner",
  menu: "Rice dal paneer",
  date: "2025-01-01",
  count: 42,
};
const rows = Array.from({ length: 24 }, (_, i) => ({
  ...fixture,
  date: "2025-01-" + String(i + 1).padStart(2, "0"),
  menu: i % 2 ? "Dal rice" : "Paneer rice",
  count: i % 2 ? 95 : 12,
}));
test("ML uses prior labels only, learns dish signals and reports holdout error", () => {
  const predict = (menu) =>
    report(rows, { ...fixture, date: "2025-02-01", menu });
  assert.ok(
    predict("Dal rice").estimate > predict("Paneer rice").estimate + 30,
  );
  assert.ok(
    predict("Dal rice").metrics.mae < predict("Dal rice").metrics.baseline,
  );
  assert.equal(report(rows, rows[4]).estimate, null);
  assert.equal(report(rows, rows[10]).n, 10);
});
test("Account lifecycle, database restart, OCR, labels and validated simulator", async (t) => {
  const dir = mkdtempSync(join(tmpdir(), "campus-"));
  let child;
  async function start() {
    child = spawn(process.execPath, ["server.js"], {
      env: { ...process.env, PORT: 3255, CAMPUS_DB: join(dir, "test.sqlite") },
      stdio: ["ignore", "pipe", "inherit"],
    });
    await Promise.race([
      once(child.stdout, "data"),
      once(child, "exit").then(() => {
        throw Error("Server stopped");
      }),
    ]);
  }
  async function stop() {
    if (child?.exitCode === null && child.signalCode === null) {
      child.kill();
      await once(child, "exit");
    }
  }
  t.after(async () => {
    await stop();
    rmSync(dir, { recursive: true, force: true });
  });
  await start();
  const a = account(),
    b = account(),
    creds = { name: "tester", password: randomUUID() };
  await a("menu", fixture, 401);
  await a("register", creds, 403, "http://other.invalid");
  await a("register", creds);
  await b("register", { ...creds, name: "tester_b" });
  await b("menu", fixture, 409, base, "tester");
  await a("scan", Buffer.from("invalid"), 422);
  const img = await sharp(
    Buffer.from(
      '<svg width="1040" height="170"><rect width="100%" height="100%" fill="white"/><text x="40" y="110" font-size="68" font-family="DejaVu Sans">Rice Dal Paneer</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  const result = await a("scan", img);
  assert.match(result.text, /paneer/i);
  for (const row of rows) await a("menu", row);
  await a("menu", rows[0]);
  assert.equal((await a("me")).entries.length, 24);
  assert.equal((await b("me")).entries.length, 0);
  await a("menu", { ...rows[0], shared: true });
  assert.deepEqual(Object.keys((await b("me")).sharedEntries[0]).sort(), [
    "date",
    "hostel",
    "meal",
    "menu",
  ]);
  await a("menu", rows[0]);
  assert.equal((await b("me")).sharedEntries.length, 0);
  const target = { ...fixture, date: "2025-02-01", count: null };
  assert.equal((await a("forecast", target)).n, 24);
  await a("remove", rows[0]);
  assert.equal((await a("forecast", target)).n, 23);
  const order = {
    ...fixture,
    cart: { 4: 1 },
    request: randomUUID(),
    day: "Thu",
    walk: 6,
    zone: "Main gate",
    now: "20:10",
    curfew: "21:00",
    pool: false,
    permit: false,
    slots: 5,
    delay: 0,
    limit: 350,
    lock: true,
    offer: false,
    total: 1,
  };
  await a("order", order, 409);
  order.offer = true;
  await a("order", { ...order, cart: { 1: 1, 4: 1 } }, 422);
  await a("budget", { limit: 320, lock: true });
  await a("order", { ...order, lock: false }, 409);
  await a("budget", { limit: 350, lock: true });
  const [o] = (await a("order", order)).orders;
  assert.equal(o.total, 345);
  assert.equal((await a("order", order)).orders.length, 1);
  await b("advance", { id: o.id, status: 0 }, 404);
  await a("advance", { id: o.id, status: 0 });
  await a("advance", { id: o.id, status: 1, code: "0" }, 422);
  await a("advance", { id: o.id, status: 1, code: o.code });
  const event = {
    request: randomUUID(),
    i: 0,
    v: 150,
    n: 100,
    fund: 30000,
    start: "10:00",
    by: "13:00",
    venue: "Main gate",
  };
  const x = (await a("event", event)).event;
  assert.equal(x.total, 24715);
  await a("stage", { id: x.id, stage: 2 }, 409);
  for (let stage = 0; stage < 3; stage++)
    await a("stage", { id: x.id, stage, ratings: [4, 5, 4, 4, 5, 4, 5] });
  const visit = {
    restaurant: "Curry House",
    week: "Weekday",
    visit: "18:30",
    amount: 900,
    people: 4,
    stacking: "No",
    ack: "Confirmed",
    ackKey: "Curry House/Weekday/18:30/4/900/No",
    outcome: 1,
    request: randomUUID(),
  };
  await a("visit", { ...visit, amount: 750 }, 409);
  await a("visit", visit);
  await stop();
  await start();
  assert.equal((await a("me")).orders[0].status, 2);
  await a("logout", {});
  assert.equal((await a("me")).name, null);
  await a("login", { ...creds, password: randomUUID() }, 401);
  await a("login", creds);
  assert.deepEqual((await a("me")).honour["Curry House"], [1]);
  const db = open(join(dir, "test.sqlite"));
  db.exec(
    "INSERT INTO roles SELECT id,'platform',NULL FROM users WHERE name='tester'",
  );
  await b("manage", { op: "review" }, 403);
  const dirDoc = {
    ...kiit,
    places: [
      {
        id: "fixturepickup",
        name: "Test gate",
        kind: "pickup",
        point: [20.3513, 85.816314],
      },
    ],
  };
  await a("manage", { op: "import", doc: dirDoc });
  await a("manage", {
    op: "policy",
    place: "fixturepickup",
    policy: {
      open: "10:00",
      close: "22:00",
      curfew: "21:30",
      capacity: 1,
      days: ["Thu"],
      allowed: true,
      paths: [
        {
          from: "kn130",
          line: [
            [20.351226, 85.816314],
            [20.3513, 85.816314],
          ],
        },
      ],
    },
  });
  const answers = {
    ...fixture,
    consent: false,
    ate: 1,
    side: 0,
    swiggy: 0,
    visit: 0,
    purchase: 0,
    satisfied: 1,
    quality: 4,
    spend: "",
  };
  await a("feedback", answers);
  await a("feedback", { ...answers, quality: 5 });
  assert.equal(db.prepare("SELECT count(*) n FROM signals").get().n, 1);
  const pickup = {
    ...order,
    hostel: "KP 7AB",
    pickupId: "fixturepickup",
    pool: true,
    now: "18:00",
    curfew: "22:00",
  };
  const attempts = await Promise.allSettled(
    [a, b].map((client) =>
      client("order", { ...pickup, request: randomUUID() }),
    ),
  );
  assert.equal(attempts.filter((x) => x.status === "fulfilled").length, 1);
  assert.match(
    attempts.find((x) => x.status === "rejected").reason.message,
    /slots/,
  );
  assert.equal(db.prepare("SELECT count(*) n FROM reservations").get().n, 1);
  db.close();
});
