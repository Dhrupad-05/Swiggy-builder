"""Train sparse models locally. No provider responses or demo sales are training labels."""

import json
import math
import re
import unicodedata
from collections import defaultdict
from datetime import UTC, date, datetime
from statistics import fmean as mean

from .database import one, query

CONTEXT = ["campus", "university", "cell", "event", "calendar", "weather", "prior"]


def features(row):
    day = (date.fromisoformat(row["date"]).weekday() + 1) % 7
    text = unicodedata.normalize("NFKC", row["menu"].lower())
    tokens = re.findall(r"[^\W\d_]+", text)[:32]
    keys = [
        f"day:{day}",
        "meal:" + row["meal"],
        "hostel:" + row["hostel"],
        f"period:{row['meal']}{day}",
    ]
    keys.extend(f"{k}:{row[k]}" for k in CONTEXT if row.get(k) is not None)
    keys.extend("dish:" + word for word in tokens)
    return list(dict.fromkeys(keys))


def fit(rows, binary=False):
    """Logistic SGD for yes/no outcomes, log-count ridge for demand."""
    weights = defaultdict(float)
    X = [features(r) for r in rows]
    y = [r["count"] for r in rows]
    if binary:

        def prob(keys):
            score = sum(weights.get(k, 0) for k in ["bias", *keys])
            return 1 / (1 + math.exp(-score))

        for _ in range(45):
            for keys, label in zip(X, y):
                delta = label - prob(keys)
                for key in ["bias", *keys]:
                    weights[key] = weights[key] * 0.999 + 0.04 * delta
        return lambda row: prob(features(row))
    labels = list(map(math.log1p, y))
    intercept = mean(labels)
    rate = 0.85 / (max(map(len, X)) + 0.03)

    def score(keys):
        return intercept + sum(weights.get(k, 0) for k in keys)

    for _ in range(120):
        gradient = defaultdict(float)
        for keys, label in zip(X, labels):
            diff = (score(keys) - label) / len(rows)
            for key in keys:
                gradient[key] += diff
        for key, g in gradient.items():
            weights[key] -= rate * (g + 0.03 * weights[key])

    def predict(row):
        log_count = min(math.log1p(10000), score(features(row)))
        return max(0, math.floor(math.expm1(log_count) + 0.5))

    return predict


def history(rows, target):
    return sorted(
        (r for r in rows if r["date"] < target["date"] and r["count"] is not None),
        key=lambda r: r["date"],
    )[-250:]


def split(rows):
    cut = rows[int(0.8 * len(rows))]["date"]
    return [r for r in rows if r["date"] < cut], [r for r in rows if r["date"] >= cut]


def report(rows, target):
    """Account-specific benchmark retained for existing Mess+ menus."""
    prior = history(rows, target)
    days = len({r["date"] for r in prior})
    result = dict(n=len(prior), days=days, estimate=None, metrics=None)
    if len(prior) < 6 or days < 4:
        return result
    train, test = split(prior)
    if len(train) >= 4:
        avg = mean(r["count"] for r in train)

        def mae(model):
            return round(mean(abs(r["count"] - model(r)) for r in test), 1)

        result["metrics"] = dict(
            mae=mae(fit(train)), baseline=mae(lambda _: avg), heldOut=len(test)
        )
    result["estimate"] = fit(prior)(target)
    return result


def with_prior(rows, binary):
    """Only labels from earlier dates in this training fold are visible."""

    def enrich(row):
        earlier = [
            x["count"]
            for x in rows
            if x["date"] < row["date"] and x["meal"] == row["meal"]
        ]
        lag = (
            math.floor(mean(earlier) * (4 if binary else 0.1) + 0.5)
            if earlier
            else None
        )
        return dict(row, prior=lag)

    model = fit([enrich(r) for r in rows], binary)
    return lambda row: model(enrich(row))


def evaluate(rows, target, binary):
    prior = history([r for r in rows if r["hostel"] == target["hostel"]], target)
    cold = dict(n=len(prior), prediction=None, metrics=None)
    if len(prior) < 10 or len({r["date"] for r in prior}) < 6:
        return cold
    train, test = split(prior)
    if len(train) < 6 or binary and len({r["count"] for r in train}) < 2:
        return cold
    avg = mean(r["count"] for r in train)
    pred = list(map(with_prior(train, binary), test))
    y = [r["count"] for r in test]
    err = [abs(a - b) for a, b in zip(pred, y)]
    metrics = dict(heldOut=len(test), cut=test[0]["date"])

    def ratio(a, b):
        return a / b if b else None

    if binary:
        pos = [p for p, v in zip(pred, y) if v]
        neg = [p for p, v in zip(pred, y) if not v]
        tp = sum(p >= 0.5 for p in pos)
        yes = sum(p >= 0.5 for p in pred)
        metrics.update(
            precision=ratio(tp, yes),
            recall=ratio(tp, len(pos)),
            f1=ratio(2 * tp, yes + len(pos)),
            auc=mean((a > b) + 0.5 * (a == b) for a in pos for b in neg)
            if pos and neg
            else None,
            brier=mean(e * e for e in err),
            baselineBrier=mean((v - avg) ** 2 for v in y),
            calibrationGap=mean(pred) - mean(y),
        )
    else:
        metrics.update(
            mae=mean(err),
            baselineMAE=mean(abs(v - avg) for v in y),
            rmse=math.sqrt(mean(e * e for e in err)),
            wape=ratio(sum(err), sum(y)),
            underprediction=mean(a < b for a, b in zip(pred, y)),
        )
    return dict(
        n=len(prior),
        prediction=round(with_prior(prior, binary)(target), 3),
        metrics={
            k: round(v, 3) if isinstance(v, float) else v for k, v in metrics.items()
        },
    )


def models(db, user, target):
    def context(key):
        return one(
            db,
            "SELECT p.campus,p.kind,c.university,h.cell FROM places p JOIN campuses c ON c.id=p.campus LEFT JOIN h3_cells h ON h.place=p.id AND res=9 WHERE p.id=?",
            key,
        )

    home = context(target["hostel"])
    signals = query(
        db,
        """SELECT s.body,s.date,s.meal,s.place hostel,coalesce(m.menu,'') menu FROM signals s LEFT JOIN menus m
    ON m.user=s.user AND m.hostel=s.place AND m.meal=s.meal AND m.date=s.date
    WHERE s.user=? AND s.place=? AND s.date<? ORDER BY s.date DESC LIMIT 250""",
        user,
        target["hostel"],
        target["date"],
    )
    output = {}
    for objective in ["satisfied", "purchase", "hostel", "pickup", "restaurant"]:
        binary = objective in ("satisfied", "purchase")
        key = target["hostel"] if binary else target.get(objective)
        if not key:
            continue
        loc = context(key)
        if (
            loc.get("campus") != home["campus"]
            or not binary
            and loc["kind"] != objective
        ):
            continue
        if binary:
            rows = [
                dict(r, **loc, count=json.loads(r["body"])[objective]) for r in signals
            ]
        else:
            rows = query(
                db,
                "SELECT date,meal,menu,amount count,place hostel,context FROM observations WHERE place=? AND date<? ORDER BY date DESC LIMIT 250",
                key,
                target["date"],
            )
            for r in rows:
                r.update(json.loads(r.pop("context")))
        result = evaluate(rows, dict(target, **loc, hostel=key), binary)
        output[objective] = result
        if result["metrics"]:
            config = dict(
                version=1,
                status="experimental",
                source="personal" if binary else "reviewed totals",
                features=["hostel", "weekday", "meal", "period", "dish", *CONTEXT],
                algorithm="logistic SGD 45 epochs lr .04 decay .999"
                if binary
                else "log ridge 120 epochs L2 .03",
            )
            db.execute(
                "INSERT OR REPLACE INTO models VALUES(?,?,?,?,?,?,?,?)",
                (
                    user if binary else 0,
                    key,
                    objective,
                    target["date"],
                    datetime.now(UTC).isoformat(),
                    result["n"],
                    json.dumps(result["metrics"]),
                    json.dumps(config),
                ),
            )
    return output
