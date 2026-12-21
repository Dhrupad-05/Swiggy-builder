import { z } from "zod";
import { fail, throttle } from "./account.js";
import { policy } from "./pickups.js";
import { directory, ingest } from "./registry.js";
import { today } from "./learning.js";
export const role = (db, user) =>
  db.prepare("SELECT role,campus FROM roles WHERE user=?").get(user) || {
    role: "student",
  };
export function manage(db, user, data) {
  const { role: r, campus: c } = role(db, user);
  const platform = r === "platform",
    admin = platform || r === "admin",
    ok = (id) => platform || id === c;
  const deny = () => fail(403, "Insufficient campus permissions.");
  const { op } = data;
  if (op === "request") {
    throttle("request" + user, 8);
    db.prepare(
      "INSERT INTO requests(user,campus,description) VALUES(?,?,?)",
    ).run(
      user,
      data.campus || null,
      z.string().trim().min(3).max(250).parse(data.description),
    );
    return { ok: true };
  }
  if (r === "student") deny();
  if (op === "review") {
    const scope = (rows) => rows.filter((x) => ok(x.campus));
    return {
      requests: scope(
        db
          .prepare(
            "SELECT id,campus,description FROM requests WHERE status='pending' LIMIT 500",
          )
          .all(),
      ),
      menus: scope(
        db
          .prepare(
            "SELECT DISTINCT m.hostel,m.date,m.meal,m.menu,p.campus FROM menus m JOIN shared USING(user,hostel,date,meal) JOIN places p ON p.id=m.hostel ORDER BY date DESC LIMIT 500",
          )
          .all(),
      ),
      models: scope(
        db
          .prepare(
            "SELECT m.*,p.campus FROM models m JOIN places p ON p.id=m.place WHERE owner=0 ORDER BY trained DESC LIMIT 200",
          )
          .all(),
      ),
      density: db
        .prepare("SELECT cell,month,purchases FROM demand_aggregates LIMIT 100")
        .all(),
    };
  }
  if (!admin) deny();
  if (op === "import") {
    const doc = data.doc;
    if (!platform) {
      if (doc?.campus?.id !== c) deny();
      const u = db
        .prepare(
          "SELECT u.* FROM universities u JOIN campuses c ON c.university=u.id WHERE c.id=?",
        )
        .get(c);
      doc.university = u;
      doc.campus = db.prepare("SELECT id,name FROM campuses WHERE id=?").get(c);
    }
    if (doc?.places?.some?.((p) => p.legacy)) deny();
    ingest(db, doc);
  } else if (op === "close") {
    const item = db
      .prepare("SELECT campus FROM requests WHERE id=?")
      .get(data.id);
    if (!item || !ok(item.campus)) deny();
    db.prepare("UPDATE requests SET status='closed' WHERE id=?").run(data.id);
  } else {
    const x = directory(db).find((x) => x.id === data.place);
    if (!x || !ok(x.campus)) deny();
    if (op === "policy" && ["pickup", "gate"].includes(x.kind)) {
      const body = policy.parse(data.policy);
      db.prepare("INSERT OR REPLACE INTO campus_policies VALUES(?,?)").run(
        x.id,
        JSON.stringify(body),
      );
    } else {
      const { date, meal, menu } = z
        .object({
          date: z.iso.date(),
          meal: z.enum(["Breakfast", "Lunch", "Dinner"]),
          menu: z.string().trim().min(3).max(600),
        })
        .parse(data);
      if (op === "approve") {
        if (
          !db
            .prepare(
              "SELECT 1 FROM menus JOIN shared USING(user,hostel,date,meal) WHERE hostel=? AND date=? AND meal=? AND menu=?",
            )
            .get(x.id, date, meal, menu)
        )
          fail(409, "Menu changed");
        db.prepare("INSERT OR REPLACE INTO approved VALUES(?,?,?,?)").run(
          x.id,
          date,
          meal,
          menu,
        );
      } else if (
        op === "observation" &&
        ["hostel", "pickup", "restaurant"].includes(x.kind) &&
        date < today()
      ) {
        const { amount, source, event, weather, calendar } = z
          .object({
            amount: z.number().int().min(0).max(10000),
            source: z.string().trim().min(4).max(200),
            event: z.string().max(60).optional(),
            weather: z.string().max(60).optional(),
            calendar: z.string().max(60).optional(),
          })
          .parse(data);
        const cell = db
          .prepare("SELECT cell FROM h3_cells WHERE place=? AND res=9")
          .get(x.id)?.cell;
        db.prepare(
          "INSERT OR REPLACE INTO observations VALUES(?,?,?,?,?,?,?)",
        ).run(
          x.id,
          date,
          meal,
          menu,
          amount,
          JSON.stringify({
            campus: x.campus,
            university: x.university,
            cell,
            event,
            weather,
            calendar,
          }),
          source,
        );
      } else deny();
    }
  }
  return { ok: true };
}
