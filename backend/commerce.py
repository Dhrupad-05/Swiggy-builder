"""Reprice simulated purchases on the server. All amounts in demo rupees."""

import json
import math
import re
import secrets

from shapely.geometry import LineString, Polygon

from .database import DAYS, ROOT, directory, flag, integer, require, resolve

catalog = json.loads((ROOT / "data/demo.json").read_text(encoding="utf8"))
menu, partners = catalog["menu"], catalog["partners"]


def minutes(value):
    require(re.fullmatch(r"([01]\d|2[0-3]):[0-5]\d", value))
    return int(value[:2]) * 60 + int(value[3:])


def clock(n):
    return f"{n // 60:02}:{n % 60:02}"


def kitchen(cart):
    require(isinstance(cart, dict))
    for k, n in cart.items():
        require(re.fullmatch(r"[0-9]|1[01]", k))
        integer(n, 1, 20)
    ids = sorted(map(int, cart))
    require(len({menu[i]["shop"] for i in ids}) <= 1, "One kitchen per cart.", 422)
    return ids


def meters(a, b):
    lat, lon = map(math.radians, a)
    x, y = map(math.radians, b)
    h = (
        math.sin((lat - x) / 2) ** 2
        + math.cos(lat) * math.cos(x) * math.sin((lon - y) / 2) ** 2
    )
    return math.floor(12742000 * math.asin(min(1, math.sqrt(h))) + 0.5)


def order(db, s, profile):
    ids = kitchen(s["cart"])
    require(ids, "Empty cart.", 422)
    pool = flag(s["pool"])
    food = sum(menu[i]["price"] * s["cart"][str(i)] for i in ids)
    pack, delivery, fee = (30, 35, 15) if food >= 250 else (9, 15, 5)
    total = (
        food
        + pack
        + (5 if pool else delivery)
        + fee
        + (food + pack + 10) // 20
        - (20 if flag(s["offer"]) and food >= 100 else 0)
    )
    require(
        not profile.get("lock") or total <= profile["limit"],
        "Above saved account limit.",
        409,
    )
    require(
        not flag(s["lock"]) or total <= integer(s["limit"], 1, 100000),
        "Budget exceeded.",
        409,
    )
    places = {p["id"]: p for p in directory(db)}
    origin = places[resolve(db, s["hostel"])]
    day, zone = s["day"], s["zone"]
    require(
        day in DAYS
        and zone in ("Main gate", "Hostel hub")
        and s["meal"] in ("Breakfast", "Lunch", "Dinner")
    )
    now, cutoff = minutes(s["now"]), minutes(s["curfew"])
    eta = now + menu[ids[0]]["eta"]
    require(s["delay"] in (0, 15, 30) and type(s["delay"]) is int)
    arrival = ((eta + 14) // 15) * 15 + s["delay"] if pool else eta
    walk = integer(s["walk"], 1, 60)
    capacity = integer(s["slots"], 0, 10)
    pickup = s.get("pickupId")
    if pickup:
        target = places.get(pickup)
        require(
            pool
            and target
            and target["campus"] == origin["campus"]
            and target["kind"] in ("gate", "pickup")
            and target.get("point")
            and origin.get("point"),
            "Choose an approved pickup.",
            409,
        )
        policy = target["policy"]
        require(
            policy
            and policy["allowed"]
            and day in policy["days"]
            and arrival >= minutes(policy["open"]),
            "Pickup unavailable.",
            409,
        )
        line = next(
            (r["line"] for r in policy["paths"] if r["from"] == origin["id"]), None
        )
        require(
            line
            and meters(line[0], origin["point"]) < 15
            and meters(line[-1], target["point"]) < 15,
            "Reviewed route required.",
            409,
        )
        route = LineString(line)
        for p in places.values():
            if (
                p["campus"] == origin["campus"]
                and p["kind"] == "restricted"
                and p.get("boundary")
            ):
                require(
                    not route.intersects(Polygon(p["boundary"])),
                    "Restricted path.",
                    409,
                )
        walk = max(1, math.ceil(sum(meters(a, b) for a, b in zip(line, line[1:])) / 72))
        cutoff = min(cutoff, minutes(policy["close"]), minutes(policy["curfew"]))
        capacity = policy["capacity"]
        zone = target["name"]
    else:
        require(zone != "Hostel hub" or flag(s["permit"]), "Pass required.", 409)
    leave = arrival - walk - 2
    require(leave >= now and arrival + 5 <= cutoff, "Check walk and curfew.", 409)
    slot = "/".join([day, pickup or zone, clock(arrival)]) if pool else None
    if pool:
        used = profile["loads" if pickup else "reserved"].get(slot, 0)
        require(used < capacity, "No rider slots left.", 409)
        if pickup:
            db.execute("INSERT INTO reservations VALUES(?,?)", (s["request"], slot))
    code = str(1000 + secrets.randbelow(9000))
    return dict(
        status=0,
        total=total,
        slot=slot,
        code=code,
        items=", ".join(str(s["cart"][str(i)]) + " × " + menu[i]["name"] for i in ids),
        pickup=" · ".join(
            [
                day,
                origin["name"],
                zone,
                "Leave " + clock(leave),
                "Collect " + clock(arrival),
                "Demo code " + code,
            ]
        ),
    )


def event(s, profile):
    require(not profile["event"], "Finish current event first.", 409)
    i = integer(s["i"], 0, 2)
    v, n = integer(s["v"], 0, 500), integer(s["n"], 0, 500)
    fund = integer(s["fund"], 1, 500000)
    require(s["venue"] in ("Auditorium", "Sports ground", "Main gate"))
    duration = minutes(s["by"]) - minutes(s["start"])

    def quote(j):
        name, a, b, cap, prep, base, count = partners[j]
        reviews = profile["reviews"].get(str(j), [])
        ratings = [
            (r * count + sum(row[k] for row in reviews)) / (count + len(reviews))
            for k, r in enumerate(base)
        ]
        score = sum(
            x * w for x, w in zip(ratings, [0.2, 0.2, 0.2, 0.2, 0.1, 0.05, 0.05])
        )
        food = a * v + b * n
        total = math.floor(food * (0.95 if v + n >= 200 else 1) + 0.5) + 300
        if 10 <= v + n <= cap and total <= fund and duration >= prep:
            return dict(
                i=j,
                v=v,
                n=n,
                stage=0,
                fund=fund,
                venue=s["venue"],
                start=s["start"],
                by=s["by"],
                name=name,
                score=score,
                ratings=ratings,
                count=count + len(reviews),
                qty=v + n,
                vegUnit=a,
                nonVegUnit=b,
                discount=food + 300 - total,
                delivery=300,
                total=total,
                reason="",
                prep=prep,
                cap=cap,
            )

    chosen = quote(i)
    require(chosen, "Check capacity, budget and lead time.", 422)
    chosen["backup"] = next(
        (p[0] for j, p in enumerate(partners) if i != j and quote(j)),
        "No other eligible kitchen",
    )
    return chosen


def visit(s):
    keys = ["restaurant", "week", "visit", "people", "amount", "stacking"]
    require(
        s["restaurant"] in [p[0] for p in partners]
        and s["week"] in ("Weekday", "Weekend")
        and s["stacking"] in ("Yes", "No")
    )
    require(
        integer(s["amount"], 1, 100000) >= 500
        and integer(s["people"], 1, 100) <= 6
        and 720 <= minutes(s["visit"]) <= 1260
        and s["week"] == "Weekday"
        and s["stacking"] == "No"
        and s.get("ack") == "Confirmed"
        and s.get("ackKey") == "/".join(str(s[k]) for k in keys),
        "Offer conditions changed.",
        409,
    )
    return dict({k: s[k] for k in keys}, outcome=integer(s["outcome"], 0, 1))
