import { randomBytes, createHash, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";
import { z } from "zod";
const derive = promisify(scrypt);
const tokenHash = (value) => createHash("sha256").update(value).digest("hex");
export function fail(status, message) {
  throw Object.assign(Error(message), { status });
}
const attempts = new Map();
export function throttle(key, n) {
  const now = Date.now();
  for (const [k, b] of attempts) if (b.until < now) attempts.delete(k);
  if (!attempts.has(key)) attempts.set(key, { until: now + 60000, count: 0 });
  if (++attempts.get(key).count > n)
    fail(429, "Too many requests. Wait a minute and try again.");
}
const credentials = z.object({
  name: z
    .string()
    .trim()
    .toLowerCase()
    .regex(/^[a-z0-9_]{3,30}$/),
  password: z.string().min(12).max(128),
});
export function current(db, req) {
  const token = tokenHash(
    req.headers.cookie?.match(/(?:^|; )student=([0-9a-f]{64})(?:;|$)/)?.[1] ||
      "",
  );
  return {
    token,
    student: db
      .prepare(
        "SELECT users.id,name FROM sessions JOIN users ON users.id=sessions.user WHERE token=? AND expires>?",
      )
      .get(token, Date.now()),
  };
}
let working = 0;
export async function authenticate(db, req, res, op, input, token) {
  const cookie = (value, age) =>
    res.setHeader("Set-Cookie", [
      "student=" +
        value +
        "; Path=/campus; HttpOnly; SameSite=Strict; Max-Age=" +
        age,
      "campusId=; Path=/api; HttpOnly; SameSite=Lax; Max-Age=0",
    ]);
  if (op === "logout") {
    db.prepare("DELETE FROM sessions WHERE token=?").run(token);
    cookie("", 0);
    return { ok: true };
  }
  throttle(req.socket.remoteAddress, 15);
  const { name, password } = credentials.parse(input);
  const row = db.prepare("SELECT * FROM users WHERE name=?").get(name);
  if (working >= 2) fail(429, "Try again in a moment.");
  const salt = row?.salt || randomBytes(16).toString("hex");
  let secret;
  working++;
  try {
    secret = await derive(password, salt, 64, {
      N: 131072,
      r: 8,
      p: 1,
      maxmem: 192 * 1024 * 1024,
    });
  } finally {
    working--;
  }
  let id = row?.id;
  if (op === "register") {
    const made = db
      .prepare("INSERT OR IGNORE INTO users(name,salt,secret) VALUES (?,?,?)")
      .run(name, salt, secret.toString("hex"));
    if (!made.changes) fail(409, "Choose a different username.");
    id = made.lastInsertRowid;
  } else if (!row || !timingSafeEqual(secret, Buffer.from(row.secret, "hex")))
    fail(401, "Check your username and password.");
  const raw = randomBytes(32).toString("hex");
  db.prepare("DELETE FROM sessions WHERE token=? OR expires<=?").run(
    token,
    Date.now(),
  );
  db.prepare("INSERT INTO sessions VALUES (?,?,?)").run(
    tokenHash(raw),
    id,
    Date.now() + 86400000,
  );
  cookie(raw, 86400);
  return { name };
}
