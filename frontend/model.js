export const menu = [
  ["Butter chicken", "Curry House", 1, 139, 28, 24, false, true],
  ["Paneer tikka", "Tandoor Club", 8, 105, 19, 19, true, true],
  ["Hyderabadi biryani", "Dum & Co.", 5, 179, 26, 31, false, false],
  ["Chickpea power bowl", "Fresh Fork", 3, 115, 14, 16, true, false],
  ["Margherita pizza", "Slice Studio", 4, 270, 20, 37, true, false],
  ["Chicken & naan", "Curry House", 6, 215, 33, 24, false, false],
  ["Double cheese burger", "Stack Kitchen", 7, 149, 21, 33, false, false],
  ["Soya masala", "Tandoor Club", 8, 69, 22, 19, true, true],
  ["Egg curry", "Curry House", 1, 79, 15, 24, false, true],
  ["Mint salad", "Fresh Fork", 3, 49, 4, 16, true, true],
  ["Paneer rice bowl", "Dum & Co.", 5, 149, 18, 31, true, false],
  ["Dal makhani", "Tandoor Club", 6, 89, 12, 19, true, true],
].map(([name, shop, img, price, protein, eta, veg, side], id) => ({
  name,
  shop,
  img,
  price,
  protein,
  eta,
  veg,
  side,
  id,
}));
export function bill(cart, offer = false, pool = false) {
  const food = Object.entries(cart).reduce(
    (a, [k, n]) => a + menu[k].price * n,
    0,
  );
  if (!food) return { total: 0 };
  const pack = food >= 250 ? 30 : 9,
    delivery = pool ? 5 : food >= 250 ? 35 : 15,
    fee = food >= 250 ? 15 : 5,
    gst = Math.round((food + pack) * 0.05),
    discount = offer && food >= 100 ? 20 : 0;
  return {
    food,
    pack,
    delivery,
    fee,
    gst,
    discount,
    total: food + pack + delivery + fee + gst - discount,
  };
}
export function change(cart, i, n) {
  if (Object.keys(cart).some((k) => menu[k].shop !== menu[i].shop)) return null;
  const next = { ...cart, [i]: Math.min(20, (cart[i] || 0) + n) };
  if (next[i] <= 0) delete next[i];
  return next;
}
export const days = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
export function forecast(day, meal, hostel, history, scale = 1) {
  const i = days.indexOf(day),
    key = [hostel, day, meal].join("/");
  const seed = (
    meal === "Lunch"
      ? [32, 48, 36, 116, 35, 104, 27]
      : [41, 35, 57, 135, 45, 63, 44]
  )[i];
  const samples = history[key] || [];
  const base = Math.round(seed * scale);
  const expected = Math.round(
    (base * 2 + samples.reduce((a, b) => a + b, 0)) / (2 + samples.length),
  );
  // Evaluate each week with only earlier observations, keeping the synthetic prior explicit.
  let running = 2 * base,
    error = 0,
    naiveError = 0,
    under = 0;
  samples.forEach((value, i) => {
    const prediction = Math.round(running / (2 + i));
    if (i) {
      error += Math.abs(value - prediction);
      naiveError += Math.abs(value - samples[i - 1]);
      under += Number(value > prediction);
    }
    running += value;
  });
  const n = samples.length - 1;
  return {
    expected,
    key,
    peak: expected >= 80,
    count: samples.length,
    base,
    comparison:
      n > 0 ? { mae: error / n, naive: naiveError / n, under, n } : null,
  };
}
export const value = (d, total) => Math.round((1000 * d.protein) / total) / 10;
export function minutes(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}
export const clock = (n) =>
  String(Math.floor(n / 60)).padStart(2, "0") +
  ":" +
  String(n % 60).padStart(2, "0");
export function gate(s, eta) {
  const now = minutes(s.now),
    early = now + eta,
    arrival = s.pool
      ? Math.ceil(early / 15) * 15 + Number(s.delay || 0)
      : early;
  const slot = [s.day, s.zone, clock(arrival)].join("/");
  const free = s.slots - (s.reserved?.[slot] || 0);
  const leave = arrival - s.walk - 2;
  const reason =
    s.zone === "Hostel hub" && !s.permit
      ? "University pass required. Choose the main gate."
      : s.pool && free <= 0
        ? "No rider slots left. Try direct pickup."
        : arrival + 5 > minutes(s.curfew)
          ? "Too close to curfew. Choose an earlier time."
          : leave < now
            ? "Too little walking time. Choose a later slot."
            : "";
  return {
    reason,
    arrival: clock(arrival),
    leave: clock(leave),
    slot,
    free: Math.max(0, free),
  };
}
export function over(total, limit) {
  return Math.max(0, total - limit);
}
export const metrics = [
  "Taste",
  "Quantity",
  "Pricing",
  "On time",
  "Packaging",
  "Accuracy",
  "Communication",
];
export const partners = [
  ["Curry House", 90, 122, 300, 80, [4.5, 4.8, 4.4, 4.9, 4.3, 4.7, 4.5], 21],
  ["Dum & Co.", 85, 115, 180, 60, [4.7, 3.8, 3.9, 4, 4.6, 4.2, 4.1], 12],
  ["Tandoor Club", 99, 131, 450, 100, [4.1, 4.6, 4.8, 3.6, 4, 4.4, 4.2], 9],
];
export function quoteEvent(s, i) {
  let [name, v, n, cap, prep, base, count] = partners[i],
    reviews = s.reviews[i] || [];
  const ratings = base.map(
    (b, j) =>
      (b * count + reviews.reduce((r, a) => r + a[j], 0)) /
      (count + reviews.length),
  );
  const score = ratings.reduce(
    (a, b, j) => a + b * [0.2, 0.2, 0.2, 0.2, 0.1, 0.05, 0.05][j],
    0,
  );
  let qty = s.v + s.n,
    total = Math.round((v * s.v + n * s.n) * (qty >= 200 ? 0.95 : 1)) + 300;
  let reason =
    qty < 10
      ? "Minimum 10 meals"
      : qty > cap
        ? "Capacity exceeded"
        : total > s.fund
          ? "Above event budget"
          : minutes(s.by) - minutes(s.start) < prep
            ? "Too little lead time"
            : "";
  return {
    name,
    score,
    ratings,
    count: count + reviews.length,
    qty,
    vegUnit: v,
    nonVegUnit: n,
    discount: v * s.v + n * s.n + 300 - total,
    delivery: 300,
    total,
    reason,
    prep,
    cap,
    i,
  };
}
export function deal(s) {
  let reason =
    s.amount < 500
      ? "₹500 eligible spend required"
      : s.people > 6
        ? "Maximum 6 guests"
        : s.visit < "12:00" || s.visit > "21:00"
          ? "Outside 12:00–21:00"
          : s.week === "Weekend"
            ? "Weekdays only"
            : s.stacking === "Yes"
              ? "Cannot combine discounts"
              : "";
  return {
    reason,
    save: reason ? 0 : Math.min(250, Math.floor(s.amount * 0.2)),
    key: [s.restaurant, s.week, s.visit, s.people, s.amount, s.stacking].join(
      "/",
    ),
  };
}
// Compare only explicit rupee amounts. Never guess the units of an opaque number.
export function payable(data) {
  if (Array.isArray(data))
    return data.map(payable).find((n) => n !== null) ?? null;
  const v = data?.to_pay ?? data?.cart?.to_pay ?? data?.data?.to_pay;
  if (
    typeof v === "string" &&
    /^₹\s*(?:\d+|\d{1,3}(?:,\d{2})*,\d{3})(\.\d{1,2})?$/.test(v)
  )
    return Number(v.replace(/[₹,\s]/g, ""));
  if (v?.currency === "INR" && Number.isFinite(v.rupees) && v.rupees >= 0)
    return v.rupees;
  return null;
}
export function suggested(list, peak, menuText) {
  const available = list.filter(
    (d) => !menuText.toLowerCase().includes(d.name.toLowerCase()),
  );
  return peak ? available.filter((d) => d.eta <= 25) : available;
}
export function findFood(query, kitchen, order, price) {
  const words = query.trim().toLowerCase().split(/\s+/);
  const list = menu.filter(
    (d) =>
      (!kitchen || kitchen === d.shop) &&
      words.every((word) =>
        (d.name + " " + d.shop).toLowerCase().includes(word),
      ),
  );
  if (order === "Fastest") list.sort((a, b) => a.eta - b.eta);
  if (order === "Lowest total") list.sort((a, b) => price(a) - price(b));
  return list;
}
export function rescue(s, veg) {
  const base = bill(s.cart, s.offer, s.pool).total;
  if (!s.lock || base <= s.limit) return [];
  const coupon = bill(s.cart, true, s.pool).total;
  const fixes = [];
  if (!s.offer && coupon <= s.limit)
    fixes.push({ label: "Apply CAMPUS20", act: "offer", total: coupon });
  const onlyVeg = veg || Object.keys(s.cart).every((k) => menu[k].veg);
  const choices = menu
    .filter((d) => (!onlyVeg || d.veg) && !gate(s, d.eta).reason)
    .map((d) => ({
      label: "Replace cart with " + d.name,
      act: "replace:" + d.id,
      total: bill({ [d.id]: 1 }, s.offer, s.pool).total,
    }))
    .filter((x) => x.total <= s.limit)
    .sort((a, b) => a.total - b.total);
  return fixes.concat(choices.slice(0, 2));
}
export function quoteText(x) {
  return [
    "Campus catering · simulated estimate only",
    x.name + " · " + x.venue + " by " + x.by,
    "Vegetarian " + x.v + " × ₹" + x.vegUnit + " = ₹" + x.v * x.vegUnit,
    "Non-vegetarian " +
      x.n +
      " × ₹" +
      x.nonVegUnit +
      " = ₹" +
      x.n * x.nonVegUnit,
    "Bulk discount −₹" + x.discount,
    "Delivery ₹" + x.delivery,
    "Total ₹" + x.total,
    "Backup · " + x.backup,
  ].join("\n");
}
export function canRespond(s, next) {
  const d = deal(s);
  if (d.reason) return false;
  if (next === "Pending") return s.ack === "Unverified" || s.ackKey !== d.key;
  if (s.ackKey !== d.key) return false;
  return s.ack === "Pending"
    ? ["Confirmed", "Unavailable"].includes(next)
    : s.ack === "Confirmed" && next === "Recorded";
}
export function groupBill(members = [], offer = false, pool = true) {
  const combined = {};
  for (const m of members) {
    for (const [k, qty] of Object.entries(m.items || {})) {
      if (qty > 0 && menu[k]) combined[k] = (combined[k] || 0) + qty;
    }
  }
  const combinedBill = bill(combined, offer, pool);
  if (!combinedBill.total) {
    return { combined, bill: combinedBill, shares: [], savedVsSolo: 0, shop: "" };
  }
  const active = members
    .map((m, idx) => {
      const mBill = bill(m.items || {}, false, false);
      return {
        idx,
        name: m.name || "Friend",
        room: m.room || "",
        paid: !!m.paid,
        items: m.items || {},
        food: mBill.food || 0,
        soloTotal: mBill.total || 0,
      };
    })
    .filter((m) => m.food > 0);
  const overhead = combinedBill.total - combinedBill.food;
  const baseFee = Math.floor(overhead / active.length);
  let remainder = overhead - baseFee * active.length;
  const shares = active.map((m) => {
    const extra = remainder > 0 ? 1 : remainder < 0 ? -1 : 0;
    if (remainder > 0) remainder--;
    else if (remainder < 0) remainder++;
    const feeShare = baseFee + extra;
    const pay = m.food + feeShare;
    return { ...m, feeShare, pay, saved: Math.max(0, m.soloTotal - pay) };
  });
  const soloSum = shares.reduce((a, s) => a + s.soloTotal, 0);
  const firstId = Object.keys(combined)[0];
  return {
    combined,
    bill: combinedBill,
    shares,
    savedVsSolo: Math.max(0, soloSum - combinedBill.total),
    shop: firstId !== undefined ? menu[firstId].shop : "",
  };
}
