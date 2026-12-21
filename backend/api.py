"""Account-owned operations. Every write runs in a single SQLite transaction."""

import hashlib
import hmac
import json
import re
import secrets
import threading
import time
import uuid

from . import commerce, learning
from .admin import manage, role
from .database import (
    Problem,
    directory,
    flag,
    integer,
    one,
    period,
    query,
    require,
    resolve,
    today,
)
from .ocr import scan

lock = threading.RLock()
scanner = threading.Lock()
attempts = {}


def throttle(key, limit):
    now = time.monotonic()
    with lock:
        for k, (until, _) in list(attempts.items()):
            if until < now:
                del attempts[k]
        until, n = attempts.get(key, (now + 60, 0))
        require(n < limit, "Too many requests. Try again later.", 429)
        attempts[key] = until, n + 1


def digest(token):
    return hashlib.sha256(token.encode()).hexdigest()


def auth(db, op, data, old):
    if op == "logout":
        db.execute("DELETE FROM sessions WHERE token=?", (old,))
        return {"ok": True}, ""
    throttle("auth", 15)
    name = data["name"].strip().lower()
    password = data["password"]
    require(
        re.fullmatch("[a-z0-9_]{3,30}", name)
        and isinstance(password, str)
        and 12 <= len(password) <= 128
    )
    row = one(db, "SELECT * FROM users WHERE name=?", name)
    salt = row.get("salt", secrets.token_hex(16))
    secret = hashlib.scrypt(
        password.encode(),
        salt=salt.encode(),
        n=131072,
        r=8,
        p=1,
        maxmem=192 * 1024 * 1024,
        dklen=64,
    ).hex()
    if op == "register":
        require(not row, "Choose a different username.", 409)
        user = db.execute(
            "INSERT INTO users(name,salt,secret) VALUES(?,?,?)", (name, salt, secret)
        ).lastrowid
    else:
        require(
            row and hmac.compare_digest(secret, row["secret"]),
            "Check username and password.",
            401,
        )
        user = row["id"]
    raw = secrets.token_hex(32)
    now = int(time.time() * 1000)
    db.execute("DELETE FROM sessions WHERE token=? OR expires<=?", (old, now))
    db.execute(
        "INSERT INTO sessions VALUES(?,?,?)", (digest(raw), user, now + 86400000)
    )
    return {"name": name}, raw


def summary(db, user):
    def records(kind):
        rows = query(
            db,
            "SELECT id,body FROM records WHERE user=? AND kind=? ORDER BY id DESC LIMIT 500",
            user,
            kind,
        )
        return [dict(json.loads(r["body"]), id=r["id"]) for r in rows]

    orders, events = records("order"), records("event")
    reserved, reviews, honour = {}, {}, {}
    for x in orders:
        if x.get("slot"):
            reserved[x["slot"]] = reserved.get(x["slot"], 0) + 1
    for x in events:
        if x.get("ratings"):
            reviews.setdefault(str(x["i"]), []).append(x["ratings"])
    for x in records("visit"):
        honour.setdefault(x["restaurant"], []).append(x["outcome"])
    budget = one(
        db, 'SELECT ceiling AS "limit",locked AS "lock" FROM budgets WHERE user=?', user
    )
    if budget:
        budget["lock"] = bool(budget["lock"])
    menus = query(
        db,
        "SELECT hostel,date,meal,menu,count,shared.user IS NOT NULL AS shared FROM menus LEFT JOIN shared USING(user,hostel,date,meal) WHERE menus.user=? ORDER BY date DESC,meal",
        user,
    )
    for row in menus:
        row["shared"] = bool(row["shared"])
    return dict(
        **budget,
        access=role(db, user),
        reviews=reviews,
        honour=honour,
        reserved=reserved,
        entries=menus,
        orders=orders[:6],
        event=next((x for x in events if x["stage"] < 3), None),
        cart=json.loads(
            one(db, "SELECT body FROM carts WHERE user=?", user).get("body", "{}")
        ),
        loads=dict(db.execute("SELECT slot,count(*) FROM reservations GROUP BY slot")),
        approved=query(
            db,
            "SELECT place hostel,date,meal,menu FROM approved ORDER BY date DESC LIMIT 100",
        ),
        sharedEntries=query(
            db,
            "SELECT DISTINCT hostel,date,meal,menu FROM menus JOIN shared USING(user,hostel,date,meal) WHERE menus.user<>? ORDER BY date DESC LIMIT 30",
            user,
        ),
    )


def meal_action(db, user, op, d):
    place = resolve(db, d["hostel"])
    day, meal = period(d)
    key = (user, place, day, meal)
    if op == "feedback":
        body = {
            k: integer(d[k], 0, 1)
            for k in ("ate", "side", "purchase", "satisfied", "swiggy", "visit")
        }
        body.update(quality=integer(d["quality"], 1, 5), spend=d["spend"])
        require(body["spend"] in ("", "0-100", "101-200", "201-350", "351+"))
        require(
            day <= today()
            and (
                body["purchase"]
                or not any(body[k] for k in ("visit", "side", "swiggy"))
            ),
            "Check the date and purchases.",
            422,
        )
        db.execute(
            "INSERT OR REPLACE INTO signals VALUES(?,?,?,?,?,?)",
            (*key, json.dumps(body), flag(d["consent"])),
        )
        return {"ok": True}
    if op == "remove":
        db.execute(
            "DELETE FROM menus WHERE user=? AND hostel=? AND date=? AND meal=?", key
        )
        db.execute(
            "DELETE FROM versions WHERE user=? AND place=? AND date=? AND meal=?", key
        )
        return summary(db, user)
    menu = d["menu"].strip()
    count = d["count"]
    require(3 <= len(menu) <= 600)
    if count is not None:
        integer(count, 0, 10000)
    rows = query(
        db,
        "SELECT hostel,date,meal,menu,count FROM menus WHERE user=? ORDER BY date DESC,meal",
        user,
    )
    if op == "forecast":
        target = dict(
            hostel=place,
            date=day,
            meal=meal,
            menu=menu,
            pickup=d.get("pickup"),
            restaurant=d.get("restaurant"),
        )
        return dict(
            learning.report(rows, target), models=learning.models(db, user, target)
        )
    require(count is None or day < today(), "Use a completed day.", 422)
    require(
        len(rows) < 300
        or one(
            db,
            "SELECT 1 FROM menus WHERE user=? AND hostel=? AND date=? AND meal=?",
            *key,
        ),
        "Remove an older entry.",
        409,
    )
    db.execute("INSERT OR REPLACE INTO menus VALUES(?,?,?,?,?,?)", (*key, menu, count))
    if flag(d.get("shared", False)):
        db.execute("INSERT INTO shared VALUES(?,?,?,?)", key)
    return summary(db, user)


def advance(db, user, op, d):
    kind = "order" if op == "advance" else "event"
    key = (user, kind, integer(d["id"], 1, 2**53 - 1))
    row = one(db, "SELECT body FROM records WHERE user=? AND kind=? AND id=?", *key)
    require(row, "Record not found.", 404)
    body = json.loads(row["body"])
    if op == "advance":
        require(d["status"] == body["status"] < 2, "Refresh order status.", 409)
        require(
            body["status"] != 1 or d.get("code") == body["code"], "Incorrect code.", 422
        )
        body["status"] += 1
    else:
        require(d["stage"] == body["stage"] < 3, "Refresh event.", 409)
        if d.get("cancel") is True and body["stage"] < 2:
            body["stage"] = 4
        else:
            if body["stage"] == 2:
                require(isinstance(d["ratings"], list) and len(d["ratings"]) == 7)
                body["ratings"] = [
                    integer(int(v) if isinstance(v, str) else v, 1, 5)
                    for v in d["ratings"]
                ]
            body["stage"] += 1
    db.execute(
        "UPDATE records SET body=? WHERE user=? AND kind=? AND id=?",
        (json.dumps(body), *key),
    )


def action(db, user, op, d):
    if op in ("feedback", "forecast", "manage"):
        throttle((op, user), 60 if op == "forecast" else 40)
    if op == "manage":
        return manage(db, user, d)
    if op in ("menu", "remove", "forecast", "feedback"):
        return meal_action(db, user, op, d)
    if op == "versions":
        return query(
            db, "SELECT * FROM versions WHERE user=? ORDER BY rowid DESC LIMIT 30", user
        )
    if op == "preference":
        db.execute(
            "INSERT OR REPLACE INTO preferences VALUES(?,?)",
            (user, resolve(db, d["hostel"])),
        )
        return {"ok": True}
    if op == "budget":
        db.execute(
            "INSERT OR REPLACE INTO budgets VALUES(?,?,?)",
            (user, integer(d["limit"], 1, 100000), flag(d["lock"])),
        )
        return {"limit": d["limit"], "lock": d["lock"]}
    if op == "cart":
        commerce.kitchen(d["cart"])
        db.execute(
            "INSERT OR REPLACE INTO carts VALUES(?,?)", (user, json.dumps(d["cart"]))
        )
        return {"ok": True}
    if op in ("order", "event", "visit"):
        require(str(uuid.UUID(d["request"])) == d["request"])
        key = (user, op, d["request"])
        profile = summary(db, user)
        if one(
            db, "SELECT id FROM records WHERE user=? AND kind=? AND request=?", *key
        ):
            return profile
        if op == "order":
            body = commerce.order(db, d, profile)
            db.execute("DELETE FROM carts WHERE user=?", (user,))
        elif op == "event":
            body = commerce.event(d, profile)
        else:
            body = commerce.visit(d)
        db.execute(
            "INSERT INTO records(user,kind,request,body) VALUES(?,?,?,?)",
            (*key, json.dumps(body)),
        )
    elif op in ("stage", "advance"):
        advance(db, user, op, d)
    else:
        raise Problem(404, "Unknown operation.")
    return summary(db, user)


def dispatch(db, op, data, token, actor):
    with lock:
        if op == "directory":
            return directory(db), None
        if op == "density":
            return query(
                db,
                "SELECT cell,month,purchases FROM demand_aggregates WHERE month=?",
                today()[:7],
            ), None
        old = digest(token)
        student = one(
            db,
            "SELECT users.id,name FROM sessions JOIN users ON users.id=sessions.user WHERE token=? AND expires>?",
            old,
            int(time.time() * 1000),
        )
        user = student.get("id")
        if op == "me":
            if not student:
                return {"name": None}, None
            return dict(
                summary(db, user),
                name=student["name"],
                **one(db, "SELECT hostel FROM preferences WHERE user=?", user),
            ), None
        require(
            not actor or actor == student.get("name"),
            "Your account changed. Refresh.",
            409,
        )
        login = op in ("login", "logout", "register")
        require(user or login, "Please sign in again.", 401)
        if op != "scan":
            db.execute("BEGIN IMMEDIATE")
            try:
                result = (
                    auth(db, op, data, old)
                    if login
                    else (action(db, user, op, data), None)
                )
                db.commit()
                return result
            except Exception:
                db.rollback()
                raise
    throttle(("scan", user), 6)
    require(scanner.acquire(False), "Scan in progress.", 429)
    try:
        return scan(data), None
    finally:
        scanner.release()
