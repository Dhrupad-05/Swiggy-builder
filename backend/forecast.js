// Fit a regularized linear model on log demand. The sparse vocabulary is
// constructed separately inside each training fold to avoid future data.
export const features = (row) => [
  ...new Set([
    "day:" + new Date(row.date + "T00:00:00Z").getUTCDay(),
    "meal:" + row.meal,
    "hostel:" + row.hostel,
    ...["campus", "university", "cell", "event", "calendar", "weather", "prior"]
      .filter((k) => row[k] != null)
      .map((k) => k + ":" + row[k]),
    "period:" + row.meal + new Date(row.date + "T00:00:00Z").getUTCDay(),
    ...(row.menu
      .toLowerCase()
      .normalize("NFKC")
      .match(/[\p{L}\p{M}]+/gu)
      ?.slice(0, 32)
      .map((t) => "dish:" + t) ?? []),
  ]),
];
export function fit(rows) {
  if (!rows.length) throw Error("Missing examples");
  const x = rows.map(features),
    y = rows.map((r) => Math.log1p(r.count));
  const bias = y.reduce((a, b) => a + b, 0) / rows.length;
  const w = new Map();
  // Batch gradient descent with L2 shrinkage, normalized by maximum row norm.
  const rate = 0.85 / (Math.max(...x.map((r) => r.length)) + 0.03);
  const score = (keys) => keys.reduce((n, k) => n + (w.get(k) || 0), bias);
  for (let epoch = 0; epoch < 120; epoch++) {
    const g = new Map();
    x.forEach((keys, i) => {
      const diff = (score(keys) - y[i]) / rows.length;
      for (const k of keys) g.set(k, (g.get(k) || 0) + diff);
    });
    for (const [k, v] of g) {
      const old = w.get(k) || 0;
      w.set(k, old - rate * (v + 0.03 * old));
    }
  }
  return (row) =>
    Math.min(10000, Math.max(0, Math.round(Math.expm1(score(features(row))))));
}
export function report(rows, target) {
  const prior = rows
    .filter((r) => Number.isInteger(r.count) && r.date < target.date)
    .sort((a, b) => a.date.localeCompare(b.date))
    .slice(-250);
  const n = prior.length,
    days = new Set(prior.map((r) => r.date)).size;
  const output = { n, days, estimate: null, metrics: null };
  if (n < 6 || days < 4) return output;
  const cut = prior[Math.floor(n * 0.8)].date;
  const train = prior.filter((r) => r.date < cut),
    test = prior.filter((r) => r.date >= cut);
  if (train.length >= 4) {
    const predict = fit(train);
    const mean = train.reduce((sum, r) => sum + r.count, 0) / train.length;
    const mae = (f) =>
      Math.round(
        (test.reduce((sum, r) => sum + Math.abs(r.count - f(r)), 0) * 10) /
          test.length,
      ) / 10;
    output.metrics = {
      mae: mae(predict),
      baseline: mae(() => mean),
      heldOut: test.length,
    };
  }
  output.estimate = fit(prior)(target);
  return output;
}
