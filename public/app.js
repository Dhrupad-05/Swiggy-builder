const hex = await import("./grid.js").catch(() => null);
import { mount } from "./map.js";
import { api, authentication, notice, weekday } from "./client.js";
let profile;
try {
  profile = await api("me");
} catch {
  profile = { name: null };
  notice("Campus server unavailable. Guest mode only.");
}
const user = profile.name;
const places = await api("directory").catch(() => []),
  hostels = places.filter((x) => x.kind === "hostel");
const building = (id) => hostels.find((x) => x.id === id || x.name === id);
const placeName = (id) => esc(building(id)?.name || "Choose hostel");
function loadState() {
  try {
    return JSON.parse(localStorage.campus || "{}");
  } catch {
    return {};
  }
}
import * as M from "./model.js";
const $ = (s) => document.querySelector(s),
  dialog = $("dialog");
const state = {
  cart: {},
  offer: false,
  orders: [],
  sortFood: "Featured",
  ...(user ? profile : loadState()),
};
const views = {},
  hooks = [],
  buttons = {},
  tabs = ["Food"];
let page = 0,
  q = "",
  veg = false,
  filter = "",
  modal = null;
const esc = (v) =>
  String(v)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const btn = (label, act, cls = "", disabled = false) =>
  `<button data-do="${act}" class="${cls}" ${disabled ? "disabled" : ""}>${label}</button>`;
const field = (title, key, values) =>
  `<label>${title}<select data-key="${key}">${values.map((v) => `<option ${state[key] == v ? "selected" : ""}>${esc(v)}</option>`).join("")}</select></label>`;
const number = (title, key, min = 1, max = 10000) =>
  `<label>${title}<input type="number" required min="${min}" max="${max}" value="${state[key]}" data-key="${key}"></label>`;
const cost = (c) => M.bill(c, state.offer, state.pool);
const one = (d) => cost({ [d.id]: 1 }).total;
const sum = () => Object.values(state.cart).reduce((a, b) => a + b, 0);
function step(i) {
  let n = state.cart[i];
  return n
    ? `<div class="step">${btn("−", "minus:" + i)}${n}${btn("+", "add:" + i, "", n >= 20)}</div>`
    : btn("ADD ＋", "add:" + i, "add");
}
let info = () => "",
  allow = () => true,
  block = () => "",
  extra = () => "",
  options = () => "",
  receipt = () => ({}),
  promo = () => btn("Browse dishes ↓", "browse", "white"),
  tool = () => "",
  locationText = () => "Choose a location";
const paths = {
  sun: "M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0",
  moon: "M21 13A9 9 0 0 1 11 3a9 9 0 1 0 10 10Z",
  meal: "M2 3v5q0 3 4 3V3m-2 8v10M22 3q-4 2-3 10h3V3v18M17 12a5 6 0 1 1-10 0 5 6 0 1 1 10 0",
  wallet: "M19 8V4L5 6Q2 6 2 9v9q0 2 2 2h17V8H4m17 4h-5a2 2 0 0 0 0 4h5",
  gate: "M3 21V7l9-4 9 4v14M7 21V9h10v12M3 13h4m10 0h4M12 9v12",
  scan: "M3 8V3h5m8 0h5v5M3 16v5h5m8 0h5v-5M3 12h18M8 8h8M8 16h8",
};
const icon = (name) =>
  `<svg viewBox="0 0 24 24" width="24" height="24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${paths[name]}"/></svg>`;
function themeControl() {
  const light = document.documentElement.dataset.theme === "light";
  const label = `Switch to ${light ? "dark" : "light"} theme`;
  return `<button class="theme" data-do="theme" aria-label="${label}" title="${label}">${icon(light ? "moon" : "sun")}</button>`;
}
function cards(list) {
  return (
    '<div class="grid">' +
    list
      .filter((d) => allow(d) && (!veg || d.veg))
      .map(
        (d) =>
          `<article class="dish">
            <div class="photo"><button class="inspect" data-do="inspect:${d.id}" aria-label="Details for ${d.name}"><img src="${d.img}.jpg" alt=""></button></div>
            <div class="description">
              <h3><i class="${d.veg ? "green" : ""}" aria-label="${d.veg ? "Vegetarian" : "Non-vegetarian"}"></i>${d.name}</h3>
              <small>${d.shop} · ${d.eta} min</small>
              <div class="purchase"><b>₹${d.price}</b>${step(d.id)}</div>
              ${info(d)}
            </div>
          </article>`,
      )
      .join("") +
    "</div>" +
    (list.some((d) => allow(d) && (!veg || d.veg))
      ? ""
      : "<p>No match. Try another dish or adjust your filters.</p>" +
        btn("Reset filters", "resetFilters"))
  );
}
const matches = () => M.findFood(q, filter, state.sortFood, one);
buttons.resetFilters = () => {
  filter = q = "";
  veg = false;
  state.sortFood = "Featured";
  state.safe = false;
};
buttons.inspect = (i) =>
  show(() => {
    const d = M.menu[i],
      b = cost({ [i]: 1 });
    return (
      "<h2>" +
      d.name +
      '</h2><img class="detail" src="' +
      d.img +
      '.jpg" alt=""><p>' +
      d.shop +
      " · " +
      (d.veg ? "Vegetarian" : "Non-vegetarian") +
      " · " +
      d.eta +
      " min</p>" +
      nutrition(d) +
      "<p>One portion ₹" +
      d.price +
      " + charges ₹" +
      (b.total - d.price + b.discount) +
      " − discount ₹" +
      b.discount +
      '</p><div class="row"><b>₹' +
      b.total +
      " all in</b>" +
      step(i) +
      "</div>" +
      btn("View cart", "cart", "primary")
    );
  });
views[0] =
  () => `<section class="hero"><small>${esc(building(s.hostel)?.campusName || "Campus")} &nbsp; / &nbsp; FOOD DEMO</small><h1>Good food.<br>Between classes.</h1>${promo()}</section>
<section class="quick">${btn(icon("meal") + "<small>MESS+</small><b>" + state.day + " · " + state.meal + " ↗</b>", "page:1")}${btn(icon("wallet") + "<small>BUDGETLOCK</small><b>" + (state.lock ? "₹" + state.limit + " limit" : "Set a budget") + " ↗</b>", "page:3")}${btn(icon("gate") + "<small>GATESYNC</small><b>Collect by " + state.curfew + " ↗</b>", "page:2")}${btn(icon("scan") + "<small>SUPPORT US</small><b>Scan menu ↗</b>", "page:6")}</section>
<div class="row wrap" id="browse"><h2>What’s cooking nearby?</h2><input type="search" aria-label="Find food" placeholder="Search dishes or restaurants" value="${esc(q)}"></div>
<div class="bar">${field("Sort", "sortFood", ["Featured", "Fastest", "Lowest total"])}${btn("All kitchens", "filter", !filter ? "on" : "")}${btn("Veg only", "veg", veg ? "on" : "")}${[...new Set(M.menu.map((d) => d.shop))].map((s) => btn(s, "filter:" + s, filter === s ? "on" : "")).join("")}</div><div id="results">${cards(matches())}</div>`;
function cart() {
  let b = cost(state.cart);
  return (
    "<h2>Your cart</h2>" +
    (!sum()
      ? "<p>Add something from a kitchen to get started.</p>"
      : `<h3>${M.menu[Object.keys(state.cart)[0]].shop}</h3>${Object.keys(
          state.cart,
        )
          .map(
            (k) =>
              `<div class="row"><span>${M.menu[k].name}<br><small>₹${M.menu[k].price} × ${state.cart[k]} = ₹${M.menu[k].price * state.cart[k]}</small></span> ${step(k)}</div>`,
          )
          .join("")}
 <hr>${btn(state.offer ? "Remove CAMPUS20" : "Apply CAMPUS20 · ₹20 off food ≥ ₹100", "offer")}
 ${Object.entries({
   Food: b.food,
   Packaging: b.pack,
   Delivery: b.delivery,
   Platform: b.fee,
   "GST (sample)": b.gst,
   Discount: -b.discount,
   Total: b.total,
 })
   .map(([key, v]) => `<div class="row">${key}<b>₹${v}</b></div>`)
   .join("")}
 ${extra(b)}<p class="warn">${block(b)}</p><div class="row wrap">${btn("Place demo order · ₹" + b.total, "order", "primary", !!block(b))}${btn("Split with Hostel Group →", "toGroup")}</div><small>Pool with wingmates in ${placeName(state.hostel)} to split delivery &amp; platform fees.</small>`) +
    history()
  );
}
function history() {
  return state.orders.length
    ? "<hr><h3>Recent demo orders</h3>" +
        state.orders
          .map(
            (o) =>
              `<section>#${o.id} · ₹${o.total} · ${o.items}<p>${o.pickup || ""}</p><b>${["Preparing", "At pickup", "Collected"][o.status]}</b> ${o.status < 2 ? btn(o.status ? "Verify pickup" : "Advance demo", "advance:" + o.id) : ""}</section>`,
          )
          .join("")
    : "";
}
function show(fn) {
  modal = fn;
  refresh();
  if (!dialog.open) dialog.showModal();
}
function refresh() {
  if (modal) dialog.innerHTML = btn("×", "close", "close") + modal();
}
function draw() {
  const expanded = [...document.querySelectorAll("main details")].map(
    (x) => x.open,
  );
  const left = $("nav")?.scrollLeft || 0;
  if (!user) localStorage.campus = JSON.stringify(state);
  $("header").innerHTML =
    `<div class="top"><strong><svg width="30" height="30" viewBox="0 0 32 32" aria-hidden="true"><rect width="32" height="32" rx="10" fill="#f35910"/><path d="M6 15H26Q23 26 16 26T6 15" fill="white"/><path d="M12 6q-3 3 0 6m5-6q-3 3 0 6m5-6q-3 3 0 6" fill="none" stroke="white" stroke-width="2" stroke-linecap="round"/></svg>Swiggy <em>Campus</em></strong>${btn(locationText(), "location", "loc")}<div class="spacer"></div>${tool()}${themeControl()}${btn(user ? esc(user) : "Sign in", "account", "account")}${btn("Demo cart · " + sum(), "cart", "primary")}</div><nav>${[0, 1, 7, 2, 3, 4, 5, 8, 6].map((i) => btn(tabs[i], "page:" + i, page === i ? "active" : "")).join("")}</nav>`;
  $("main").innerHTML =
    (page === 0 || page === 5 ? destinationBanner() : "") +
    views[page]() +
    ([1, 3, 4, 5].includes(page) ? logistics() : "");
  mount(
    $("#mapSlot") || $("#messMap"),
    [
      ...places,
      ...(payload.rows || [])
        .filter((x) => x.point)
        .map((x) => ({ ...x, kind: "restaurant" })),
    ],
    building(s.hostel),
    fix,
    (p) => {
      locationSequence++;
      if (drawing) {
        outline.push(p);
        draw();
      } else updateFix(p, 0, "Map pin");
    },
    esc,
    (map, L, slot) => {
      api("density")
        .catch(() => [])
        .then((rows) => {
          if (slot.isConnected && previewRoute) {
            const line = L.polyline(previewRoute, { color: "#e95b12" }).addTo(
              map,
            );
            map.fitBounds(line.getBounds());
          }
          if (slot.isConnected && drawing && outline.length) {
            L.polyline(outline).addTo(map);
            map.setView(outline.at(-1), 16);
          }
          if (slot.isConnected) hex?.grid(map, L, slot, rows);
        });
    },
  );
  $("nav").scrollLeft = left;
  document
    .querySelectorAll("main details")
    .forEach((x, i) => (x.open = !!expanded[i]));
  refresh();
  const dock =
    document.querySelector("#dock") ||
    document.body.appendChild(document.createElement("aside"));
  dock.id = "dock";
  dock.innerHTML = sum()
    ? btn(
        sum() + " in cart · ₹" + cost(state.cart).total + "   View cart →",
        "cart",
        "primary",
      )
    : "";
}
Object.assign(buttons, {
  page: (i) => {
    dialog.close();
    if (page === 6) clearPreview();
    page = +i;
    scrollTo(0, 0);
  },
  close: () => dialog.close(),
  browse: () => requestAnimationFrame(() => $("#browse").scrollIntoView()),
  cart: () => show(cart),
  location: () => show(() => "<h2>Choose a campus</h2>"),
  veg: () => (veg = !veg),
  filter: (s) => (filter = s || ""),
  offer: () => (state.offer = !state.offer),
  add: (i) => {
    const c = M.change(state.cart, i, 1);
    if (c) state.cart = c;
    else
      show(
        () =>
          "<h2>Switch kitchen?</h2><p>This replaces the items in your cart.</p>" +
          btn("Replace cart", "replace:" + i, "primary"),
      );
  },
  replace: (i) => {
    state.cart = { [i]: 1 };
    dialog.close();
  },
  minus: (i) => (state.cart = M.change(state.cart, i, -1)),
  order: () => {
    if (!sum() || block(cost(state.cart))) return;
    state.orders.unshift({
      id: 1001 + (state.orders[0]?.id - 1000 || 0),
      status: 0,
      items: Object.entries(state.cart)
        .map(([k, v]) => v + " × " + M.menu[k].name)
        .join(", "),
      ...receipt(),
      total: cost(state.cart).total,
    });
    state.orders.length = Math.min(6, state.orders.length);
    state.cart = {};
    show(() => "<h2>Demo order placed</h2>" + history());
  },
  advance: (id) => {
    let o = state.orders.find((x) => x.id == id);
    if (o.status === 0) o.status++;
    else if (o.status === 1) {
      let code = prompt(
        "Enter demo code for pickup. A designated friend may use the same code.",
      );
      if (code === o.code) o.status++;
      else if (code !== null) alert("Incorrect code. Pickup stays open.");
    }
  },
});
dialog.onclose = () => {
  if (!dialog.open) {
    modal = null;
    dialog.replaceChildren();
  }
};
let budgetWrites = Promise.resolve();
function saveBudget() {
  const settings = { limit: state.limit, lock: state.lock };
  budgetWrites = budgetWrites
    .catch(() => {})
    .then(() => api("budget", settings));
  budgetWrites.catch((e) => notice(e.message));
  return budgetWrites;
}
let sending = false;
document.onclick = async (e) => {
  let a = e.target.closest("[data-do]")?.dataset.do;
  if (!a) return;
  let [k, v] = a.split(":");
  if (k === "theme") {
    const root = document.documentElement;
    root.dataset.theme = root.dataset.theme === "light" ? "dark" : "light";
    localStorage.setItem("campusTheme", root.dataset.theme);
    const control = e.target.closest("button");
    control.outerHTML = themeControl();
    $(".theme").focus({ preventScroll: true });
    return;
  }
  if (k === "logout") {
    buttons.logout().catch((err) => notice(err.message));
    return;
  }
  if (k === "lookup" || k === "connect" || k === "liveDish")
    return buttons[k](v);
  if (k === "remote") {
    buttons
      .remote(v)
      .then(draw)
      .catch((e) => notice(e.message));
    return;
  }
  if (sending) return;
  try {
    const job = buttons[k](v);
    if (job?.then) {
      sending = true;
      document.body.classList.add("busy");
      await job;
    }
    draw();
  } catch (err) {
    notice(err.message);
  } finally {
    sending = false;
    document.body.classList.remove("busy");
  }
};
document.oninput = (e) => {
  if (e.target.type === "search") {
    q = e.target.value;
    $("#results").innerHTML = cards(matches());
  }
};
let pressed;
document.addEventListener("pointerup", () => (pressed = null));
document.addEventListener("pointercancel", () => (pressed = null));
document.addEventListener("pointerdown", (e) => {
  pressed = e.target.closest("[data-do]");
});
document.onchange = (e) => {
  const t = e.target,
    k = t.dataset.key;
  if (!k) return;
  if (!t.checkValidity()) {
    t.reportValidity();
    t.value = state[k];
    return;
  }
  state[k] = t.type === "number" ? +t.value : t.value;
  if (user && k === "limit") saveBudget();
  hooks.forEach((h) => h(k));
  const act = pressed?.dataset.do;
  draw();
  if (act && pressed && !pressed.isConnected) {
    let replacement = document.querySelector(
      '[data-do="' + CSS.escape(act) + '"]',
    );
    if (replacement && !replacement.disabled) replacement.click();
  }
  pressed = null;
};
// modules
tabs.push("Mess+");
function init(defaults) {
  for (let [k, v] of Object.entries(defaults)) state[k] ??= v;
}
init({
  day: "Thu",
  meal: "Dinner",
  hostel: hostels.find((x) => x.legacy)?.id || hostels[0]?.id,
  history: {},
  observed: 100,
  mode: "Complete my meal",
  rank: "Protein per ₹100",
  vote: {},
});
const s = state,
  panel = (body) => '<section class="panel">' + body + "</section>";
s.hostel = building(s.hostel)?.id ?? hostels[0]?.id;
for (const store of [s.history, s.vote, s.menus || {}])
  for (const key of Object.keys(store)) {
    const [v, ...rest] = key.split("/"),
      id = building(v)?.id;
    if (id && id !== v) {
      store[[id, ...rest].join("/")] ??= store[key];
      delete store[key];
    }
  }
const choices = (value, attr) =>
  "<label>Hostel<select " +
  attr +
  ">" +
  hostels
    .map(
      (x) =>
        '<option value="' +
        x.id +
        '" ' +
        (value === x.id ? "selected" : "") +
        ">" +
        esc(
          x.name + " · " + x.campusName + (x.legacy ? " · confirm block" : ""),
        ) +
        "</option>",
    )
    .join("") +
  "</select></label>";
const predict = (day = s.day) =>
  M.forecast(
    day,
    s.meal,
    s.hostel,
    s.history,
    building(s.hostel)?.legacy ? 1 : 0.8,
  );
const hostel = () => choices(s.hostel, 'data-key="hostel"');
promo = () => btn("Explore Mess+  →", "page:1", "white");
init({ menus: {} });
buttons.editMenu = () => {
  let v = prompt(
    "Enter the mess menu for this hostel and meal",
    s.menus[predict().key] || "",
  );
  if (v !== null) {
    training = null;
    s.menus[predict().key] = v.trim().slice(0, 600);
  }
};
buttons.undoWeek = () => s.history[predict().key]?.pop();
function accuracy(f) {
  const c = f.comparison;
  return (
    "<p>Sample baseline " +
    f.base +
    " · Entered counts (oldest first) " +
    (s.history[f.key]?.join(" → ") || "none") +
    "</p>" +
    (c
      ? "<p>Mean absolute error across " +
        c.n +
        " comparisons · forecast " +
        c.mae.toFixed(1) +
        " vs prior week " +
        c.naive.toFixed(1) +
        " orders. Underpredicted " +
        c.under +
        " times.</p>"
      : "<p>Enter two or more comparable weeks to check prediction error.</p>")
  );
}
buttons.record = () => {
  (s.history[predict().key] ??= []).push(s.observed);
};
buttons.vote = (v) => (s.vote[predict().key] = v);
const nutrition = (d) =>
  "<small>" +
  d.protein +
  " g protein · " +
  M.value(d, one(d)) +
  " g / ₹100</small>";
info = (d) => (page === 1 ? nutrition(d) : "");
views[1] = () => {
  const baseline = predict(),
    active = training?.key === baseline.key ? training : null;
  const f =
    active?.estimate != null
      ? { ...baseline, expected: active.estimate, peak: active.estimate >= 80 }
      : baseline;
  const weekly = M.days.map((day) => predict(day)),
    max = Math.max(...weekly.map((w) => w.expected), 1);
  const list = M.menu
    .filter(
      (d) =>
        s.mode === "Everything" || d.side === (s.mode === "Complete my meal"),
    )
    .sort((a, b) =>
      s.rank === "Protein per ₹100"
        ? M.value(b, one(b)) - M.value(a, one(a))
        : one(a) - one(b),
    );
  const picks = M.suggested(
    list.filter((d) => allow(d) && (!veg || d.veg)),
    f.peak,
    s.menus[f.key] || "",
  );
  const pick = picks[0];
  return (
    '<h2>Mess+ · Plan your meal</h2><div class="fields">' +
    hostel() +
    field("Day", "day", M.days) +
    field("Meal", "meal", ["Breakfast", "Lunch", "Dinner"]) +
    '</div><section id="messMap" aria-label="Mess and hostel map"></section>' +
    panel(
      "<h3>" +
        s.day +
        " · " +
        s.meal +
        (active
          ? " · " + active.date + "</h3>"
          : s.menus[f.key]
            ? " · Edited menu</h3>"
            : " · Sample menu</h3>") +
        esc(
          s.menus[f.key] ||
            "Rice, dal, roti and " +
              (s.day === "Thu"
                ? "bottle gourd curry"
                : s.day === "Sat"
                  ? "mixed vegetables"
                  : "aloo matar"),
        ) +
        " " +
        btn("Edit menu", "editMenu") +
        " " +
        btn("Scan or contribute", "page:6", "on") +
        "<p>How does this meal sound? " +
        ["Keep it", "Add a side", "Replace it"]
          .map((v) => btn(v, "vote:" + v, s.vote[f.key] === v ? "on" : ""))
          .join(" ") +
        "</p>",
    ) +
    (active ? modelPanel(active) + modelResults(active.models || {}) : "") +
    '<div class="row wrap"><b>' +
    f.expected +
    (active?.estimate != null
      ? " model estimate · "
      : " estimated orders (sample-based) · ") +
    (f.peak ? "Shared pickup suggested" : "Direct pickup suggested") +
    "</b>" +
    btn(
      s.pool ? "Shared pickup on" : "Join shared pickup",
      "pool",
      s.pool ? "on" : "",
    ) +
    "</div>" +
    (pick
      ? panel(
          "<h3>" +
            (f.peak ? "Peak slot · within 25 min" : "Suggested for this meal") +
            '</h3><div class="row wrap"><b>' +
            pick.name +
            " · ₹" +
            one(pick) +
            " all in</b>" +
            btn("Find on Swiggy", "liveDish:" + pick.id) +
            "</div>" +
            nutrition(pick),
        )
      : "") +
    "<details><summary><b>" +
    baseline.expected +
    " external orders forecast · " +
    (baseline.peak ? "High demand · plan a shared pickup" : "Regular demand") +
    "</b> · Sample baseline</summary>" +
    panel(
      '<div class="forecast">' +
        weekly
          .map(
            (w, i) =>
              "<div>" +
              w.expected +
              '<span class="' +
              (w.peak ? "hot" : "") +
              '" style="height:' +
              Math.max(2, (68 * w.expected) / max) +
              'px"></span>' +
              M.days[i] +
              "</div>",
          )
          .join("") +
        "</div>Partner view · " +
        Math.ceil(baseline.expected / 10) +
        " estimated batches of up to 10. Two sample weeks plus " +
        f.count +
        " entered observations. Add completed weeks for this slot only." +
        number("Observed order count", "observed", 0) +
        btn("Add week", "record") +
        " " +
        btn("Undo last week", "undoWeek", "", !f.count) +
        accuracy(f),
    ) +
    '</details><div class="fields">' +
    field("Show", "mode", [
      "Complete my meal",
      "Replace my meal",
      "Everything",
    ]) +
    field("Sort by", "rank", ["Protein per ₹100", "Lowest payable"]) +
    btn("Veg only", "veg", veg ? "on" : "") +
    "</div><p>Illustrative protein per portion, ranked by single-item checkout total.</p>" +
    cards(list)
  );
};
const saveVote = buttons.vote;
buttons.vote = (v) => {
  saveVote(v);
  s.mode =
    v === "Replace it"
      ? "Replace my meal"
      : v === "Add a side"
        ? "Complete my meal"
        : "Everything";
};
tabs.push("GateSync");
init({
  now: "20:15",
  walk: 6,
  curfew: "21:00",
  pool: false,
  zone: "Main gate",
  permit: false,
  slots: 5,
  reserved: {},
  delay: 0,
  safe: false,
});
import { rankGates } from "./routes.js";
let previewRoute;
const routes = (eta) => rankGates(places, s, eta, s.loads);
const planEta = () => M.menu[Object.keys(s.cart)[0] ?? 0].eta;
function planner() {
  const list = routes(planEta());
  return (
    "<h3>Campus pickup</h3><p>" +
    (list.length
      ? "Simulated arrival from " +
        (sum() ? "basket" : "first demo dish") +
        " · " +
        planEta() +
        " min"
      : "No approved campus routes here. Use the simulated desk and enter your own walk time.") +
    "</p>" +
    list
      .map(
        (x, i) =>
          '<div class="row"><span>' +
          (!i && !x.reason ? "Recommended · " : "") +
          esc(x.name) +
          " · " +
          x.distance +
          " m · " +
          x.walk +
          " min · " +
          (x.line ? "reviewed path" : "straight-line estimate") +
          "<br>" +
          esc(
            x.reason ||
              "Leave " +
                x.leave +
                " · " +
                x.wait +
                " min slot wait · " +
                Math.round(x.load * 100) +
                "% booked",
          ) +
          "</span>" +
          (x.line ? btn("Preview", "previewRoute:" + x.id) : "") +
          btn(
            s.pickupId === x.id ? "Selected" : "Select",
            "pick:" + x.id,
            "",
            !!x.reason || !user,
          ) +
          "</div>",
      )
      .join("") +
    (s.pickupId ? btn("Use demo desk", "pick:") : "")
  );
}
buttons.previewRoute = (id) => {
  previewRoute = routes(planEta()).find((x) => x.id === id)?.line;
  buttons.page(7);
};
buttons.pick = (id) => {
  s.pickupId = id || undefined;
  if (id) s.pool = true;
};
hooks.push((k) => {
  if (["hostel", "zone"].includes(k)) {
    s.pickupId = undefined;
    previewRoute = null;
  }
});
const timing = (d) =>
  s.pickupId
    ? routes(d.eta).find((x) => x.id === s.pickupId) || {
        reason: "Choose a pickup",
      }
    : M.gate(s, d.eta);
const cartGate = () => timing(M.menu[Object.keys(s.cart)[0]]);
const time = (title, key) =>
  "<label>" +
  title +
  '<input type="time" required data-key="' +
  key +
  '" value="' +
  s[key] +
  '"></label>';
for (let k of ["safe", "pool", "permit"])
  buttons[k] = () => {
    if (k === "pool") s.pickupId = undefined;
    s[k] = !s[k];
  };
const gateText = (g) =>
  g.reason
    ? '<span class="warn">' + g.reason + "</span>"
    : '<span class="good">Leave at ' +
      g.leave +
      " · Collect " +
      g.arrival +
      (s.pool ? " · " + g.free + " slots left" : "") +
      "</span>";
const settings = () =>
  '<div class="fields">' +
  hostel() +
  field("Pickup zone", "zone", ["Main gate", "Hostel hub"]) +
  time("Demo clock", "now") +
  time("Collection cutoff", "curfew") +
  number("Walk (min)", "walk", 1, 60) +
  "</div><p>" +
  btn("Shared 15-min slots", "pool", s.pool ? "on" : "") +
  " " +
  btn("Only feasible meals", "safe", s.safe ? "on" : "") +
  (s.pool ? field("Extra wait (minutes)", "delay", [0, 15, 30]) : "") +
  "</p><details><summary>University desk · simulated access</summary>" +
  number("Capacity per shared window", "slots", 0, 10) +
  btn(s.permit ? "Revoke hub pass" : "Approve hub pass", "permit") +
  "</details>";
locationText = () =>
  esc(building(s.hostel)?.campusName || "Campus") +
  " · " +
  placeName(s.hostel) +
  " · " +
  s.zone;
buttons.location = () => buttons.page(2);
hooks.push((k) => {
  if (k === "hostel") {
    pin = null;
    fix = null;
    geoMessage = "";
    placeQuery = "";
    locationSequence++;
    s.permit = false;
    s.walk = building(s.hostel)?.legacy ? 6 : 9;
    clearLive();
    if (user)
      api("preference", { hostel: s.hostel }).catch((e) => notice(e.message));
  }
  if (k === "meal")
    s.now =
      s.meal === "Breakfast" ? "07:15" : s.meal === "Lunch" ? "12:10" : "20:15";
});
allow = (d) => !s.safe || !timing(d).reason;
views[2] = () =>
  "<h2>GateSync</h2>Plan collection with a 5-minute arrival buffer and a 2-minute walking buffer." +
  panel(planner() + settings()) +
  (s.safe && !M.menu.some(allow)
    ? "<p class=warn>No feasible pickup. Check the pass, slot or cutoff.</p>"
    : "") +
  "<h3>Pickup planner · " +
  s.zone +
  "</h3>" +
  M.menu
    .map((d) => [d, timing(d)])
    .filter(([d]) => allow(d))
    .map(
      ([d, g]) =>
        '<div class="row wrap"><b>' +
        d.name +
        "</b>" +
        gateText(g) +
        step(d.id) +
        "</div>",
    )
    .join("");
extra = () =>
  panel(
    s.zone +
      " · " +
      (s.pool ? "Shared" : "Direct") +
      "<br>" +
      gateText(cartGate()) +
      "<p>" +
      btn("Edit pickup", "page:2") +
      "</p>",
  );
block = () => cartGate().reason;
receipt = () => {
  const g = cartGate();
  if (s.pool) s.reserved[g.slot] = (s.reserved[g.slot] || 0) + 1;
  let code = String(Math.floor(1000 + Math.random() * 9000));
  return {
    code,
    pickup:
      s.day +
      " · " +
      placeName(s.hostel) +
      " · " +
      s.zone +
      " · Leave " +
      g.leave +
      " · Collect " +
      g.arrival +
      " · Demo code " +
      code,
  };
};
tabs.push("BudgetLock");
init({ limit: 350, lock: false });
buttons.lock = () => (s.lock = !s.lock);
const gateAllow = allow,
  gateExtra = extra,
  gateBlock = block;
allow = (d) => gateAllow(d) && (!s.lock || one(d) <= s.limit);
const quote = (d) =>
  '<div><b class="' +
  (s.lock && one(d) > s.limit ? "warn" : "good") +
  '">₹' +
  one(d) +
  " all in</b> <small>· one portion</small></div>";
info = (d) => quote(d) + (page === 1 ? nutrition(d) : "");
const budget = () =>
  '<div class="fields">' +
  number("Maximum payable (₹)", "limit", 1, 100000) +
  btn(
    s.lock ? "Lock on · ₹" + s.limit : "Enable lock",
    "lock",
    s.lock ? "on" : "",
  ) +
  btn(s.offer ? "Remove CAMPUS20" : "Apply CAMPUS20", "offer") +
  "</div>";
tool = () =>
  btn(s.lock ? "≤ ₹" + s.limit : "Budget", "page:3", s.lock ? "on" : "");
views[3] = () =>
  "<h2>BudgetLock</h2>Set a ceiling for food, delivery, packaging, platform fees and sample GST. Single-item estimates include current pickup and coupon settings." +
  panel(
    budget() +
      (s.lock
        ? "<p>" +
          M.menu.filter((d) => one(d) <= s.limit).length +
          " of " +
          M.menu.length +
          " single portions within ₹" +
          s.limit +
          " before other filters</p>"
        : "") +
      "<p>Cart · ₹" +
      cost(s.cart).total +
      " · " +
      (sum() ? balance(cost(s.cart)) : "Empty") +
      "</p>",
  ) +
  cards([...M.menu].sort((a, b) => one(a) - one(b)));
const balance = (b) =>
  b.total <= s.limit
    ? "₹" + (s.limit - b.total) + " remaining"
    : "₹" + M.over(b.total, s.limit) + " over budget";
const recover = () => {
  const fixes = M.rescue(s, veg);
  return fixes.length
    ? "<section><b>Within budget</b><p>Replacements contain one portion and pass the pickup check.</p>" +
        fixes.map((x) => btn(x.label + " · ₹" + x.total, x.act)).join(" ") +
        "</section>"
    : "";
};
extra = (b) =>
  recover() +
  "<p>" +
  btn(s.lock ? "Locked · " + balance(b) : "Set a budget", "page:3") +
  "</p>" +
  gateExtra(b);
block = (b) =>
  [
    s.lock && M.over(b.total, s.limit)
      ? balance(b) + ". Reduce quantity or compare alternatives."
      : "",
    gateBlock(b),
  ]
    .filter(Boolean)
    .join(" ");
tabs.push("Campus Catering");
init({
  v: 150,
  n: 100,
  fund: 30000,
  quoteSort: "Rating",
  start: "10:30",
  by: "13:00",
  reviews: {},
  event: null,
  venue: "Auditorium",
  ...Object.fromEntries(M.metrics.map((_, i) => ["rating" + i, 4])),
});
const quotes = () =>
  M.partners
    .map((_, i) => M.quoteEvent(s, i))
    .sort(
      (a, b) =>
        Number(!!a.reason) - Number(!!b.reason) ||
        (s.quoteSort === "Total price"
          ? a.total - b.total
          : s.quoteSort === "Prep time"
            ? a.prep - b.prep
            : b.score - a.score),
    );
buttons.reserve = (i) => {
  let x = M.quoteEvent(s, +i);
  if (x.reason || s.event) return;
  s.event = {
    ...x,
    v: s.v,
    n: s.n,
    venue: s.venue,
    by: s.by,
    stage: 0,
    backup:
      quotes().find((r) => !r.reason && r.i !== +i)?.name ||
      "No other eligible kitchen",
  };
};
buttons.event = () => s.event.stage++;
buttons.cancel = () => (s.event = null);
buttons.review = () => {
  let x = s.event;
  if (x?.stage !== 2) return;
  (s.reviews[x.i] ??= []).push(M.metrics.map((_, i) => s["rating" + i]));
  s.event = null;
  s.thanks = true;
};
buttons.exportQuote = () => {
  const blob = new Blob([M.quoteText(s.event)], {
    type: "text/plain;charset=utf-8",
  });
  const link = document.createElement("a");
  link.href = URL.createObjectURL(blob);
  link.download = "Campus-quote.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
};
function booking(x) {
  return panel(
    "<h3>" +
      x.name +
      " · " +
      ["Quote requested", "Confirmed", "Delivered"][x.stage] +
      "</h3>Demo invoice · " +
      x.v +
      " veg + " +
      x.n +
      " non-veg · " +
      x.venue +
      " by " +
      x.by +
      " · ₹" +
      x.total +
      (x.vegUnit
        ? "<details><summary>Price breakdown</summary><pre>" +
          esc(M.quoteText(x)) +
          "</pre></details>" +
          btn("Download quote", "exportQuote")
        : "") +
      "<p>Backup option · " +
      x.backup +
      "</p>" +
      (x.stage < 2
        ? btn(
            x.stage ? "Simulate delivery" : "Simulate acceptance",
            "event",
            "primary",
          ) +
          " " +
          btn("Cancel request", "cancel")
        : '<div class="fields">' +
          M.metrics
            .map((k, i) => field(k, "rating" + i, [1, 2, 3, 4, 5]))
            .join("") +
          "</div>" +
          btn("Submit event review", "review", "primary")),
  );
}
views[4] = () =>
  "<h2>Campus catering</h2>" +
  (s.event
    ? booking(s.event)
    : panel(
        (s.thanks ? "<p>Review saved to demo ratings.</p>" : "") +
          '<div class="fields">' +
          number("Vegetarian", "v", 0, 500) +
          number("Non-veg", "n", 0, 500) +
          number("Total budget ₹", "fund", 1, 500000) +
          time("Order time", "start") +
          time("Deliver by", "by") +
          field("Venue", "venue", [
            "Auditorium",
            "Sports ground",
            "Main gate",
          ]) +
          "</div>",
      )) +
  "<p>Same-day packages · 5% off food for 200+ meals · ₹300 delivery included. Sample event ratings.</p>" +
  field("Compare by", "quoteSort", ["Rating", "Total price", "Prep time"]) +
  quotes()
    .map((x) =>
      panel(
        "<h3>" +
          x.name +
          " · ★ " +
          x.score.toFixed(2) +
          "</h3><b>₹" +
          x.total +
          " · ₹" +
          (x.qty ? (x.total / x.qty).toFixed(2) : "—") +
          " per person</b> · " +
          x.prep +
          " min · up to " +
          x.cap +
          " meals<p>Veg ₹" +
          x.vegUnit +
          " · Non-veg ₹" +
          x.nonVegUnit +
          " · Bulk savings ₹" +
          x.discount +
          " · " +
          (x.total <= s.fund
            ? "₹" + (s.fund - x.total) + " remaining"
            : "₹" + (x.total - s.fund) + " over budget") +
          "</p><p>" +
          M.metrics
            .map((k, j) => k + " " + x.ratings[j].toFixed(1))
            .join(" · ") +
          " · " +
          x.count +
          " reviews</p>" +
          btn(
            x.reason || "Request quote",
            "reserve:" + x.i,
            "primary",
            !!x.reason || !!s.event,
          ),
      ),
    )
    .join("");
tabs.push("Dineout");
init({
  restaurant: "Curry House",
  week: "Weekday",
  visit: "18:30",
  amount: 900,
  people: 4,
  stacking: "No",
  ack: "Unverified",
  honour: {},
  visitNo: 1,
  ackKey: "",
});
hooks.push((k) => {
  if (
    ["restaurant", "week", "visit", "amount", "people", "stacking"].includes(k)
  ) {
    s.ack = "Unverified";
    s.ackKey = "";
  }
});
buttons.newVisit = () => {
  s.visitNo++;
  s.ack = "Unverified";
  s.ackKey = "";
};
buttons.ack = (v) => {
  if (!M.canRespond(s, v)) return;
  if (v === "Pending") s.ackKey = M.deal(s).key;
  s.ack = v;
};
buttons.outcome = (v) => {
  if (!M.canRespond(s, "Recorded")) return;
  (s.honour[s.restaurant] ??= []).push(+v);
  s.ack = "Recorded";
};
views[5] = () => {
  const d = M.deal(s),
    a = s.ackKey === d.key ? s.ack : "Unverified",
    h = s.honour[s.restaurant] || [];
  return (
    "<h2>Check a Dineout offer</h2><p>Sample merchant desk · responses and redemptions are simulated.</p>" +
    panel(
      '<h3>20% off up to ₹250</h3>Weekdays 12:00–21:00 · up to 6 guests · ₹500 minimum · excludes drinks and other offers · pay via Dineout<div class="fields">' +
        field(
          "Restaurant",
          "restaurant",
          M.partners.map((x) => x[0]),
        ) +
        field("Day", "week", ["Weekday", "Weekend"]) +
        time("Arrival", "visit") +
        number("Guests", "people", 1, 100) +
        number("Eligible food ₹", "amount", 1, 100000) +
        field("Other offers", "stacking", ["No", "Yes"]) +
        "</div>",
    ) +
    "<b>Demo visit #" +
    s.visitNo +
    "</b>" +
    panel(
      d.reason
        ? '<b class="warn">Conditional · ' + d.reason + "</b>"
        : "<h3>" +
            a +
            " · potential saving ₹" +
            d.save +
            "</h3><p>Eligible food after discount ₹" +
            (s.amount - d.save) +
            " · about ₹" +
            Math.ceil((s.amount - d.save) / s.people) +
            " each</p>" +
            (a === "Recorded" || a === "Unavailable"
              ? (a === "Unavailable"
                  ? "<p>Offer declined. Budget for ₹" +
                    s.amount +
                    " before extras.</p>"
                  : "<p>Visit logged once.</p>") +
                btn("Start another visit", "newVisit")
              : a === "Pending"
                ? "Merchant simulator " +
                  btn("Confirm offer", "ack:Confirmed", "primary") +
                  " " +
                  btn("Decline", "ack:Unavailable")
                : a === "Confirmed"
                  ? "At billing, was it honoured? " +
                    btn("Yes", "outcome:1") +
                    " " +
                    btn("No", "outcome:0")
                  : btn("Request confirmation", "ack:Pending", "primary")),
    ) +
    "Offer honour rate · " +
    (h.length
      ? Math.round((100 * h.reduce((a, b) => a + b, 0)) / h.length) +
        "% across " +
        h.length +
        " demo visits"
      : "No recorded visits")
  );
};
let registering = false;
let desk,
  outline = [],
  drawing = false;
const elevated = user && s.access?.role !== "student",
  manager = ["admin", "platform"].includes(s.access?.role);
buttons.missing = async () => {
  if (!user) return buttons.account();
  const description = prompt(
    "Which university, campus or building is missing? No personal details.",
  );
  if (description) {
    await api("manage", {
      op: "request",
      description,
      campus: confirm("Is this on your selected campus?")
        ? building(s.hostel)?.campus
        : null,
    });
    notice("Sent for local review. No change to access.");
  }
};
buttons.desk = async () => {
  desk = await api("manage", { op: "review" });
  show(
    () =>
      "<h2>Campus review · " +
      esc(s.access.role) +
      "</h2>" +
      desk.requests
        .map(
          (x) =>
            "<p>" +
            esc(x.description) +
            (manager ? btn("Resolve", "resolve:" + x.id) : "") +
            "</p>",
        )
        .join("") +
      "<h3>Shared menu versions</h3><small>Choosing a version replaces any prior approved entry for that slot.</small>" +
      desk.menus
        .map(
          (x, i) =>
            "<p>" +
            placeName(x.hostel) +
            " · " +
            x.date +
            " · " +
            x.meal +
            " · " +
            esc(x.menu) +
            (manager ? btn("Approve", "approve:" + i) : "") +
            "</p>",
        )
        .join("") +
      "<h3>Aggregate demand and models</h3><pre>" +
      esc(
        JSON.stringify({ density: desk.density, models: desk.models }, null, 2),
      ) +
      "</pre>" +
      (manager
        ? "<h3>Registry &amp; operations</h3>" +
          btn("Draw boundary", "outline") +
          '<form id="operations"><label>Operation<select name="action"><option value="import">University, campus and directory</option><option value="policy">Pickup policy</option><option value="observation">Verified count</option></select></label><label>Load JSON<input type="file" accept=".json" id="jsonfile"></label><label>Review data<textarea rows="10" name="json" required>' +
          esc(JSON.stringify(example("import"), null, 2)) +
          '</textarea></label><button class="primary">Validate and save</button><output></output></form>'
        : ""),
  );
};
function example(op) {
  const x = building(s.hostel),
    place =
      places.find((p) => p.kind === "pickup" && p.campus === x?.campus)?.id ||
      "";
  if (op === "policy")
    return {
      place,
      policy: {
        allowed: false,
        open: "",
        close: "",
        curfew: "",
        days: [],
        capacity: 1,
        paths: [],
      },
    };
  if (op === "observation")
    return {
      place: s.hostel,
      date: "",
      meal: s.meal,
      menu: "",
      source: "",
      amount: null,
    };
  return {
    university: {
      id: x?.university,
      name: x?.universityName,
      city: x?.city,
      state: x?.state,
    },
    campus: { id: x?.campus, name: x?.campusName },
    source: "",
    date: new Date().toISOString().slice(0, 10),
    places: [
      {
        id: "",
        name: "",
        kind: outline.length ? "campus" : "hostel",
        ...(outline.length ? { boundary: [...outline, outline[0]] } : {}),
      },
    ],
  };
}
buttons.resolve = async (id) => {
  await api("manage", { op: "close", id: +id });
  return buttons.desk();
};
buttons.approve = async (i) => {
  const x = desk.menus[i];
  await api("manage", { ...x, op: "approve", place: x.hostel });
  notice("Approved. Reload Support us to view.");
};
buttons.outline = () => {
  drawing = true;
  outline = [];
  buttons.page(7);
};
buttons.finish = () => {
  if (outline.length < 3) throw Error("Select at least three corners.");
  drawing = false;
  return buttons.desk();
};
buttons.cancelDraw = () => {
  drawing = false;
  outline = [];
};
document.addEventListener("change", async (e) => {
  const el = e.target;
  if (el.form?.id !== "operations") return;
  if (el.name === "action")
    el.form.elements.json.value = JSON.stringify(example(el.value), null, 2);
  if (el.id === "jsonfile" && el.files[0]?.size <= 524288)
    el.form.elements.json.value = await el.files[0].text();
});
document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.id !== "operations") return;
  e.preventDefault();
  try {
    const op = form.elements.namedItem("action").value,
      doc = JSON.parse(form.elements.json.value);
    await api("manage", op === "import" ? { op, doc } : { ...doc, op });
    location.reload();
  } catch (err) {
    form.querySelector("output").textContent = err.message;
  }
});

buttons.account = () => {
  registering = false;
  show(
    () =>
      authentication(esc, user, false) +
      (elevated ? btn("Campus review", "desk") : "") +
      btn("Request missing location", "missing"),
  );
};
buttons.register = () => {
  registering = true;
  show(() => authentication(esc, user, true));
};
buttons.logout = async () => {
  await api("logout", {});
  sessionStorage.removeItem("dish");
  location.replace("/");
};
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "login") return;
  e.preventDefault();
  const submit = e.target.querySelector("button");
  submit.disabled = true;
  try {
    await api(
      registering ? "register" : "login",
      Object.fromEntries(new FormData(e.target)),
    );
    location.replace("/");
  } catch (err) {
    notice(err.message);
    submit.disabled = false;
  }
});
if (user) {
  const forServer = (keys) =>
    Object.fromEntries(keys.split(" ").map((k) => [k, s[k]]));
  buttons.lock = async () => {
    s.lock = !s.lock;
    try {
      await saveBudget();
    } catch (err) {
      s.lock = !s.lock;
      throw err;
    }
  };
  const sync = async (op, payload) => {
    await budgetWrites;
    Object.assign(s, await api(op, payload));
  };
  let requestId;
  async function create(op, fields) {
    const key = JSON.stringify([op, fields]);
    if (requestId?.key !== key)
      requestId = { key, request: crypto.randomUUID() };
    await sync(op, { ...fields, request: requestId.request });
    requestId = null;
  }
  for (const k of ["add", "minus", "replace"]) {
    const run = buttons[k];
    buttons[k] = async (i) => {
      const before = s.cart;
      run(i);
      if (s.cart !== before)
        try {
          await api("cart", { cart: s.cart });
        } catch (e) {
          s.cart = before;
          throw e;
        }
    };
  }
  buttons.order = async () => {
    if (!sum() || block(cost(s.cart))) return;
    await create(
      "order",
      forServer(
        "cart day meal hostel pickupId walk zone now curfew pool permit slots delay lock limit offer",
      ),
    );
    show(() => "<h2>Demo order placed</h2>" + history());
  };
  buttons.advance = async (id) => {
    const o = s.orders.find((x) => x.id == id);
    const code =
      o.status === 1 ? prompt("Enter the demo pickup code") : undefined;
    if (code !== null)
      await sync("advance", { id: o.id, status: o.status, code });
  };
  buttons.reserve = async (i) => {
    await create("event", { ...forServer("v n fund start by venue"), i: +i });
    s.thanks = false;
  };
  const stage = (extras) =>
    sync("stage", { id: s.event.id, stage: s.event.stage, ...extras });
  buttons.event = () => stage({});
  buttons.cancel = () => stage({ cancel: true });
  buttons.review = async () => {
    await stage({ ratings: M.metrics.map((_, i) => s["rating" + i]) });
    s.thanks = true;
  };
  buttons.outcome = async (v) => {
    if (M.canRespond(s, "Recorded")) {
      await create("visit", {
        ...forServer("restaurant week visit amount people stacking ackKey ack"),
        outcome: +v,
      });
      s.ack = "Recorded";
    }
  };
}

// Menu contributions remain drafts until a student explicitly reviews them.
tabs.push("Support us");
let draft = null,
  training = null,
  previewURL;
function clearPreview() {
  if (previewURL) URL.revokeObjectURL(previewURL);
  previewURL = null;
}
function modelPanel(f) {
  const { n, days, estimate, metrics } = f;
  return (
    '<section class="training"><small>DEMAND MODEL · YOUR DATA</small><h3>' +
    (estimate === null
      ? "Collecting observations"
      : estimate + " estimated external orders") +
    "</h3><p>" +
    n +
    " earlier labelled meals across " +
    days +
    " dates.</p>" +
    (estimate === null
      ? "<p>Add counts for at least six meals across four earlier dates. A photo alone cannot tell us how many students ordered.</p>"
      : "<p>Experimental fit using dish names, hostel, weekday and meal.</p>") +
    (metrics
      ? "<hr><b>Held-out error · " +
        metrics.heldOut +
        " meals</b><p>" +
        metrics.mae +
        " orders on average, compared with " +
        metrics.baseline +
        " for the historical mean.</p>" +
        (metrics.mae >= metrics.baseline
          ? "<p>The model has not beaten the baseline here.</p>"
          : "")
      : "") +
    "</section>"
  );
}
function startDraft(entry) {
  draft = entry
    ? { ...entry }
    : {
        hostel: s.hostel,
        meal: s.meal,
        date: new Date(Date.now() + 19800000).toISOString().slice(0, 10),
        menu: "",
        count: null,
        shared: false,
      };
  clearPreview();
}
const selector = (label, key, values) =>
  "<label>" +
  label +
  '<select name="' +
  key +
  '">' +
  values
    .map(
      (v) =>
        "<option " +
        (draft[key] === v ? "selected" : "") +
        ">" +
        v +
        "</option>",
    )
    .join("") +
  "</select></label>";
function menuForm() {
  if (!draft) startDraft();
  return `<form id="contribution" class="sheet">
 <h3>1 &nbsp; Choose a meal</h3>
 <div class="fields">${choices(draft.hostel, 'name="hostel"')}<label>Menu date<input type="date" name="date" required value="${draft.date}"></label>${selector("Meal", "meal", ["Breakfast", "Lunch", "Dinner"])}</div>
 <hr><h3>2 &nbsp; Read the menu</h3>
 <label class="drop">Upload a cropped menu photo<input type="file" name="photo" accept="image/png,image/jpeg,image/webp"></label>
 <small>English print · PNG, JPEG or WebP up to 5 MB. Crop out people, IDs and contact details. The server discards the image after OCR.</small>
 <img id="preview" hidden alt="Selected menu"><p id="scanStatus" role="status"></p>
 <label>Correct the scan or enter dishes manually<textarea name="menu" required minlength="3" maxlength="600" rows="4" placeholder="Rice, dal, paneer curry">${esc(draft.menu)}</textarea></label>
 <hr><h3>3 &nbsp; Help improve predictions</h3>
 <label>Observed external orders (optional)<input name="count" type="number" min="0" max="10000" placeholder="Leave blank if unknown" value="${draft.count ?? ""}"></label>
 <small>Use only actual counts for this hostel and a completed day. Saving the same slot replaces its previous entry.</small>
 <label class="check"><input type="checkbox" name="shared" ${draft.shared ? "checked" : ""}> Share just the menu, date, meal and hostel with signed-in students on this server</label>
 <label class="check"><input type="checkbox" required> I reviewed the menu and removed personal information.</label>
 <button class="primary">Save &amp; open Mess+</button><p role="alert" id="formError"></p></form>`;
}
function archive(rows, shared) {
  return rows.length
    ? rows
        .map(
          (x, i) =>
            '<section class="entry"><b>' +
            placeName(x.hostel) +
            " · " +
            x.date +
            " · " +
            x.meal +
            "</b><p>" +
            esc(x.menu) +
            "</p>" +
            (shared
              ? btn("Review a copy", "copy:" + i)
              : "<small>" +
                (x.shared ? "Shared" : "Private") +
                " · " +
                (x.count === null ? "No count" : x.count + " orders") +
                "</small><div>" +
                btn("Use", "use:" + i) +
                btn("Edit", "edit:" + i) +
                btn("Delete", "remove:" + i) +
                "</div>") +
            "</section>",
        )
        .join("")
    : '<p class="muted">No menus here yet.</p>';
}
const questions = {
  satisfied: "Satisfied with the mess meal?",
  ate: "Ate it? Choose No if skipped",
  purchase: "Bought outside food?",
  side: "Bought an extra dish?",
  swiggy: "Used Swiggy?",
  visit: "Visited a restaurant?",
};
function feedbackForm() {
  return (
    '<details class="sheet"><summary>Rate a meal · no order count needed</summary><form id="feedback"><div class="fields">' +
    choices(s.hostel, 'name="hostel"') +
    '<label>Date<input name="date" type="date" required></label><label>Meal<select name="meal"><option>Breakfast</option><option>Lunch</option><option>Dinner</option></select></label>' +
    Object.entries(questions)
      .map(
        ([k, title]) =>
          "<label>" +
          title +
          '<select name="' +
          k +
          '" required><option value="">Choose</option><option value="1">Yes</option><option value="0">No</option></select></label>',
      )
      .join("") +
    '<label>Quality (1–5)<input name="quality" type="number" min="1" max="5" required></label><label>Spend · ₹<select name="spend"><option value="">Private</option><option>0-100</option><option>101-200</option><option>201-350</option><option>351+</option></select></label></div><label class="check"><input type="checkbox" name="consent">Include in monthly area aggregates</label><p>This replaces your previous response for that date and meal.</p><button class="primary">Save feedback</button><output></output></form></details>'
  );
}
document.addEventListener("submit", async (e) => {
  if (e.target.id !== "feedback") return;
  e.preventDefault();
  const form = e.target,
    data = Object.fromEntries(new FormData(form));
  for (const k of [...Object.keys(questions), "quality"])
    data[k] = Number(data[k]);
  data.consent = !!data.consent;
  try {
    await api("feedback", data);
    form.querySelector("output").textContent = "Feedback saved.";
  } catch (err) {
    form.querySelector("output").textContent = err.message;
  }
});
function modelResults(rows) {
  return (
    "<h3>Other estimates</h3><small>Experimental · small samples may be unreliable</small>" +
    Object.entries(rows)
      .map(
        ([k, r]) =>
          "<p>" +
          esc(k) +
          " · " +
          (r.prediction == null
            ? "Insufficient data"
            : ["purchase", "satisfied"].includes(k)
              ? Math.round(100 * r.prediction) + "%"
              : r.prediction + " orders") +
          " · " +
          r.n +
          " prior rows</p>" +
          (r.metrics
            ? "<details><summary>Validation</summary>" +
              esc(JSON.stringify(r.metrics)) +
              "</details>"
            : ""),
      )
      .join("")
  );
}
buttons.versions = async () => {
  const rows = await api("versions", {});
  show(
    () =>
      "<h2>Earlier menu text</h2>" +
      (rows
        .map(
          (r) =>
            "<p>" +
            placeName(r.place) +
            " · " +
            r.date +
            " · " +
            r.meal +
            "<br>" +
            esc(r.menu) +
            "</p>",
        )
        .join("") || "No edits yet."),
  );
};

views[6] = () =>
  '<section class="intro"><small>SUPPORT US &nbsp; / &nbsp; MESS+</small><h2>What’s on the mess menu?</h2><p>Scan a weekly timetable or one meal, check the dishes and get ideas for what to add.</p></section>' +
  (user
    ? feedbackForm() +
      btn("Menu history", "versions") +
      '<div class="columns">' +
      menuForm() +
      '<aside class="sheet"><h3>My menus · ' +
      s.entries.length +
      "</h3>" +
      btn("New entry", "newEntry") +
      '<div class="archive">' +
      archive(s.entries, false) +
      '</div><hr><h3>Shared by students</h3><small>Unverified contributions · review before using</small><div class="archive">' +
      archive(s.sharedEntries, true) +
      "<h3>Campus approved</h3>" +
      s.approved
        .map(
          (r, i) =>
            "<p>" +
            placeName(r.hostel) +
            " · " +
            r.date +
            " · " +
            r.meal +
            " " +
            esc(r.menu) +
            btn("Copy", "approved:" + i) +
            "</p>",
        )
        .join("") +
      "</div></aside></div>"
    : panel(
        "<h3>Save a menu to your account</h3><p>Sign in to scan photos, share menus or train on your observed counts. Guest mode still supports manual menu editing.</p>" +
          btn("Sign in", "account", "primary") +
          " " +
          btn("Create account", "register"),
      ));
buttons.newEntry = () => {
  startDraft();
  scrollTo(0, 0);
};
buttons.edit = (i) => {
  startDraft(s.entries[i]);
  scrollTo(0, 0);
};
buttons.approved = (i) =>
  startDraft({ ...s.approved[i], shared: false, count: null });
buttons.copy = (i) => {
  startDraft({ ...s.sharedEntries[i], shared: false, count: null });
  scrollTo(0, 0);
};
buttons.remove = async (i) => {
  const x = s.entries[i];
  if (!confirm("Remove this menu and its training count?")) return;
  Object.assign(s, await api("remove", x));
  startDraft();
  training = null;
  delete s.menus[[x.hostel, weekday(x.date), x.meal].join("/")];
};
async function applyEntry(row) {
  const result = await api("forecast", {
    ...row,
    ...Object.fromEntries(
      ["pickup", "restaurant"].map((k) => [
        k,
        places.find(
          (p) =>
            p.kind === k &&
            p.campus === building(row.hostel)?.campus &&
            (k !== "pickup" || !s.pickupId || s.pickupId === p.id),
        )?.id,
      ]),
    ),
  });
  const moved = s.hostel !== row.hostel;
  s.hostel = row.hostel;
  s.day = weekday(row.date);
  s.meal = row.meal;
  hooks.forEach((h) => {
    if (moved) h("hostel");
    h("meal");
  });
  const key = predict().key;
  s.menus[key] = row.menu;
  training = { key, date: row.date, ...result };
  startDraft(row);
  buttons.page(1);
}
buttons.use = (i) => applyEntry(s.entries[i]);
document.addEventListener("change", async (e) => {
  if (e.target.name !== "photo") return;
  const file = e.target.files[0],
    form = e.target.form;
  if (!file) return;
  const status = $("#scanStatus"),
    submit = form.querySelector("button");
  if (file.size > 5242880) {
    status.textContent = "Please select a file under 5 MB.";
    return;
  }
  clearPreview();
  const preview = $("#preview");
  preview.src = previewURL = URL.createObjectURL(file);
  preview.hidden = false;
  status.textContent = "Reading the menu locally…";
  submit.disabled = true;
  e.target.disabled = true;
  form.elements.menu.disabled = true;
  form.elements.count.value = "";
  form.querySelector("input[required][type=checkbox]").checked = false;
  try {
    const { text, confidence, segments } = await api("scan", file);
    form.elements.menu.value = text.slice(0, 600);
    const rows = segments;
    form.querySelector("#segments")?.remove();
    if (rows.length) {
      const select = document.createElement("select");
      select.id = "segments";
      select.setAttribute("aria-label", "Choose detected meal");
      select.add(new Option("Select detected meal and check date", ""));
      rows.forEach((r, i) =>
        select.add(new Option(r.day + " " + r.meal + " · " + r.menu, i)),
      );
      select.onchange = () => {
        const r = rows[select.value];
        if (!r) return;
        form.elements.menu.value = r.menu;
        form.elements.meal.value = r.meal;
        status.textContent =
          "Check that the date is a " +
          r.day +
          ". Correct the dishes before saving.";
      };
      status.after(select);
    }
    status.textContent =
      (text
        ? "OCR confidence " + confidence + "%. Check each dish."
        : "No readable text. Enter the menu below.") +
      (text.length > 600 ? " First 600 characters shown." : "");
  } catch (err) {
    status.textContent = err.message;
  } finally {
    submit.disabled = false;
    e.target.disabled = false;
    form.elements.menu.disabled = false;
  }
});
document.addEventListener("submit", async (e) => {
  const form = e.target;
  if (form.id !== "contribution") return;
  e.preventDefault();
  const submit = form.querySelector("button"),
    error = $("#formError");
  submit.disabled = true;
  try {
    const fields = new FormData(form);
    const row = {
      hostel: fields.get("hostel"),
      meal: fields.get("meal"),
      date: fields.get("date"),
      menu: fields.get("menu").trim(),
      count: fields.get("count") === "" ? null : Number(fields.get("count")),
      shared: fields.has("shared"),
    };
    const old = s.entries.find(
      (x) =>
        x.hostel === row.hostel && x.date === row.date && x.meal === row.meal,
    );
    if (old && !confirm("Replace this saved meal and its observation?")) return;
    Object.assign(s, await api("menu", row));
    await applyEntry(row);
    draw();
  } catch (err) {
    error.textContent = err.message;
  } finally {
    submit.disabled = false;
  }
});

const budgetTool = tool;
tool = () => budgetTool() + btn("Swiggy MCP", "connect", "connect");
let liveQuery = sessionStorage.dish || "paneer";
sessionStorage.removeItem("dish");
buttons.liveDish = (i) => {
  liveQuery = M.menu[i].name;
  if (channel === "food") {
    mode = "Live";
    buttons.page(0);
    draw();
    return buttons.remote("menu").then(draw);
  }
  sessionStorage.dish = liveQuery;
  return buttons.connect();
};
buttons.connect = async () => {
  let channel;
  try {
    channel = (await (await fetch("/api/status")).json()).channel;
  } catch {}
  show(
    () =>
      "<h2>Swiggy MCP</h2><p>Search · " +
      esc(liveQuery) +
      "</p><p>Read-only lookups · live responses stay separate from the demo cart. Use localhost. Keep private addresses out of recordings.</p>" +
      (location.hostname !== "localhost"
        ? "<p>Open this app on localhost to connect.</p>"
        : channel
          ? "<p>Connected to " +
            channel +
            ' · <a href="/api/disconnect">Disconnect</a></p><label>Search near destination<input id="query" value="' +
            esc(liveQuery) +
            '"></label>' +
            (channel === "food"
              ? btn("Restaurants", "lookup:food") +
                btn("My addresses", "lookup:addresses") +
                '<label>Location<select id="address"><option value="">Use selected destination</option></select></label>' +
                btn("Search dishes", "lookup:menu") +
                btn("Read existing cart", "lookup:cart")
              : btn("Find restaurants", "lookup:dineout")) +
            '<section id="live" aria-live="polite">Live read-only mode · select a saved address for your cart.</section>'
          : '<a href="/api/connect">Connect Food</a> · <a href="/api/connect?channel=dineout">Connect Dineout</a>') +
      (location.search === "?failed"
        ? '<p class="warn">Sign-in incomplete. Demo mode remains available.</p>'
        : ""),
  );
};
buttons.lookup = async (op) => {
  const body = JSON.stringify({
    op,
    q: $("#query").value,
    ...coordinates(),
    addressId: $("#address")?.value.trim(),
  });
  const target = $("#live");
  if (op === "cart" && !$("#address").value) {
    target.textContent = "Use My addresses and select an address first.";
    return;
  }
  const pending = dialog.querySelectorAll('[data-do^="lookup:"]');
  pending.forEach((b) => (b.disabled = true));
  target.textContent = "Looking up…";
  try {
    const response = await fetch("/api/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body,
      signal: AbortSignal.timeout(25000),
    });
    const data = await response.json();
    if (!target.isConnected || !dialog.open) return;
    if (!response.ok) {
      target.textContent = data.error || "Lookup unavailable";
      return;
    }
    if (data.unrecognised) {
      target.textContent = "Unsupported response. No live figures shown.";
      return;
    }
    if (op === "addresses") {
      const dropdown = $("#address");
      dropdown.length = 1;
      for (const row of data.rows)
        if (row.id) dropdown.add(new Option(row.name, row.id));
      target.textContent =
        dropdown.length > 1
          ? "Choose a saved location above. Street addresses are hidden."
          : "No saved locations available.";
      return;
    }
    const amount = M.payable(data);
    target.textContent =
      op === "cart"
        ? amount === null
          ? "Payable units unclear. Check the Swiggy app."
          : "Live payable ₹" + amount + " · " + balance({ total: amount })
        : op === "dineout"
          ? "Live listings · acceptance unconfirmed"
          : "Live results · demo prices do not apply";
    if (!data.rows.length)
      target.append(document.createTextNode(" No items returned."));
    for (const row of data.rows) {
      const line = document.createElement("p"),
        name = document.createElement("b");
      name.textContent = row.name;
      line.append(
        name,
        document.createElement("br"),
        document.createTextNode(row.detail || ""),
      );
      target.append(line);
    }
  } catch {
    target.textContent =
      "Live service unavailable. Demo mode is still available.";
  } finally {
    pending.forEach((b) => (b.disabled = false));
  }
};
import { nearby, matchesPlace, valid, meters } from "./geo.js";
let fix = null,
  pin = null,
  geoMessage = "",
  placeQuery = "",
  locationSequence = 0;
tabs.push("Campus Map");
buttons.location = () => buttons.page(7);
buttons.expandMap = () => {
  locationSequence++;
  fix = null;
  previewRoute = null;
  geoMessage = "";
  placeQuery = "";
  buttons.page(7);
};
function updateFix(p, accuracy, label, stamp = Date.now()) {
  if (!valid(p)) throw Error("Check latitude and longitude.");
  fix = {
    point: p,
    accuracy,
    label,
    stamp,
    ...nearby(hex?.candidates(places, p) || places, p, accuracy),
  };
  geoMessage =
    (fix.candidates.length
      ? "Nearby · " +
        fix.candidates
          .slice(0, 4)
          .map((x) => x.name)
          .join(", ") +
        " · "
      : "") +
    label +
    " · " +
    new Date(stamp).toLocaleTimeString() +
    " · " +
    (accuracy ? "±" + Math.round(accuracy) + " m · " : "") +
    fix.confidence +
    " · " +
    (fix.zones.map((x) => x.name).join(", ") ||
      "No verified campus boundary here") +
    ". Confirm your destination.";
  placeQuery = "";
  draw();
}
buttons.gps = () => {
  const seq = ++locationSequence;
  const denied = () => {
    if (seq === locationSequence) {
      fix = null;
      geoMessage =
        "Location unavailable. Search by campus or enter coordinates.";
      draw();
    }
  };
  if (!navigator.geolocation) return denied();
  geoMessage = "Checking location…";
  navigator.geolocation.getCurrentPosition(
    ({ coords: c, timestamp }) => {
      if (seq === locationSequence)
        updateFix([c.latitude, c.longitude], c.accuracy, "Device", timestamp);
    },
    denied,
    { timeout: 10000, maximumAge: 0, enableHighAccuracy: true },
  );
};
buttons.inspectPin = () => {
  const inputs = [$("#lat"), $("#lng")];
  if (inputs.some((x) => !x.value.trim()))
    throw Error("Enter both coordinates.");
  locationSequence++;
  updateFix(
    inputs.map((x) => Number(x.value)),
    0,
    "Map pin",
  );
};
buttons.usePin = () => {
  clearLive();
  pin = fix.point;
  if (channel) {
    mode = "Live";
    buttons.page(channel === "food" ? 0 : 5);
    draw();
    return buttons.remote(channel === "food" ? "food" : "dineout");
  }
  buttons.page(0);
};
buttons.destination = (id) => {
  if (!building(id)) return;
  locationSequence++;
  fix = null;
  geoMessage = "";
  placeQuery = "";
  pin = null;
  s.hostel = id;
  hooks.forEach((h) => h("hostel"));
  buttons.page(channel === "dineout" && mode !== "Demo" ? 5 : 0);
  if (channel && mode !== "Demo") {
    draw();
    return buttons.remote(channel === "food" ? "food" : "dineout");
  }
};
buttons.focusPlace = (id) => {
  const x = places.find((p) => p.id === id);
  if (x?.point) updateFix(x.point, 0, x.name);
};
function results() {
  const rows = placeQuery
    ? places.filter((x) => matchesPlace(x, placeQuery))
    : fix
      ? fix.points
      : places.filter((x) => !x.legacy);
  return rows.length
    ? rows
        .map(
          (x) =>
            '<div class="row"><span><b>' +
            esc(x.name) +
            "</b><br><small>" +
            esc(
              x.campusName +
                " · " +
                x.kind +
                " · " +
                (x.legacy ? "confirm block" : x.precision),
            ) +
            (fix && x.point
              ? " · " + meters(x.point, fix.point) + " m straight-line"
              : "") +
            "</small></span>" +
            (x.kind === "hostel" && !x.legacy
              ? btn("Choose", "destination:" + x.id)
              : x.point
                ? btn("View pin", "focusPlace:" + x.id)
                : "") +
            "</div>",
        )
        .join("")
    : "<p>No match nearby. Search the full directory by name.</p>";
}
views[7] = () =>
  "<h2>Campus Map</h2><p>Delivery to " +
  placeName(s.hostel) +
  " · Your current position won’t change this.</p>" +
  btn("Locate me", "gps", "primary") +
  " " +
  btn("Saved Swiggy addresses", "savedPlace") +
  '<p role="status">' +
  esc(geoMessage) +
  "</p>" +
  (fix ? btn("Search Swiggy near pin", "usePin") : "") +
  (drawing
    ? btn("Review " + outline.length + " corners", "finish") +
      btn("Cancel", "cancelDraw")
    : btn("Request missing place", "missing")) +
  '<div id="mapSlot"></div><div class="fields"><label>Latitude<input id="lat" type="number" step="any" value="' +
  (fix?.point[0] ?? "") +
  '"></label><label>Longitude<input id="lng" type="number" step="any" value="' +
  (fix?.point[1] ?? "") +
  '"></label>' +
  btn("Check pin", "inspectPin") +
  '</div><label>Find university, hostel or block<input id="where" placeholder="Try KP-7C or QC 5" value="' +
  esc(placeQuery) +
  '"></label><section id="placeList">' +
  results() +
  "</section>";
buttons.savedPlace = () => {
  if (channel !== "food") return buttons.connect();
  buttons.page(0);
  mode = "Live";
  return buttons.remote("addresses");
};
let searchTimer;
document.addEventListener("input", (e) => {
  if (e.target.id === "where") {
    placeQuery = e.target.value;
    for (const b of document.querySelectorAll("#placeList button"))
      b.disabled = true;
    clearTimeout(searchTimer);
    searchTimer = setTimeout(() => {
      if ($("#placeList")) $("#placeList").innerHTML = results();
    }, 170);
  }
});
let coordinates = () => {
    const p = pin || building(s.hostel)?.point;
    return p ? { latitude: p[0], longitude: p[1] } : {};
  },
  source = () =>
    pin
      ? "Selected pin"
      : building(s.hostel)?.point
        ? building(s.hostel).name
        : "Choose a location",
  channel = null,
  mode = "Demo",
  address = "",
  addresses = [],
  payload = {},
  last = {},
  status = "",
  active,
  request,
  pageSize = 12;
const offline = [views[0], views[5]];
function clearLive() {
  active?.abort();
  payload = {};
  request = null;
  status = "";
  address = "";
  addresses = [];
  pageSize = 12;
}
function discovery() {
  const dine = channel === "dineout",
    amount = M.payable(payload);
  return panel(
    "<h2>" +
      (dine ? "Find a table" : "Explore Swiggy") +
      "</h2><p>Live lookup · read only · " +
      esc(address ? addresses.find((x) => x.id === address)?.name : source()) +
      ' · <a href="/api/disconnect">Disconnect</a></p>' +
      '<div class="fields"><label>Dish, cuisine or restaurant<input id="findLive" maxlength="80" value="' +
      esc(liveQuery) +
      '"></label>' +
      (dine
        ? ""
        : '<label>Search location<select id="livePlace"><option value="">' +
          esc(source()) +
          "</option>" +
          addresses
            .map(
              (a) =>
                '<option value="' +
                esc(a.id) +
                '" ' +
                (address === a.id ? "selected" : "") +
                ">" +
                esc(a.name) +
                "</option>",
            )
            .join("") +
          "</select></label>") +
      "</div>" +
      btn("Restaurants", "remote:" + (dine ? "dineout" : "food"), "primary") +
      (dine
        ? ""
        : btn("Dishes", "remote:menu") +
          btn("Saved addresses", "remote:addresses") +
          btn("My cart", "remote:cart") +
          btn("Track orders", "remote:track")) +
      '<p role="status">' +
      esc(status) +
      "</p>" +
      (request?.op === "cart" && !payload.unrecognised && payload.rows
        ? amount === null
          ? "Payable unavailable"
          : "Live payable ₹" + amount + " · " + balance({ total: amount })
        : "") +
      '<div class="listings">' +
      (payload.rows || [])
        .slice(0, pageSize)
        .map(
          (x, i) =>
            "<article>" +
            (x.image
              ? '<img alt="" loading="lazy" src="' + esc(x.image) + '">'
              : "") +
            "<h3>" +
            esc(x.name) +
            "</h3><p>" +
            esc(x.detail || "") +
            "</p>" +
            arrivalHint(x) +
            (request.op === "food" && x.id && x.price === undefined
              ? btn("Menu", "restaurant:" + i) +
                (address ? btn("Coupons", "coupons:" + i) : "")
              : request.op === "track" && x.id
                ? btn("ETA", "eta:" + i)
                : "") +
            "</article>",
        )
        .join("") +
      "</div>" +
      (payload.rows?.length > pageSize
        ? btn("Show more", "moreRows")
        : payload.more || payload.nextOffset != null
          ? btn("Next page", "remote:next")
          : "") +
      "<details><summary>Connection diagnostics</summary>" +
      esc(
        [
          channel ? "Authenticated · " + channel : "Disconnected",
          mode,
          address ? "Saved address" : source(),
          last.tool,
          last.at,
          last.latency != null ? last.latency + " ms" : "",
          last.count != null ? last.count + " records" : "",
          status,
        ]
          .filter(Boolean)
          .join(" · "),
      ) +
      "</details>",
  );
}
buttons.moreRows = () => (pageSize += 12);
buttons.remote = async (op, extra = {}) => {
  liveQuery = $("#findLive")?.value || liveQuery;
  active?.abort();
  if (
    ["food", "menu", "restaurant", "dineout"].includes(op) &&
    !address &&
    coordinates().latitude == null
  ) {
    status = "Choose a hostel block, saved address or pin before searching.";
    payload = {};
    return;
  }
  if (["cart", "coupons"].includes(op) && !address) {
    status = "Select a saved address for this lookup.";
    payload = {};
    return;
  }
  const body =
    op === "next"
      ? {
          ...request,
          page: (request.page || 1) + 1,
          offset: payload.nextOffset || 0,
        }
      : { op, q: liveQuery, ...coordinates(), addressId: address, ...extra };
  active?.abort();
  const job = (active = new AbortController());
  status = "Looking up…";
  request = body;
  payload = {};
  pageSize = 12;
  draw();
  try {
    const r = await fetch("/api/read", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.any([job.signal, AbortSignal.timeout(25000)]),
    });
    const data = await r.json();
    if (job !== active || job.signal.aborted) return;
    if (!r.ok || data.unrecognised) {
      if (r.status === 401)
        status = "Session expired. Reconnect from Swiggy MCP.";
      else
        status = data.error || "Unsupported response. No live data displayed.";
      return;
    }
    last = {
      at: data.at,
      latency: data.latency,
      count: data.rows.length,
      tool: data.tool,
    };
    payload = data;
    if (body.op === "addresses") {
      addresses = data.rows;
      address = "";
      payload = { ...data, rows: [] };
    }
    status = !data.rows.length
      ? "No results for this lookup."
      : body.op === "addresses"
        ? "Select a saved address above."
        : "Swiggy response · " +
          data.rows.length +
          " results · " +
          new Date().toLocaleTimeString();
  } catch {
    if (!job.signal.aborted)
      status = "Service unavailable or timed out. Retry or choose Demo.";
  }
};
for (const op of ["restaurant", "coupons", "eta"])
  buttons[op] = (i) =>
    buttons.remote(op === "eta" ? "status" : op, {
      [op === "eta" ? "orderId" : "restaurantId"]: payload.rows[i].id,
    });
document.addEventListener("change", (e) => {
  if (e.target.id === "livePlace") {
    active?.abort();
    liveQuery = $("#findLive")?.value || liveQuery;
    address = e.target.value;
    payload = {};
    status = "Location changed. Search again.";
    draw();
  }
});
buttons.mode = (v) => {
  clearLive();
  mode = v;
  if (v !== "Demo" && channel === "food" && !coordinates().latitude)
    return buttons.remote("addresses");
};
function destinationBanner() {
  const b = building(s.hostel);
  return (
    '<section class="strip"><div><small>' +
    esc(b?.universityName || "Campus") +
    " &nbsp; / &nbsp; " +
    esc(b?.city || "Choose a city") +
    "</small><br><b>" +
    placeName(s.hostel) +
    (b?.legacy ? " · confirm block" : "") +
    "</b></div>" +
    btn("Change location ↗", "page:7") +
    "</section>"
  );
}
function logistics() {
  const pick = routes(planEta())[0];
  return (
    '<div class="strip"><div><b>' +
    esc(pick?.name || "Campus collection") +
    "</b><br><small>" +
    (pick
      ? esc(pick.reason || pick.walk + " min walk · leave " + pick.leave)
      : "Pickup estimates use the demo clock") +
    "</small></div>" +
    btn("Plan pickup", "page:2") +
    "</div>"
  );
}
function arrivalHint(x) {
  if (!Number.isFinite(x.eta)) return "";
  const gate = routes(x.eta)[0];
  return (
    "<small>Pickup scenario · " +
    esc(
      gate?.reason ||
        (gate ? gate.name + " · leave " + gate.leave : "No approved route"),
    ) +
    "</small>"
  );
}

function providerView(dine) {
  const connected = channel === (dine ? "dineout" : "food");
  return (
    '<div class="bar dataMode">' +
    btn("Demo", "mode:Demo", mode === "Demo" ? "on" : "") +
    (connected
      ? ["Live", "Hybrid"]
          .map((v) => btn(v, "mode:" + v, mode === v ? "on" : ""))
          .join("")
      : '<a href="/api/connect' +
        (dine ? "?channel=dineout" : "") +
        '">Connect ' +
        (dine ? "Dineout" : "Food") +
        "</a>") +
    (connected && mode === "Live"
      ? ""
      : "<small>Simulated catalogue &amp; checkout</small>") +
    "</div>" +
    (connected && mode !== "Demo" ? discovery() : "") +
    (connected && mode === "Live" ? "" : offline[+dine]())
  );
}
tabs.push("Group Orders");
function ensureGroup() {
  if (!state.group || !Array.isArray(state.group.members)) {
    state.group = {
      closesIn: 10,
      offer: false,
      members: [
        { name: "You", room: "Host", items: { 0: 1 }, paid: true },
        { name: "Aarav", room: "Room 304", items: { 5: 1 }, paid: false },
        { name: "Riya", room: "Room 312", items: { 8: 1 }, paid: false },
      ],
    };
  }
  return state.group;
}
views[8] = () => {
  const g = ensureGroup();
  const gb = M.groupBill(g.members, g.offer, true);
  const dishes = gb.shop ? M.menu.filter((d) => d.shop === gb.shop) : M.menu;
  const hostelLabel = placeName(s.hostel);
  return (
    `<section class="card"><h2>Hostel Group Orders &amp; Bill Splitting</h2>` +
    `<p><b>${hostelLabel} shared cart</b> · ${gb.shop ? `Kitchen: <b>${esc(gb.shop)}</b> · ` : ""}Closes in <b>${g.closesIn} mins</b></p>` +
    `<div class="bar">` +
    [5, 10, 15, 20]
      .map((m) =>
        btn("Closes in " + m + "m", "groupClose:" + m, g.closesIn === m ? "on" : ""),
      )
      .join("") +
    btn("Copy WhatsApp invite", "groupInvite", "primary") +
    btn("Clear group", "clearGroup") +
    `</div></section>` +
    `<section class="card"><h3>Wingmates in this cart (${g.members.length})</h3>` +
    (!g.members.length
      ? "<p>No wingmates yet. Add yourself or a roommate below.</p>"
      : g.members
          .map((m, mi) => {
            const entries = Object.entries(m.items || {}).filter(([, q]) => q > 0);
            return (
              `<div class="row wrap" style="padding:8px 0;border-bottom:1px solid #eee">` +
              `<div><b>${esc(m.name)}</b>${m.room ? ` <small>(${esc(m.room)})</small>` : ""}` +
              (entries.length
                ? entries
                    .map(([k, q]) => {
                      const d = M.menu[k];
                      return `<div class="row" style="gap:8px;margin-top:4px"><span>${esc(d.name)} · ₹${d.price} × ${q} = ₹${d.price * q}</span><span class="step">${btn("−", `groupItemMinus:${mi}-${k}`)}${q}${btn("+", `groupItemPlus:${mi}-${k}`, "", q >= 20)}</span></div>`;
                    })
                    .join("")
                : "<br><small>No items yet</small>") +
              `</div><div>${btn(m.paid ? "Paid ✓" : "Mark paid", "groupPaid:" + mi, m.paid ? "on" : "")} ${btn("Remove", "groupRemove:" + mi)}</div></div>`
            );
          })
          .join("")) +
    `<hr><h4>Add roommate / item</h4>` +
    `<div class="row wrap">` +
    `<input id="grpName" placeholder="Friend name (e.g. Kabir)" style="min-width:150px">` +
    `<input id="grpRoom" placeholder="Room (e.g. 308)" style="min-width:110px">` +
    `<select id="grpDish">${dishes.map((d) => `<option value="${d.id}">${esc(d.name)} (${esc(d.shop)} · ₹${d.price})</option>`).join("")}</select>` +
    btn("Add to group cart", "groupAddMember", "primary") +
    `</div></section>` +
    `<section class="card"><h3>Automatic Bill Split</h3>` +
    (!gb.bill.total
      ? "<p>Add at least one item to calculate the split.</p>"
      : `<p><b>Combined savings:</b> ₹${gb.savedVsSolo} saved together vs ordering alone</p>` +
        btn(
          g.offer ? "Remove CAMPUS20" : "Apply CAMPUS20 · ₹20 off food ≥ ₹100",
          "groupOffer",
        ) +
        Object.entries({
          Food: gb.bill.food,
          Packaging: gb.bill.pack,
          Delivery: gb.bill.delivery,
          Platform: gb.bill.fee,
          "GST (sample)": gb.bill.gst,
          Discount: -gb.bill.discount,
          Total: gb.bill.total,
        })
          .map(([k, v]) => `<div class="row">${k}<b>₹${v}</b></div>`)
          .join("") +
        `<hr><h4>Exact share to pay</h4>` +
        gb.shares
          .map(
            (sh) =>
              `<div class="row"><span><b>${esc(sh.name)}</b>${sh.room ? ` (${esc(sh.room)})` : ""}<br><small>Food ₹${sh.food} + Shared fees ₹${sh.feeShare} · Saved ₹${sh.saved}</small></span><b>₹${sh.pay} ${sh.paid ? "✓" : ""}</b></div>`,
          )
          .join("") +
        `<hr>${btn("Place group demo order · ₹" + gb.bill.total, "groupOrder", "primary")}`) +
    `</section>`
  );
};
Object.assign(buttons, {
  toGroup: () => {
    const g = ensureGroup();
    const cartKeys = Object.keys(state.cart);
    if (cartKeys.length) {
      const shop = M.menu[cartKeys[0]].shop;
      const gb = M.groupBill(g.members, g.offer, true);
      if (gb.shop && gb.shop !== shop) {
        g.members = [{ name: "You", room: "Host", items: { ...state.cart }, paid: true }];
      } else {
        const you = g.members.find((m) => m.name === "You");
        if (you) you.items = { ...state.cart };
        else g.members.unshift({ name: "You", room: "Host", items: { ...state.cart }, paid: true });
      }
      g.offer = !!state.offer;
    }
    dialog.close();
    page = 8;
    scrollTo(0, 0);
  },
  groupClose: (m) => {
    ensureGroup().closesIn = +m;
  },
  groupInvite: async () => {
    const g = ensureGroup();
    const gb = M.groupBill(g.members, g.offer, true);
    const msg = `Anyone in ${placeName(s.hostel)} ordering${gb.shop ? " from " + gb.shop : ""}? Join my Swiggy Campus group cart (closes in ${g.closesIn} mins) to split delivery & platform fees!`;
    try {
      await navigator.clipboard.writeText(msg);
      notice("WhatsApp invite copied: " + msg);
    } catch {
      notice(msg);
    }
  },
  groupAddMember: () => {
    const g = ensureGroup();
    const name = ($("#grpName")?.value || "").trim() || "Friend " + (g.members.length + 1);
    const room = ($("#grpRoom")?.value || "").trim();
    const dishId = +$("#grpDish")?.value;
    if (!Number.isFinite(dishId) || !M.menu[dishId]) return;
    const existing = g.members.find(
      (m) => m.name.toLowerCase() === name.toLowerCase() && m.room === room,
    );
    if (existing) {
      existing.items[dishId] = Math.min(20, (existing.items[dishId] || 0) + 1);
    } else {
      g.members.push({ name, room, items: { [dishId]: 1 }, paid: false });
    }
  },
  groupItemPlus: (v) => {
    const [mi, k] = v.split("-").map(Number);
    const m = ensureGroup().members[mi];
    if (m) m.items[k] = Math.min(20, (m.items[k] || 0) + 1);
  },
  groupItemMinus: (v) => {
    const [mi, k] = v.split("-").map(Number);
    const m = ensureGroup().members[mi];
    if (!m) return;
    m.items[k] = (m.items[k] || 0) - 1;
    if (m.items[k] <= 0) delete m.items[k];
  },
  groupRemove: (mi) => {
    ensureGroup().members.splice(+mi, 1);
  },
  groupPaid: (mi) => {
    const m = ensureGroup().members[+mi];
    if (m) m.paid = !m.paid;
  },
  groupOffer: () => {
    const g = ensureGroup();
    g.offer = !g.offer;
  },
  clearGroup: () => {
    state.group = { closesIn: 10, offer: false, members: [] };
  },
  groupOrder: () => {
    const g = ensureGroup();
    const gb = M.groupBill(g.members, g.offer, true);
    if (!gb.bill.total) return;
    const summary = gb.shares.map((sh) => `${sh.name}: ₹${sh.pay}`).join(", ");
    state.orders.unshift({
      id: 1001 + (state.orders[0]?.id - 1000 || 0),
      status: 0,
      items: `Group (${gb.shares.length}) · ${Object.entries(gb.combined).map(([k, n]) => n + " × " + M.menu[k].name).join(", ")}`,
      pickup: `${placeName(s.hostel)} · Split (${summary})`,
      total: gb.bill.total,
    });
    state.orders.length = Math.min(6, state.orders.length);
    state.cart = {};
    show(() => "<h2>Group demo order placed</h2>" + history());
  },
});
views[0] = () => providerView(false);
views[5] = () => providerView(true);
try {
  channel = (await (await fetch("/api/status")).json()).channel;
} catch {}
if (channel) {
  mode = "Live";
  page = channel === "food" ? 0 : 5;
}
if (location.search === "?failed") buttons.connect();
draw();
if (channel)
  await buttons
    .remote(
      channel === "food"
        ? coordinates().latitude != null
          ? "food"
          : "addresses"
        : "dineout",
    )
    .then(draw);
