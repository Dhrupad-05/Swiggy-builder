import json

from .commerce import minutes
from .database import (
    DAYS,
    flag,
    ingest,
    integer,
    one,
    period,
    query,
    require,
    today,
    valid_point,
)


def role(db, user):
    return one(db, "SELECT role,campus FROM roles WHERE user=?", user) or {
        "role": "student"
    }


def manage(db, user, d):
    access = role(db, user)
    campus = access.get("campus")
    platform = access["role"] == "platform"

    def check(condition):
        require(condition, "Insufficient campus permissions.", 403)

    op = d["op"]
    if op == "request":
        text = d["description"].strip()
        require(3 <= len(text) <= 250)
        db.execute(
            "INSERT INTO requests(user,campus,description) VALUES(?,?,?)",
            (user, d.get("campus"), text),
        )
        return {"ok": True}
    check(access["role"] != "student")
    if op == "review":

        def scoped(sql):
            return [x for x in query(db, sql) if platform or x["campus"] == campus]

        return dict(
            requests=scoped(
                "SELECT id,campus,description FROM requests WHERE status='pending' LIMIT 500"
            ),
            menus=scoped(
                "SELECT DISTINCT m.hostel,m.date,m.meal,m.menu,p.campus FROM menus m JOIN shared USING(user,hostel,date,meal) JOIN places p ON p.id=m.hostel ORDER BY date DESC LIMIT 500"
            ),
            models=scoped(
                "SELECT m.*,p.campus FROM models m JOIN places p ON p.id=m.place WHERE owner=0 ORDER BY trained DESC LIMIT 200"
            ),
            density=query(
                db, "SELECT cell,month,purchases FROM demand_aggregates LIMIT 100"
            ),
        )
    check(platform or access["role"] == "admin")
    if op == "import":
        doc = d["doc"]
        if not platform:
            check(doc["campus"]["id"] == campus)
            doc["campus"] = one(db, "SELECT id,name FROM campuses WHERE id=?", campus)
            doc["university"] = one(
                db,
                "SELECT u.* FROM universities u JOIN campuses c ON c.university=u.id WHERE c.id=?",
                campus,
            )
        check(not any(p.get("legacy") for p in doc["places"]))
        ingest(db, doc)
    elif op == "close":
        item = one(db, "SELECT campus FROM requests WHERE id=?", d["id"])
        check(item and (platform or item["campus"] == campus))
        db.execute("UPDATE requests SET status='closed' WHERE id=?", (d["id"],))
    else:
        key = d["place"]
        x = one(
            db,
            "SELECT p.kind,p.campus,c.university,h.cell FROM places p JOIN campuses c ON c.id=p.campus LEFT JOIN h3_cells h ON h.place=p.id AND h.res=9 WHERE p.id=?",
            key,
        )
        check(x and (platform or x["campus"] == campus))
        kind = x.pop("kind")
        if op == "policy":
            check(kind in ("pickup", "gate"))
            b = d["policy"]
            require(minutes(b["open"]) < minutes(b["close"]))
            minutes(b["curfew"])
            flag(b["allowed"])
            integer(b["capacity"], 1, 300)
            require(isinstance(b["days"], list) and all(v in DAYS for v in b["days"]))
            for path in b.setdefault("paths", []):
                require(
                    isinstance(path["from"], str)
                    and 2 <= len(path["line"]) <= 250
                    and all(map(valid_point, path["line"]))
                )
            db.execute(
                "INSERT OR REPLACE INTO campus_policies VALUES(?,?)",
                (
                    key,
                    json.dumps(
                        {
                            k: b[k]
                            for k in (
                                "open",
                                "close",
                                "curfew",
                                "allowed",
                                "capacity",
                                "days",
                                "paths",
                            )
                        }
                    ),
                ),
            )
        else:
            day, meal = period(d)
            menu = d["menu"].strip()
            require(3 <= len(menu) <= 600)
            data = (key, day, meal, menu)
            if op == "approve":
                require(
                    one(
                        db,
                        "SELECT 1 FROM menus JOIN shared USING(user,hostel,date,meal) WHERE hostel=? AND date=? AND meal=? AND menu=?",
                        *data,
                    ),
                    "Menu changed.",
                    409,
                )
                db.execute("INSERT OR REPLACE INTO approved VALUES(?,?,?,?)", data)
            else:
                check(
                    op == "observation"
                    and kind in ("pickup", "hostel", "restaurant")
                    and day < today()
                )
                require(4 <= len(d["source"].strip()) <= 200)
                for k in ("event", "weather", "calendar"):
                    if k in d:
                        require(isinstance(d[k], str) and len(d[k]) <= 60)
                        x[k] = d[k]
                db.execute(
                    "INSERT OR REPLACE INTO observations VALUES(?,?,?,?,?,?,?)",
                    (*data, integer(d["amount"], 0, 10000), json.dumps(x), d["source"]),
                )
    return {"ok": True}
