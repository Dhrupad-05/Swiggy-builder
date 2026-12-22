// Supabase may have already installed the two initial migrations as one.
// Baseline only an exact match. Never replay setup on an unknown schema.
import { readFileSync } from "node:fs";
import { spawnSync } from "node:child_process";
import pg from "pg";
const initial = ["20261222000000_campus", "20261222010000_room_signals"];
function prisma(...args) {
  const p = spawnSync(
    process.execPath,
    ["node_modules/prisma/build/index.js", "migrate", ...args],
    { stdio: "inherit" },
  );
  if (p.status !== 0) throw Error("Prisma migration failed.");
}
if (!process.env.DIRECT_URL) throw Error("Set DIRECT_URL first.");
const client = new pg.Client({
  connectionString: process.env.DIRECT_URL,
  connectionTimeoutMillis: 10000,
});
const normalize = (s) => s.replaceAll("\r\n", "\n").trim();
let pending = [];
try {
  await client.connect();
  const {
    rows: [s],
  } = await client.query(
    `select to_regclass('public."CampusRoom"') as room,to_regclass('public."CampusSignal"') as signal,to_regclass('public._prisma_migrations') as history,to_regclass('supabase_migrations.schema_migrations') as managed`,
  );
  if (s.room && s.signal && s.managed) {
    const { rows } = await client.query(
      "select statements from supabase_migrations.schema_migrations where name='campus_rooms_and_private_signals'",
    );
    const source = initial
      .map((n) =>
        readFileSync("prisma/migrations/" + n + "/migration.sql", "utf8"),
      )
      .join("");
    if (
      rows.length === 1 &&
      normalize(rows[0].statements.join("\n")) === normalize(source)
    ) {
      const done = s.history
        ? (
            await client.query(
              "select migration_name from public._prisma_migrations where finished_at is not null and rolled_back_at is null",
            )
          ).rows
        : [];
      pending = initial.filter(
        (n) => !done.some((r) => r.migration_name === n),
      );
    }
  }
} finally {
  await client.end();
}
for (const n of pending) prisma("resolve", "--applied", n);
prisma("deploy");
