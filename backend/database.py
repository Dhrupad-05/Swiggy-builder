"""SQLite storage. Keep the v9 schema and original campus IDs across upgrades."""

import json
import os
import re
import sqlite3
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import h3
from shapely.geometry import Polygon

ROOT = Path(__file__).resolve().parents[1]
DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


class Problem(Exception):
    def __init__(self, status, message):
        self.status = status
        super().__init__(message)


def require(condition, message="Check the supplied fields.", status=400):
    if not condition:
        raise Problem(status, message)


def integer(value, low, high):
    require(type(value) is int and low <= value <= high)
    return value


def flag(value):
    require(type(value) is bool)
    return value


def today():
    return datetime.now(timezone(timedelta(hours=5, minutes=30))).date().isoformat()


def period(body):
    day, meal = body["date"], body["meal"]
    require(
        date.fromisoformat(day).isoformat() == day
        and meal in ("Breakfast", "Lunch", "Dinner")
    )
    return day, meal


def valid_point(p):
    return (
        isinstance(p, list)
        and len(p) == 2
        and all(
            type(x) in (int, float) and abs(x) <= bound
            for x, bound in zip(p, [90, 180])
        )
    )


def identifier(v):
    require(re.fullmatch("[a-zA-Z0-9_-]{1,48}", v))
    return v


def name(v):
    require(
        isinstance(v, str) and 0 < len(v.strip()) <= 100 and not re.search('[<>&"]', v)
    )
    return v.strip()


def query(db, sql, *params):
    return [dict(r) for r in db.execute(sql, params)]


def one(db, sql, *params):
    row = db.execute(sql, params).fetchone()
    return dict(row) if row else {}


def index(db, key, p):
    db.execute("DELETE FROM h3_cells WHERE place=?", (key,))
    if p:
        db.executemany(
            "INSERT INTO h3_cells VALUES(?,?,?)",
            [(key, r, h3.latlng_to_cell(*p, r)) for r in range(7, 12)],
        )


def ingest(db, doc, spatial=True):
    u, c = doc["university"], doc["campus"]
    source, verified = doc["source"], doc["date"]
    require(
        re.fullmatch(r"https://[^/\s]+[^\s]*", source)
        and date.fromisoformat(verified).isoformat() == verified
    )
    db.execute(
        """INSERT INTO universities VALUES(?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,state=excluded.state,city=excluded.city""",
        (identifier(u["id"]), name(u["name"]), name(u["state"]), name(u["city"])),
    )
    require(
        db.execute(
            "INSERT INTO campuses VALUES(?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name WHERE university=excluded.university",
            (identifier(c["id"]), u["id"], name(c["name"])),
        ).rowcount
    )
    seen = set()
    for item in doc["places"]:
        key, kind, label = identifier(item["id"]), item["kind"], name(item["name"])
        require(
            key not in seen
            and kind
            in [
                "hostel",
                "gate",
                "pickup",
                "academic",
                "zone",
                "university",
                "campus",
                "mess",
                "cafeteria",
                "venue",
                "restaurant",
                "restricted",
                "delivery",
            ]
        )
        seen.add(key)
        old = one(db, "SELECT * FROM places WHERE id=?", key)
        aliases = [name(a) for a in item.get("aliases", [])]
        if old:
            require(old["kind"] == kind and old["campus"] == c["id"])
            aliases += json.loads(old["info"])["aliases"]
            if old["name"] != label:
                aliases.append(old["name"])
        p = item.get("point")
        legacy = flag(item.get("legacy", False))
        info = dict(
            aliases=list(dict.fromkeys(aliases)),
            source=source,
            date=verified,
            legacy=legacy,
            status="confirm" if legacy else "directory",
            precision="navigation pin" if p else "unknown",
            confidence="unknown" if legacy else "source listed",
        )
        if p is not None:
            require(valid_point(p))
            info["point"] = p
        if "boundary" in item:
            ring = item["boundary"]
            require(
                4 <= len(ring) <= 500
                and all(map(valid_point, ring))
                and ring[0] == ring[-1]
                and Polygon(ring).is_valid
            )
            info["boundary"] = ring
        for k in ("parent", "mess"):
            if k in item:
                info[k] = identifier(item[k])
        db.execute(
            "INSERT INTO places VALUES(?,?,?,?,?) ON CONFLICT(id) DO UPDATE SET name=excluded.name,info=excluded.info",
            (key, c["id"], kind, label, json.dumps(info)),
        )
        if spatial:
            index(db, key, p)


def directory(db):
    rows = query(
        db,
        """SELECT p.*,pol.body policy,c.name campusName,u.id university,u.name universityName,u.city,u.state
      FROM places p LEFT JOIN campus_policies pol ON pol.place=p.id JOIN campuses c ON c.id=p.campus
      JOIN universities u ON u.id=c.university ORDER BY p.rowid""",
    )
    for r in rows:
        r.update(json.loads(r.pop("info")))
        r["policy"] = json.loads(r["policy"]) if r["policy"] else None
    return rows


def resolve(db, v):
    require(isinstance(v, str) and 0 < len(v) <= 100)
    if one(db, "SELECT id FROM places WHERE id=? AND kind='hostel'", v):
        return v

    def norm(s):
        return re.sub("[^a-z0-9]", "", s.lower().replace("block", ""))

    matches = [
        p["id"]
        for p in directory(db)
        if p["kind"] == "hostel" and norm(v) in map(norm, [p["name"], *p["aliases"]])
    ]
    require(len(matches) == 1, "Choose a specific hostel.")
    return matches[0]


def connect(path=None):
    path = path or os.getenv("CAMPUS_DB", ".data/campus.sqlite")
    if path != ":memory:":
        Path(path).parent.mkdir(mode=0o700, parents=True, exist_ok=True)
    db = sqlite3.connect(path, check_same_thread=False, isolation_level=None)
    db.row_factory = sqlite3.Row

    def sql(n):
        return (ROOT / "migrations" / f"{n:03}.sql").read_text()

    def data(n):
        return json.loads((ROOT / "data" / f"{n}.json").read_text(encoding="utf8"))

    db.executescript(sql(3))
    version = db.execute("PRAGMA user_version").fetchone()[0]
    require(version <= 9, "Database is newer than this server.")
    db.execute("BEGIN IMMEDIATE")
    try:
        if version < 4:
            for stmt in sql(4).split(";"):
                if stmt.strip():
                    db.execute(stmt)
            ingest(db, data("kiit"), False)
            for r in query(db, "SELECT * FROM menus"):
                db.execute(
                    "INSERT INTO menu_copy VALUES(?,?,?,?,?,?)",
                    (
                        r["user"],
                        resolve(db, r["hostel"]),
                        r["date"],
                        r["meal"],
                        r["menu"],
                        r["count"],
                    ),
                )
            db.execute("DROP TABLE menus")
            db.execute("ALTER TABLE menu_copy RENAME TO menus")
            db.execute(
                "CREATE TABLE shared(user INTEGER,hostel TEXT,date TEXT,meal TEXT,PRIMARY KEY(user,hostel,date,meal),FOREIGN KEY(user,hostel,date,meal) REFERENCES menus ON DELETE CASCADE)"
            )
            for r in query(db, "SELECT * FROM old_shared"):
                db.execute(
                    "INSERT INTO shared VALUES(?,?,?,?)",
                    (r["user"], resolve(db, r["hostel"]), r["date"], r["meal"]),
                )
            db.execute("DROP TABLE old_shared")
        if version < 5:
            for stmt in sql(5).split(";"):
                if stmt.strip():
                    db.execute(stmt)
            for p in directory(db):
                index(db, p["id"], p.get("point"))
        for n in range(6, 9):
            buf = ""
            for line in sql(n).splitlines(True):
                buf += line
                if sqlite3.complete_statement(buf):
                    db.execute(buf)
                    buf = ""
        if version < 9:
            doc = data("academic")
            for p in doc["places"]:
                campus = (
                    {"id": "site-" + p["id"], "name": p["name"]}
                    if p["kind"] == "campus"
                    else doc["campus"]
                )
                ingest(db, dict(doc, campus=campus, places=[p]))
            ingest(db, data("cafeterias"))
            db.execute("PRAGMA user_version=9")
        db.commit()
    except Exception:
        db.rollback()
        raise
    return db
