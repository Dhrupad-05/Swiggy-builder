import { open } from "../backend/database.js";
import { ingest } from "../backend/registry.js";
import { readFileSync } from "node:fs";
const db = open();
db.exec("BEGIN IMMEDIATE");
try {
  ingest(db, JSON.parse(readFileSync(process.argv[2], "utf8")));
  db.exec("COMMIT");
} finally {
  db.close();
}
