import { open } from "../backend/database.js";
const db = open(),
  [name, role, campus] = process.argv.slice(2);
const user = db.prepare("SELECT id FROM users WHERE name=?").get(name);
if (!user || (!campus && !["platform", "student"].includes(role)))
  throw Error("Check existing username, role and campus ID");
if (role === "student")
  db.prepare("DELETE FROM roles WHERE user=?").run(user.id);
else
  db.prepare("INSERT OR REPLACE INTO roles VALUES(?,?,?)").run(
    user.id,
    role,
    role === "platform" ? null : campus,
  );
db.close();
