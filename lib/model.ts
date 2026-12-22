export class Issue extends Error {}
export function check(ok: unknown, msg: string): asserts ok {
  if (!ok) throw new Issue(msg);
}
export type Dish = {
  id: string;
  name: string;
  price: number;
  veg?: boolean;
  image?: string;
  section: string;
  available: boolean;
};
export type Line = { user: string; id: string; qty: number };
export type Bill = {
  total: number;
  delivery: number;
  base: number;
  other: number;
  shares: Record<string, number>;
  cash: boolean;
  paymentMethod: string;
  methods: string[];
  cartId?: string;
};
export type State = {
  mode?: "solo" | "invite" | "hostel";
  hostelKey?: string;
  pin?: import("./location").Pin;
  tracking?: {
    status: string;
    eta?: string;
    updated: number;
    done: boolean;
    next: number;
  };
  label: string;
  restaurant: string;
  kitchen: string;
  menu: Dish[];
  next: number | null;
  addressId: string;
  address: string;
  people: Record<string, string>;
  lines: Line[];
  phase: "open" | "review" | "sending" | "placed" | "uncertain";
  bill?: Bill;
  order?: string;
  settled?: string[];
  limit: number;
};
export type Room = Omit<State, "addressId"> & {
  id: string;
  invite?: string;
  revision: number;
  host: boolean;
  closes: string;
};
export const money = (p: number) =>
  "₹" + (p / 100).toLocaleString("en-IN", { maximumFractionDigits: 2 });
export function quantities(lines: Line[]) {
  const map = new Map<string, number>();
  for (const l of lines) map.set(l.id, (map.get(l.id) || 0) + l.qty);
  return Array.from(map, ([menu_item_id, quantity]) => ({
    menu_item_id,
    quantity,
  }));
}
// Allocate fractional paise by largest remainder, breaking ties by member ID.
export function allocate(total: number, weights: Record<string, number>) {
  const ids = Object.keys(weights).sort(),
    sum = ids.reduce((n, id) => n + weights[id], 0);
  check(
    sum > 0 && Number.isSafeInteger(total) && total >= 0,
    "Cannot split this bill.",
  );
  const result: Record<string, number> = {};
  let left = total;
  for (const id of ids) {
    result[id] = Math.floor((total * weights[id]) / sum);
    left -= result[id];
  }
  ids.sort(
    (a, b) => ((total * weights[b]) % sum) - ((total * weights[a]) % sum),
  );
  for (let i = 0; i < left; i++) result[ids[i]]++;
  return result;
}
function paise(n: number) {
  check(
    Number.isFinite(n) && n >= 0 && n <= 100000,
    "Missing or invalid Swiggy price.",
  );
  return Math.round(n * 100);
}
export function price(s: State, response: any): Bill {
  const cart = response?.data,
    p = cart?.pricing,
    items = cart?.items,
    expected = quantities(s.lines);
  const mismatch =
    "Swiggy cart differs from this room. Check items in Swiggy before refreshing.";
  check(
    response?.addressId === s.addressId &&
      cart?.restaurant?.id === s.restaurant &&
      Array.isArray(items) &&
      items.length === expected.length &&
      p,
    mismatch,
  );
  const base: Record<string, number> = {};
  for (const item of expected) {
    const row = items.find((r: any) => r.menu_item_id === item.menu_item_id);
    check(
      row &&
        row.quantity === item.quantity &&
        row.in_stock !== false &&
        !row.variants?.length &&
        !row.addons?.length &&
        row.name === s.menu.find((d) => d.id === item.menu_item_id)?.name,
      mismatch,
    );
    const weights = Object.fromEntries(
      s.lines
        .filter((l) => l.id === item.menu_item_id)
        .map((l) => [l.user, l.qty]),
    );
    for (const [u, n] of Object.entries(allocate(paise(row.subtotal), weights)))
      base[u] = (base[u] || 0) + n;
  }
  const total = paise(p.to_pay),
    delivery = paise(p.delivery_charge),
    sum = Object.values(base).reduce((a, b) => a + b, 0);
  check(
    total > 0 && total <= 100000,
    "Swiggy requires a positive total of at most ₹1,000.",
  );
  const other = total - sum - delivery;
  const equal = Object.fromEntries(Object.keys(base).map((id) => [id, 1]));
  const fees = allocate(Math.max(total - sum, 0), equal);
  const shares =
    total < sum
      ? allocate(total, base)
      : Object.fromEntries(
          Object.keys(base).map((id) => [id, base[id] + fees[id]]),
        );
  const methods: string[] = response.availablePaymentMethods ?? [];
  const options: any[] = response.paymentOptions?.allMethods ?? [];
  const isCash = (x: string) => /^(cash|cod|cash on delivery)$/i.test(x);
  const opt = options.find((o) => isCash(o.id) || isCash(o.displayName));
  const cod = response.paymentOptions?.cod;
  const paymentMethod = cod?.id || opt?.id || methods.find(isCash) || "";
  const cash =
    Boolean(paymentMethod) &&
    (cod
      ? cod.available === true
      : opt
        ? opt.enabled === true
        : methods.some(isCash));
  return {
    total,
    base: sum,
    other,
    delivery,
    shares,
    cash,
    paymentMethod,
    methods: methods.length
      ? methods
      : options.filter((x) => x.enabled).map((x) => x.displayName || x.id),
    cartId: cart.cart_id,
  };
}
