import { sites } from "./registry.js";
import { readFileSync } from "node:fs";
import { spatial } from "./spatial.js";
import { migrate } from "./registry.js";
import { DatabaseSync } from "node:sqlite";
import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
export function open(file = process.env.CAMPUS_DB || ".data/campus.sqlite") {
  if (file !== ":memory:")
    mkdirSync(dirname(file), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(file);
  db.exec(`PRAGMA foreign_keys=ON; PRAGMA busy_timeout=5000; PRAGMA journal_mode=WAL;
 CREATE TABLE IF NOT EXISTS users(id INTEGER PRIMARY KEY, name TEXT UNIQUE NOT NULL,salt TEXT NOT NULL,secret TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS sessions(token TEXT PRIMARY KEY,user INTEGER REFERENCES users ON DELETE CASCADE,expires INTEGER NOT NULL);
 CREATE TABLE IF NOT EXISTS records(id INTEGER PRIMARY KEY,user INTEGER REFERENCES users ON DELETE CASCADE,kind TEXT NOT NULL,request TEXT NOT NULL,body TEXT NOT NULL,UNIQUE(user,kind,request));
 CREATE INDEX IF NOT EXISTS owned ON records(user,kind,id);
 CREATE TABLE IF NOT EXISTS menus(user INTEGER REFERENCES users ON DELETE CASCADE,hostel TEXT NOT NULL,date TEXT NOT NULL,meal TEXT NOT NULL,menu TEXT NOT NULL,count INTEGER CHECK(count BETWEEN 0 AND 10000),PRIMARY KEY(user,hostel,date,meal));
 CREATE TABLE IF NOT EXISTS carts(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,body TEXT NOT NULL);
 CREATE TABLE IF NOT EXISTS shared(user INTEGER,hostel TEXT,date TEXT,meal TEXT,PRIMARY KEY(user,hostel,date,meal),FOREIGN KEY(user,hostel,date,meal) REFERENCES menus ON DELETE CASCADE);
 CREATE TABLE IF NOT EXISTS budgets(user INTEGER PRIMARY KEY REFERENCES users ON DELETE CASCADE,ceiling INTEGER NOT NULL,locked INTEGER NOT NULL);
`);
  migrate(db);
  spatial(db);
  db.exec(
    readFileSync(new URL("../migrations/006.sql", import.meta.url), "utf8"),
  );
  db.exec(
    readFileSync(new URL("../migrations/007.sql", import.meta.url), "utf8"),
  );
  db.exec(
    readFileSync(new URL("../migrations/008.sql", import.meta.url), "utf8"),
  );
  sites(db);
  return db;
}
