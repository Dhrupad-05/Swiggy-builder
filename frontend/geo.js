export const valid = (p) =>
  Array.isArray(p) &&
  p.length === 2 &&
  p.every(Number.isFinite) &&
  Math.abs(p[0]) <= 90 &&
  Math.abs(p[1]) <= 180;
export function meters(a, b) {
  if (!valid(a) || !valid(b)) return Infinity;
  const rad = Math.PI / 180;
  return Math.round(
    12742000 *
      Math.asin(
        Math.min(
          1,
          Math.sqrt(
            Math.sin(((a[0] - b[0]) * rad) / 2) ** 2 +
              Math.cos(a[0] * rad) *
                Math.cos(b[0] * rad) *
                Math.sin(((a[1] - b[1]) * rad) / 2) ** 2,
          ),
        ),
      ),
  );
}
export function inside([y, x], ring) {
  let odd = false;
  for (let i = 1; i < ring.length; i++) {
    const [a, b] = ring[i - 1],
      [c, d] = ring[i];
    if (a > y !== c > y && x < ((d - b) * (y - a)) / (c - a) + b) odd = !odd;
  }
  return odd;
}
export function nearby(places, p, accuracy = 0) {
  if (!valid(p) || !Number.isFinite(accuracy) || accuracy < 0)
    throw Error("Invalid position");
  const zones = places.filter((x) => x.boundary && inside(p, x.boundary));
  const campuses = zones.filter((x) => x.kind === "campus");
  const points = places
    .map((x) => ({ ...x, distance: meters(p, x.point) }))
    .filter((x) => x.distance <= 2000)
    .sort((a, b) => a.distance - b.distance);
  const candidates = points.filter(
    (x) =>
      x.kind === "hostel" &&
      x.distance <= Math.min(300, accuracy + 50) &&
      (!campuses.length || campuses.some((c) => c.campus === x.campus)),
  );
  return {
    zones,
    points,
    candidates,
    confidence:
      accuracy > 60
        ? "Low accuracy"
        : campuses.length > 1 || candidates.length > 1
          ? "Ambiguous"
          : !candidates.length
            ? "No nearby hostel"
            : campuses.length === 1 &&
                candidates[0].boundary &&
                zones.some((z) => z.id === candidates[0].id)
              ? "High"
              : "Nearby only",
  };
}
export const normalize = (s) =>
  s
    .toLowerCase()
    .replace(/block/g, "")
    .replace(/[^a-z0-9]/g, "");
export function matchesPlace(x, q) {
  return [
    x.name,
    x.campusName,
    x.universityName,
    x.city,
    x.state,
    ...(x.aliases || []),
  ].some((v) => v && normalize(v).includes(normalize(q)));
}
