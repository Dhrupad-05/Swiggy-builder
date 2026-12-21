import { fit, features } from "./forecast.js";
import { z } from "zod";
import { fail } from "./account.js";
const mean = (a) => a.reduce((s, x) => s + x, 0) / a.length;
const ratio = (a, b) => (b ? a / b : null);
const round = (x) => (x == null ? null : Math.round(x * 1000) / 1000);
export function classifier(train) {
  const w = new Map(),
    sig = (x) => 1 / (1 + Math.exp(-x));
  const keys = (r) => ["bias", ...features(r)];
  const predict = (r) => sig(keys(r).reduce((n, k) => n + (w.get(k) || 0), 0));
  for (let i = 0; i < 45; i++)
    for (const r of train) {
      const delta = r.count - predict(r);
      for (const k of keys(r)) w.set(k, (w.get(k) || 0) * 0.999 + 0.04 * delta);
    }
  return predict;
}
export function evaluate(history, target, binary) {
  const a = history
    .filter((r) => r.date < target.date && r.hostel === target.hostel)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-250);
  const cold = { n: a.length, prediction: null, metrics: null };
  if (a.length < 10 || new Set(a.map((x) => x.date)).size < 6) return cold;
  const date = a[Math.floor(a.length * 0.8)].date,
    train = a.filter((x) => x.date < date),
    test = a.filter((x) => x.date >= date);
  if (
    train.length < 6 ||
    (binary && new Set(train.map((x) => x.count)).size < 2)
  )
    return cold;
  // Construct past-only averages separately within each split.
  const lag = (r, history) => {
    const earlier = history.filter((x) => x.date < r.date && x.meal === r.meal);
    return {
      ...r,
      prior: earlier.length
        ? Math.round(mean(earlier.map((x) => x.count)) * (binary ? 4 : 0.1))
        : null,
    };
  };
  const fitModel = binary ? classifier : fit;
  const model = (history) => {
    const predictor = fitModel(history.map((r) => lag(r, history)));
    return (row) => predictor(lag(row, history));
  };
  const f = model(train),
    prior = mean(train.map((x) => x.count));
  const y = test.map((x) => x.count),
    p = test.map(f),
    err = p.map((v, i) => Math.abs(y[i] - v));
  let metrics = { heldOut: p.length, cut: date };
  if (binary) {
    const pos = p.filter((_, i) => y[i]),
      neg = p.filter((_, i) => !y[i]),
      yes = (v) => v >= 0.5;
    const tp = pos.filter(yes).length,
      fp = neg.filter(yes).length;
    Object.assign(metrics, {
      precision: ratio(tp, tp + fp),
      recall: ratio(tp, pos.length),
      f1: ratio(2 * tp, tp + fp + pos.length),
      auc:
        pos.length && neg.length
          ? mean(
              pos.map((v) =>
                mean(neg.map((u) => (v === u ? 0.5 : Number(v > u)))),
              ),
            )
          : null,
      brier: mean(err.map((e) => e * e)),
      baselineBrier: mean(y.map((v) => (v - prior) ** 2)),
      calibrationGap: mean(p) - mean(y),
    });
  } else
    Object.assign(metrics, {
      mae: mean(err),
      baselineMAE: mean(y.map((v) => Math.abs(v - prior))),
      rmse: Math.sqrt(mean(err.map((e) => e * e))),
      wape: ratio(mean(err), mean(y)),
      underprediction: mean(p.map((v, i) => Number(v < y[i]))),
    });
  return {
    n: a.length,
    prediction: round(model(a)(target)),
    metrics: Object.fromEntries(
      Object.entries(metrics).map(([k, v]) => [
        k,
        typeof v === "number" ? round(v) : v,
      ]),
    ),
  };
}
export const today = () =>
  new Date(Date.now() + 19800000).toISOString().slice(0, 10);
export function feedback(db, user, input, slot) {
  const flag = z.number().int().min(0).max(1);
  const { hostel, date, meal, consent, ...body } = z
    .object({
      ...slot,
      date: z.iso.date(),
      consent: z.boolean(),
      ate: flag,
      side: flag,
      swiggy: flag,
      visit: flag,
      purchase: flag,
      satisfied: flag,
      quality: z.number().int().min(1).max(5),
      spend: z.enum(["", "0-100", "101-200", "201-350", "351+"]),
    })
    .parse(input);
  if (
    date > today() ||
    (!body.purchase && (body.swiggy || body.visit || body.side))
  )
    fail(422, "Check meal date and purchase answers.");
  db.prepare("INSERT OR REPLACE INTO signals VALUES(?,?,?,?,?,?)").run(
    user,
    hostel,
    date,
    meal,
    JSON.stringify(body),
    +consent,
  );
  return { ok: true };
}
export function models(db, user, target) {
  const context = db
    .prepare(
      "SELECT p.campus,c.university,h.cell FROM places p JOIN campuses c ON c.id=p.campus LEFT JOIN h3_cells h ON h.place=p.id AND res=9 WHERE p.id=?",
    )
    .get(target.hostel);
  const signals = db
    .prepare(
      "SELECT s.body,s.date,s.meal,s.place hostel,coalesce(m.menu,\x27\x27) menu FROM signals s LEFT JOIN menus m ON m.user=s.user AND m.hostel=s.place AND m.meal=s.meal AND m.date=s.date WHERE s.user=? AND s.place=? AND s.date<? ORDER BY s.date DESC LIMIT 250",
    )
    .all(user, target.hostel, target.date);
  const output = {};
  for (const objective of [
    "satisfied",
    "purchase",
    "hostel",
    "pickup",
    "restaurant",
  ]) {
    const personal = ["satisfied", "purchase"].includes(objective);
    const id =
      personal || objective === "hostel" ? target.hostel : target[objective];
    if (!id) continue;
    const loc = db
      .prepare(
        "SELECT p.campus,p.kind,c.university,h.cell FROM places p JOIN campuses c ON c.id=p.campus LEFT JOIN h3_cells h ON h.place=p.id AND res=9 WHERE p.id=?",
      )
      .get(id);
    if (
      !loc ||
      loc.campus !== context.campus ||
      (!personal && loc.kind !== objective)
    )
      continue;
    const rows = personal
      ? signals.map((r) => ({ ...r, count: JSON.parse(r.body)[objective] }))
      : db
          .prepare(
            "SELECT date,meal,menu,amount count,place hostel,context FROM observations WHERE place=? AND date<? ORDER BY date DESC LIMIT 250",
          )
          .all(id, target.date);
    const data = rows.map((r) => ({
      ...r,
      ...(personal ? context : JSON.parse(r.context)),
    }));
    const result = evaluate(data, { ...target, ...loc, hostel: id }, personal);
    output[objective] = result;
    if (result.metrics)
      db.prepare("INSERT OR REPLACE INTO models VALUES(?,?,?,?,?,?,?,?)").run(
        personal ? user : 0,
        id,
        objective,
        target.date,
        new Date().toISOString(),
        result.n,
        JSON.stringify(result.metrics),
        JSON.stringify({
          version: 1,
          status: "experimental",
          source: personal ? "personal" : "reviewed totals",
          features: [
            "hostel",
            "campus",
            "university",
            "cell",
            "meal",
            "weekday",
            "period",
            "prior",
            "dish",
            "event",
            "weather",
            "calendar",
          ],
          algorithm: personal
            ? "logistic SGD 45 epochs lr .04 decay .999"
            : "log ridge 120 epochs L2 .03",
        }),
      );
  }
  return output;
}
