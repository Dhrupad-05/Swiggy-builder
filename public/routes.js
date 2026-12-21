import { meters, inside, valid } from "./geo.js";
import { gate, minutes } from "./model.js";
function crosses(a, b, c, d) {
  const side = ([x, y], [u, v], [m, n]) =>
    Math.sign((u - x) * (n - y) - (v - y) * (m - x));
  return (
    Math.max(a[0], b[0]) >= Math.min(c[0], d[0]) &&
    Math.max(c[0], d[0]) >= Math.min(a[0], b[0]) &&
    Math.max(a[1], b[1]) >= Math.min(c[1], d[1]) &&
    Math.max(c[1], d[1]) >= Math.min(a[1], b[1]) &&
    side(a, b, c) * side(a, b, d) <= 0 &&
    side(c, d, a) * side(c, d, b) <= 0
  );
}
export function rankGates(places, state, eta, used = {}) {
  const origin = places.find(
    (x) => x.id === state.hostel && x.kind === "hostel",
  );
  if (!origin?.point || !Number.isFinite(eta)) return [];
  const local = places.filter((x) => x.campus === origin.campus);
  const restricted = local.filter((x) => x.kind === "restricted" && x.boundary);
  return local
    .filter((x) => ["pickup", "gate"].includes(x.kind) && x.policy && x.point)
    .map((x) => {
      const policy = x.policy,
        path = policy.paths?.find((t) => t.from === origin.id)?.line;
      const verified =
        path?.length >= 2 &&
        path.every(valid) &&
        meters(path[0], origin.point) < 15 &&
        meters(path.at(-1), x.point) < 15;
      const line = verified ? path : [origin.point, x.point];
      const blocked = restricted.some(({ boundary: r }) =>
        line.some(
          (p, i) =>
            inside(p, r) ||
            (i && r.slice(1).some((v, k) => crosses(line[i - 1], p, r[k], v))),
        ),
      );
      const distance = line
        .slice(1)
        .reduce((n, p, i) => n + meters(line[i], p), 0);
      const walk = Math.max(1, Math.ceil(distance / 72));
      const g = gate(
        {
          ...state,
          zone: x.id,
          walk,
          slots: policy.capacity,
          curfew: [state.curfew, policy.curfew, policy.close].sort()[0],
          pool: true,
          reserved: used,
        },
        eta,
      );
      const reason =
        blocked || !policy.allowed || !policy.days.includes(state.day)
          ? "Restricted"
          : g.reason ||
            (g.arrival < policy.open
              ? "Closed"
              : !verified
                ? "Estimate only · approved path needed"
                : "");
      const wait = minutes(g.arrival) - minutes(state.now) - eta;
      return {
        ...g,
        reason,
        id: x.id,
        name: x.name,
        distance,
        walk,
        line: verified && !blocked ? line : null,
        wait,
        load: 1 - g.free / policy.capacity,
        score: walk + wait + 10 * (1 - g.free / policy.capacity),
      };
    })
    .sort(
      (a, b) => Number(!!a.reason) - Number(!!b.reason) || a.score - b.score,
    );
}
