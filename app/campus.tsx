"use client";
import {
  useEffect,
  useRef,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import {
  CalendarDays,
  MapPinned,
  Wallet,
  Utensils,
  PartyPopper,
  X,
  LoaderCircle,
  ArrowRight,
} from "lucide-react";
import directory from "../lib/hostels.json";
import { money, type Room } from "../lib/model";
import type { Pin } from "../lib/location";
import { readPhoto } from "./photo";
import { readMeals, mealDate } from "../lib/menu-scan";
import PickupMap from "./map";

type API = (op: string, args?: object) => Promise<any>;
type Props = {
  api: API;
  uid: string;
  block: string;
  setBlock: (s: string) => void;
  pin?: Pin;
  setPin: (p: Pin) => void;
  address: string;
  connected: boolean;
  open: (item: any, budget: number) => void;
};
const modes = [
  ["Mess+", "Plan meals", CalendarDays],
  ["GateSync", "Plan pickup", MapPinned],
  ["BudgetLock", "Find dishes", Wallet],
  ["Catering", "Compare quotes", PartyPopper],
  ["Dineout", "Check offers", Utensils],
] as const;
const ist = (time: number) =>
  new Date(time + 19800000).toISOString().slice(0, 16);
const show = (time: number) =>
  new Date(time).toLocaleString("en-IN", {
    timeZone: "Asia/Kolkata",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
const stamp = (date: string) => Date.parse(date + ":00+05:30");
const ref = (row: any) => ({ key: row.key, version: row.version });
const meals = ["Breakfast", "Lunch", "Snacks", "Dinner"];
function useRequest() {
  const [pending, set] = useState(false),
    [error, fail] = useState(""),
    lock = useRef(false);
  async function run(task: () => Promise<void>) {
    if (lock.current) return;
    lock.current = true;
    set(true);
    fail("");
    try {
      await task();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      set(false);
      lock.current = false;
    }
  }
  return { run, pending, error };
}
function Form({
  submit,
  children,
  title,
}: {
  submit: (values: any) => void;
  children: ReactNode;
  title: string;
}) {
  return (
    <form
      onSubmit={(e: FormEvent<HTMLFormElement>) => {
        e.preventDefault();
        submit(Object.fromEntries(new FormData(e.currentTarget)));
      }}
    >
      {children}
      <button className="primary">{title}</button>
    </form>
  );
}
function Input({
  label,
  name,
  type = "text",
  min = 1,
  initial,
  max,
}: {
  label: string;
  name: string;
  type?: string;
  min?: number;
  initial?: string | number;
  max?: number;
}) {
  return (
    <label>
      {label}
      <input
        required
        name={name}
        type={type}
        defaultValue={initial}
        min={type === "number" ? min : undefined}
        max={max}
        maxLength={100}
      />
    </label>
  );
}
function Toggle({
  name,
  children,
  checked,
}: {
  name: string;
  children: ReactNode;
  checked?: boolean;
}) {
  return (
    <label className="confirm">
      <input name={name} type="checkbox" defaultChecked={checked} />
      {children}
    </label>
  );
}
function Busy({ state }: { state: ReturnType<typeof useRequest> }) {
  return state.pending ? (
    <p role="status">
      <LoaderCircle className="spin" size={16} /> Working…
    </p>
  ) : state.error ? (
    <p className="error" role="alert">
      {state.error}
    </p>
  ) : null;
}

export default function Campus(props: Props) {
  const [active, select] = useState(-1),
    panel = useRef<HTMLElement>(null);
  useEffect(() => {
    if (active >= 0) panel.current?.scrollIntoView({ block: "start" });
  }, [active]);
  return (
    <section className="campus-tools" ref={panel}>
      <nav aria-label="Campus tools">
        {modes.map(([title, sub, Icon], i) => (
          <button
            key={title}
            aria-pressed={active === i}
            onClick={() => select(active === i ? -1 : i)}
          >
            <Icon size={22} />
            <span>
              <b>{title}</b>
              <small>{sub}</small>
            </span>
          </button>
        ))}
      </nav>
      {active >= 0 && (
        <div className="tool-body" key={active}>
          <div className="row">
            <h2>{modes[active][0]}</h2>
            <button aria-label="Close campus tools" onClick={() => select(-1)}>
              <X size={18} />
            </button>
          </div>
          {active < 2 ? (
            <MealsAndGates {...props} gate={active === 1} />
          ) : active === 2 ? (
            <Discovery key={props.address + props.connected} {...props} />
          ) : active === 3 ? (
            <Events api={props.api} />
          ) : (
            <Dining {...props} />
          )}
        </div>
      )}
    </section>
  );
}
function MealsAndGates(p: Props & { gate: boolean }) {
  const [date, when] = useState(ist(Date.now()).slice(0, 10)),
    [meal, period] = useState("Lunch"),
    [info, load] = useState<any>(),
    [text, edit] = useState(""),
    [raw, result] = useState(""),
    [device, local] = useState(true),
    [stage, progress] = useState(""),
    [confidence, score] = useState<number>(),
    [eta, setEta] = useState(0),
    [dish, suggest] = useState(""),
    [areas, setAreas] = useState<any[]>(),
    [draft, setDraft] = useState(p.block);
  const request = useRequest(),
    { run, pending } = request;
  const context = { block: p.block, date, meal };
  const call = (action: string, args: object = {}) =>
    p.api("campus", { ...context, action, ...args });
  const refresh = async () => load(await call(p.gate ? "slots" : "meals"));
  function save(action: string, args: object) {
    void run(async () => {
      await call(action, args);
      await refresh();
      if (action === "menu") edit("");
    });
  }
  useEffect(() => {
    load(undefined);
    suggest("");
    setAreas(undefined);
    if (p.block && date) void run(refresh);
  }, [p.block, date, meal]);
  const segments = readMeals(raw);
  const menus = info?.menus || [];
  const current = menus[0]?.menu || "";
  const sides = /rice|roti|chapati|paratha/i.test(current)
    ? "dal"
    : /idli|dosa/i.test(current)
      ? "sambar"
      : "curd";
  const replacements = /rice|pulao/i.test(current) ? "roll" : "rice bowl";
  return (
    <>
      <Busy state={request} />
      <fieldset disabled={pending}>
        <div className="tool-line">
          <label>
            Hostel block
            <input
              list="blocks"
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              placeholder="Enter your block"
              maxLength={60}
            />
          </label>
          <datalist id="blocks">
            {directory.places.map((h) => (
              <option key={h.name} value={h.name} />
            ))}
          </datalist>
          {!p.gate && (
            <>
              <label>
                Meal date
                <input
                  type="date"
                  value={date}
                  onChange={(e) => when(e.target.value)}
                />
              </label>
              <label>
                Meal
                <select value={meal} onChange={(e) => period(e.target.value)}>
                  {meals.map((m) => (
                    <option key={m}>{m}</option>
                  ))}
                </select>
              </label>
            </>
          )}
          <button
            className="primary"
            disabled={draft.trim().length < 2 || !date}
            onClick={() =>
              draft.trim() === p.block ? run(refresh) : p.setBlock(draft.trim())
            }
          >
            {p.block === draft.trim() ? "Refresh" : "Use block"}
          </button>
        </div>
        {p.block !== draft.trim() || !p.block ? (
          <p>Select or enter your hostel and confirm the block.</p>
        ) : (
          info &&
          (!p.gate ? (
            <div className="tool-grid">
              <div>
                <h3>
                  {meal} at {p.block}
                </h3>
                {!menus.length && (
                  <p>
                    No reviewed menu yet. Add your own dishes or scan the mess
                    notice.
                  </p>
                )}
                {menus.map((m: any, i: number) => (
                  <details key={m.key} open={i === 0}>
                    <summary>
                      {i ? "Earlier entry · " : ""}
                      {m.approved
                        ? "Reviewed"
                        : m.shared
                          ? "Awaiting review"
                          : "Private"}
                    </summary>
                    <p>{m.menu}</p>
                    {m.mine && (
                      <button onClick={() => save("withdraw", ref(m))}>
                        Withdraw
                      </button>
                    )}
                    {info.reviewer && !m.approved && m.shared && (
                      <button onClick={() => save("approve", ref(m))}>
                        Approve menu
                      </button>
                    )}
                  </details>
                ))}
                <details open={!!raw || !!text || !!stage || undefined}>
                  <summary>Add or scan a menu</summary>
                  <div className="photo-reader">
                    <label>
                      Scan menu with
                      <select
                        value={device ? "device" : "server"}
                        onChange={(e) => local(e.target.value === "device")}
                      >
                        <option value="device">This device · English</option>
                        <option value="server">Campus server · English</option>
                      </select>
                    </label>
                    <small>
                      {device
                        ? "The photo stays on your device. The first scan downloads the reader."
                        : "Selecting a photo sends a resized copy to the Campus server for processing."}
                    </small>
                    <label>
                      Menu photo
                      <input
                        type="file"
                        accept="image/png,image/webp,image/jpeg"
                        onChange={(e) => {
                          const file = e.target.files?.[0];
                          e.target.value = "";
                          if (!file) return;
                          void run(async () => {
                            progress(
                              device
                                ? "Loading menu reader…"
                                : "Scanning on server…",
                            );
                            score(undefined);
                            result("");
                            try {
                              const data = await readPhoto(
                                file,
                                device,
                                progress,
                                (image) => p.api("scan", { image }),
                              );
                              if (!data.text.trim())
                                throw Error(
                                  "No text detected. Crop the photo to the menu or enter dishes manually.",
                                );
                              result(data.text);
                              score(data.confidence);
                              if (
                                !text.trim() &&
                                !readMeals(data.text).length &&
                                data.text.length <= 600
                              )
                                edit(data.text);
                            } finally {
                              progress("");
                            }
                          });
                        }}
                      />
                    </label>
                    {stage && <p role="status">{stage}</p>}
                    {confidence != null && (
                      <>
                        <small role="status">
                          OCR confidence {confidence}%.{" "}
                          {confidence < 70 ? "Low confidence. " : ""}Check
                          dishes and dates before saving.
                        </small>
                        <details open={!segments.length}>
                          <summary>Extracted text</summary>
                          <pre>{raw}</pre>
                          {raw.length <= 600 ? (
                            <button type="button" onClick={() => edit(raw)}>
                              Use full text
                            </button>
                          ) : (
                            <small>
                              Copy one meal at a time, up to 600 characters.
                            </small>
                          )}
                        </details>
                        {!!segments.length && (
                          <>
                            <p>
                              Choose a meal from the selected week to replace
                              your draft.
                            </p>
                            {segments.map((s, i) => {
                              const target = mealDate(date, s.day);
                              return (
                                <button
                                  className="scan-choice"
                                  key={i}
                                  onClick={() => {
                                    edit(s.menu);
                                    period(s.meal);
                                    when(target);
                                  }}
                                >
                                  <b>
                                    {s.day} · {s.meal} · {target}
                                  </b>
                                  <span>{s.menu}</span>
                                </button>
                              );
                            })}
                          </>
                        )}
                        <button
                          onClick={() => {
                            result("");
                            score(undefined);
                          }}
                        >
                          Dismiss scan
                        </button>
                      </>
                    )}
                  </div>
                  <Form
                    title="Save meal"
                    submit={(v) =>
                      text.length <= 600 &&
                      save("menu", { menu: text, shared: !!v.shared })
                    }
                  >
                    <label>
                      Review dishes for {date} · {meal}
                      <textarea
                        value={text}
                        maxLength={600}
                        onChange={(e) => edit(e.target.value)}
                        required
                      />
                    </label>
                    <small>
                      {text.length} / 600 characters
                      {text.length > 600
                        ? " · Shorten this meal before saving."
                        : ""}
                    </small>
                    <Toggle name="shared">
                      Submit for block review and sharing
                    </Toggle>
                  </Form>
                </details>
                <Form
                  title="Record meal"
                  submit={(v) =>
                    save("feedback", { choice: v.choice, shared: !!v.shared })
                  }
                >
                  <label>
                    What did you eat?
                    <select
                      key={info.choice}
                      name="choice"
                      defaultValue={info.choice || "Mess"}
                    >
                      {["Mess", "Side", "Replacement"].map((x) => (
                        <option key={x}>{x}</option>
                      ))}
                    </select>
                  </label>
                  <Toggle
                    name="shared"
                    key={String(info.shared)}
                    checked={info.shared}
                  >
                    Include my choice in anonymous totals
                  </Toggle>
                  <small>
                    {info.choice
                      ? "Recorded · " + info.choice
                      : "Only report a meal you’ve had."}
                  </small>
                </Form>
              </div>
              <div>
                <h3>Fill the gap</h3>
                <p>
                  Keep the mess meal and add a side, or find a different main.
                </p>
                <div className="tool-line">
                  <button onClick={() => suggest(sides)}>Add a side</button>
                  <button onClick={() => suggest(replacements)}>
                    Replace meal
                  </button>
                </div>
                {dish && (
                  <Discovery
                    {...p}
                    key={dish + p.address + p.connected}
                    initial={dish}
                  />
                )}
                <h3>Demand outlook</h3>
                {!!info.personal?.sample && (
                  <p>
                    You bought outside food for {info.personal.outside} of{" "}
                    {info.personal.sample} previous meals on this weekday in
                    this slot.
                  </p>
                )}
                <button
                  onClick={() =>
                    run(async () => setAreas(await call("density")))
                  }
                >
                  Map participation
                </button>
                {areas &&
                  (areas.length ? (
                    <PickupMap
                      key={JSON.stringify(areas)}
                      readonly
                      areas={areas}
                    />
                  ) : (
                    <p>
                      No mapped areas with five opted-in contributors for this
                      meal yet.
                    </p>
                  ))}
                <p>
                  {info.signals
                    ? info.signals.outside +
                      " of " +
                      info.signals.sample +
                      " contributors bought outside food."
                    : "Totals appear after five opted-in responses."}
                </p>
                {info.observed && (
                  <p>Observed orders · {info.observed.total}</p>
                )}
                {info.forecast ? (
                  <p>
                    Estimated orders · <b>{info.forecast.expected}</b>
                    <small>
                      Average of the last four matching weekdays and meal
                      windows. {info.forecast.weeks} observations.{" "}
                      {info.forecast.mae == null
                        ? "Backtest pending."
                        : "Mean absolute error: " +
                          info.forecast.mae +
                          " orders."}
                    </small>
                  </p>
                ) : (
                  <small>
                    Four previous reviewed counts for this weekday and meal are
                    needed for a forecast.
                  </small>
                )}
                {info.reviewer && (
                  <Form
                    title="Record count"
                    submit={(v) =>
                      save("count", { total: +v.total, source: v.source })
                    }
                  >
                    <Input
                      name="total"
                      label="Observed orders"
                      type="number"
                      min={0}
                    />
                    <Input name="source" label="Observation source" />
                  </Form>
                )}
              </div>
            </div>
          ) : (
            <>
              <label>
                Delivery ETA in minutes
                <input
                  type="number"
                  min={0}
                  max={240}
                  value={eta}
                  onChange={(e) => setEta(+e.target.value)}
                />
              </label>
              <small>
                Times in India. Includes a five-minute walking buffer. A campus
                pickup code is separate from Swiggy’s delivery OTP.
              </small>
              {!info.slots.length && (
                <p>
                  No reviewed slots at {p.block}. Choose a meetup pin for an
                  ordinary hostel cart instead.
                </p>
              )}
              <div className="tool-grid">
                {[...info.slots]
                  .sort((a, c) => a.walk - c.walk)
                  .map((s: any) => {
                    const feasible =
                      Date.now() + Math.max(s.walk + 5, eta) * 60000 <= s.end &&
                      s.end + s.walk * 60000 <= s.curfew;
                    return (
                      <article key={s.key}>
                        <h3>{s.gate}</h3>
                        <b>
                          {show(s.start)} – {show(s.end)}
                        </b>
                        <p>{s.route}</p>
                        <small>
                          {s.walk} min walk · Curfew {show(s.curfew)} · {s.used}
                          /{s.capacity} reserved
                        </small>
                        <button onClick={() => p.setPin(s.pin)}>
                          Use meetup pin
                        </button>
                        {s.closed ? (
                          <p>Closed</p>
                        ) : s.code ? (
                          <>
                            <p>
                              {s.collected
                                ? "Collected"
                                : "Pickup code · " + s.code}
                            </p>
                            {!s.collected && (
                              <button onClick={() => save("release", ref(s))}>
                                Release slot
                              </button>
                            )}
                          </>
                        ) : (
                          <button
                            className="primary"
                            disabled={!feasible || s.used >= s.capacity}
                            onClick={() => save("reserve", { ...ref(s), eta })}
                          >
                            {!feasible
                              ? "Too late"
                              : s.used >= s.capacity
                                ? "Full"
                                : "Reserve pickup"}
                          </button>
                        )}
                        {info.reviewer && !s.closed && (
                          <>
                            <Form
                              title="Check handoff"
                              submit={(v) =>
                                save("handoff", { ...ref(s), code: v.code })
                              }
                            >
                              <Input name="code" label="Student pickup code" />
                            </Form>
                            <button onClick={() => save("closeSlot", ref(s))}>
                              Close slot
                            </button>
                          </>
                        )}
                      </article>
                    );
                  })}
              </div>
              <details>
                <summary>Set a shared pickup point</summary>
                <PickupMap initial={p.pin} hostel={p.block} onSave={p.setPin} />
              </details>
              {info.reviewer && (
                <details>
                  <summary>Publish reviewed slot</summary>
                  {p.pin ? (
                    <Form
                      title="Publish slot"
                      submit={(v) =>
                        save("slot", {
                          ...v,
                          pin: p.pin,
                          walk: +v.walk,
                          capacity: +v.capacity,
                          start: stamp(v.start),
                          end: stamp(v.end),
                          curfew: stamp(v.curfew),
                        })
                      }
                    >
                      <Input label="Gate name" name="gate" />
                      <Input label="Reviewed walking directions" name="route" />
                      <Input label="Walk minutes" name="walk" type="number" />
                      <Input label="Capacity" name="capacity" type="number" />
                      {["start", "end", "curfew"].map((x) => (
                        <Input
                          key={x}
                          name={x}
                          type="datetime-local"
                          label={x + " · IST"}
                        />
                      ))}
                    </Form>
                  ) : (
                    <p>Set a pickup point first.</p>
                  )}
                </details>
              )}
            </>
          ))
        )}
      </fieldset>
    </>
  );
}

function Discovery(p: Props & { initial?: string }) {
  const [term, setTerm] = useState(p.initial || ""),
    [budget, limit] = useState(
      () => localStorage.getItem("budget-" + p.uid) || "",
    ),
    [veg, green] = useState(false),
    [items, set] = useState<any[]>(),
    [next, page] = useState<number | null>(null);
  const req = useRequest();
  const search = (more = false) =>
    req.run(async () => {
      const r = await p.api("dishes", {
        query: term.trim(),
        addressId: p.address,
        veg,
        offset: more ? next : 0,
      });
      set(more ? [...(items || []), ...r.items] : r.items);
      page(r.next ?? null);
    });
  const choices = items
    ?.filter((x) => (!veg || x.veg) && (!budget || x.price <= +budget * 100))
    .sort((a, c) => a.price - c.price);
  return (
    <>
      <Busy state={req} />
      <fieldset disabled={req.pending}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void search();
          }}
        >
          <div className="tool-line">
            <label>
              Find a dish
              <input
                required
                value={term}
                onChange={(e) => {
                  setTerm(e.target.value);
                  set(undefined);
                  page(null);
                }}
              />
            </label>
            <label>
              Budget · ₹
              <input
                type="number"
                min={1}
                max={1000}
                value={budget}
                onChange={(e) => {
                  limit(e.target.value);
                  localStorage.setItem("budget-" + p.uid, e.target.value);
                }}
              />
            </label>
            <label className="confirm">
              <input
                type="checkbox"
                checked={veg}
                onChange={(e) => {
                  green(e.target.checked);
                  set(undefined);
                  page(null);
                }}
              />
              Vegetarian
            </label>
            <button className="primary" disabled={!p.connected || !p.address}>
              Find dishes
            </button>
          </div>
        </form>
        <small>
          {p.connected && p.address
            ? "Live menu prices before fees. Your ceiling applies to the final verified bill."
            : "Connect Swiggy and select a delivery address to see live prices."}
        </small>
        {choices?.length === 0 && (
          <p>No available standard dishes match the current filters.</p>
        )}
        <div className="tool-grid">
          {choices?.map((x, i) => (
            <button
              className="tool-dish"
              key={i}
              onClick={() => p.open(x, Number(budget))}
            >
              <span>
                <strong>{x.name}</strong>
                <small>
                  {x.kitchen} · {money(x.price)}
                </small>
              </span>
              <ArrowRight size={18} />
            </button>
          ))}
        </div>
        {next != null && (
          <button onClick={() => search(true)}>More dishes</button>
        )}
      </fieldset>
    </>
  );
}

function exportQuotes(e: any) {
  const rows = [
    [
      "Kitchen",
      "Price INR",
      "Capacity",
      "Arrival IST",
      "Requirements met",
      "Terms",
      "Eligible",
    ],
    ...e.quotes.map((q: any) => [
      q.supplier,
      q.price,
      q.capacity,
      show(q.arrival),
      q.meets,
      q.terms,
      q.eligible,
    ]),
  ];
  const csv = rows
    .map((r) =>
      r
        .map(
          (v: unknown) =>
            '"' +
            String(v)
              .replace(/^\s*[=+@-]/, "'$&")
              .replaceAll('"', '""') +
            '"',
        )
        .join(","),
    )
    .join("\r\n");
  const link = document.createElement("a");
  link.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
  link.download = "catering-quotes.csv";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
}
function Events({ api }: { api: API }) {
  const [events, set] = useState<any[]>([]),
    req = useRequest();
  const refresh = async () => set(await api("campus", { action: "events" }));
  useEffect(() => {
    void req.run(refresh);
  }, []);
  const save = (action: string, args: any) =>
    req.run(async () => {
      await api("campus", { action, ...args });
      await refresh();
    });
  return (
    <>
      <Busy state={req} />
      <fieldset disabled={req.pending}>
        <p>
          Compare quotes you received from kitchens. Selecting one saves your
          plan. Confirm the booking directly with the kitchen.
        </p>
        <details open={!events.length}>
          <summary>Plan an event</summary>
          <Form
            title="Save event"
            submit={(v) =>
              save("event", {
                ...v,
                deadline: stamp(v.deadline),
                veg: +v.veg,
                nonveg: +v.nonveg,
                budget: +v.budget,
              })
            }
          >
            <div className="tool-grid">
              <Input label="Event" name="title" />
              <Input label="Venue" name="venue" />
              <Input
                label="Vegetarian meals"
                name="veg"
                type="number"
                min={0}
              />
              <Input
                label="Non-veg meals"
                name="nonveg"
                type="number"
                min={0}
              />
              <Input label="Total budget · ₹" name="budget" type="number" />
              <Input
                label="Delivery deadline · IST"
                name="deadline"
                type="datetime-local"
              />
            </div>
            <Input label="Dietary and serving requirements" name="needs" />
          </Form>
        </details>
        {events.map((e) => (
          <article key={e.key}>
            <div className="row">
              <h3>{e.title}</h3>
              <b>{e.phase}</b>
            </div>
            <p>
              {e.venue} · {show(e.deadline)} · ₹{e.budget}
            </p>
            <small>
              {e.veg} veg · {e.nonveg} non-veg · {e.needs}
            </small>
            {e.phase === "Collecting" && (
              <details>
                <summary>Add a kitchen quote</summary>
                <Form
                  title="Compare quote"
                  submit={(v) =>
                    save("quote", {
                      ...ref(e),
                      ...v,
                      capacity: +v.capacity,
                      arrival: stamp(v.arrival),
                      price: +v.price,
                      meets: !!v.meets,
                    })
                  }
                >
                  <Input label="Kitchen" name="supplier" />
                  <Input
                    label="All-inclusive quote · ₹"
                    name="price"
                    type="number"
                  />
                  <Input
                    label="Meals available"
                    name="capacity"
                    type="number"
                  />
                  <Input
                    label="Promised arrival · IST"
                    name="arrival"
                    type="datetime-local"
                  />
                  <Input label="Terms and source" name="terms" />
                  <Toggle name="meets">
                    Kitchen confirmed dietary and serving needs
                  </Toggle>
                </Form>
              </details>
            )}
            <div className="tool-grid">
              {e.quotes.map((q: any) => (
                <div key={q.id}>
                  <h4>
                    {q.supplier} · ₹{q.price}
                  </h4>
                  <small>
                    ₹{(q.price / (e.veg + e.nonveg)).toFixed(2)} per meal ·{" "}
                    {q.capacity} meals · {show(q.arrival)}
                  </small>
                  <p>{q.terms}</p>
                  {e.selected === q.id ? (
                    <b>Selected</b>
                  ) : !q.eligible ? (
                    <small>
                      {[
                        q.capacity < e.veg + e.nonveg && "Insufficient meals",
                        q.price > e.budget && "Over budget",
                        q.arrival > e.deadline && "Late arrival",
                        !q.meets && "Requirements unconfirmed",
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  ) : (
                    ["Collecting", "Selected"].includes(e.phase) && (
                      <button
                        disabled={q.arrival <= Date.now()}
                        onClick={() =>
                          save("select", { ...ref(e), choice: q.id })
                        }
                      >
                        {e.selected ? "Switch to backup" : "Select quote"}
                      </button>
                    )
                  )}
                </div>
              ))}
            </div>
            {e.quotes.length > 0 && (
              <button onClick={() => exportQuotes(e)}>Export CSV</button>
            )}
            {e.phase === "Selected" && (
              <button
                className="primary"
                onClick={() => save("delivered", { ...ref(e), received: true })}
              >
                I received the food
              </button>
            )}
            {e.phase === "Received" && (
              <Form
                title="Save rating"
                submit={(v) =>
                  save("rating", {
                    ...ref(e),
                    quality: +v.quality,
                    timing: +v.timing,
                    value: +v.value,
                  })
                }
              >
                {["quality", "timing", "value"].map((x) => (
                  <Input
                    key={x}
                    name={x}
                    label={x + " · 1 to 5"}
                    type="number"
                    max={5}
                  />
                ))}
              </Form>
            )}
            {e.rating && (
              <p>
                Quality {e.rating.quality}/5 · Timing {e.rating.timing}/5 ·
                Value {e.rating.value}/5
              </p>
            )}
            {["Collecting", "Selected"].includes(e.phase) && (
              <details>
                <summary>Cancel plan</summary>
                <button onClick={() => save("cancelEvent", ref(e))}>
                  Confirm cancellation in Campus
                </button>
              </details>
            )}
          </article>
        ))}
      </fieldset>
    </>
  );
}

function Dining(p: Props) {
  const req = useRequest(),
    [results, set] = useState<any[]>(),
    [visits, history] = useState<any[]>([]),
    [query, term] = useState("");
  const refresh = async () =>
    history(await p.api("campus", { action: "visits" }));
  useEffect(() => {
    void req.run(refresh);
  }, []);
  useEffect(() => set(undefined), [p.pin]);
  return (
    <>
      <Busy state={req} />
      <fieldset disabled={req.pending}>
        <p>
          Look up live offers near a map pin. Ask the venue to confirm the terms
          before you dine. Visit outcomes are your own reports.
        </p>
        <details open={!p.pin}>
          <summary>
            {p.pin ? "Change search point" : "Choose a Dineout location"}
          </summary>
          <PickupMap initial={p.pin} onSave={p.setPin} />
        </details>
        {!p.connected && (
          <small>
            Connect Swiggy first. Dineout availability depends on your account.
          </small>
        )}
        <form
          className="tool-line"
          onSubmit={(e) => {
            e.preventDefault();
            void req.run(async () => {
              set(undefined);
              set(
                await p.api("campus", { action: "dining", pin: p.pin, query }),
              );
            });
          }}
        >
          <label>
            Restaurant or cuisine
            <input
              value={query}
              onChange={(e) => {
                term(e.target.value);
                set(undefined);
              }}
              required
            />
          </label>
          <button className="primary" disabled={!p.connected || !p.pin}>
            Find dining offers
          </button>
        </form>
        {results?.length === 0 && <p>No restaurants found here.</p>}
        <div className="tool-grid">
          {results?.map((r) => (
            <article key={r.venueId}>
              <h3>{r.name}</h3>
              <small>
                {r.area} · {r.cost}
              </small>
              {!r.offers.length && <p>No published offers.</p>}
              {r.offers.map((o: any) => (
                <details key={o.signature}>
                  <summary>{o.terms}</summary>
                  <Form
                    title="Recheck terms and log visit"
                    submit={(v) =>
                      req.run(async () => {
                        await p.api("campus", {
                          action: "visit",
                          pin: p.pin,
                          query,
                          signature: o.signature,
                          guests: +v.guests,
                          spend: +v.spend,
                          outcome: v.outcome,
                        });
                        await refresh();
                      })
                    }
                  >
                    <Input label="Party size" name="guests" type="number" />
                    <Input label="Total spend · ₹" name="spend" type="number" />
                    <label>
                      What happened?
                      <select name="outcome" required defaultValue="">
                        <option value="">Choose outcome</option>
                        <option>Honoured</option>
                        <option>Declined</option>
                        <option>Not used</option>
                      </select>
                    </label>
                  </Form>
                </details>
              ))}
            </article>
          ))}
        </div>
        {visits.map((v) => (
          <p key={v.key}>
            {v.date} · {v.name} · ₹{v.spend} · {v.outcome}
            <small>{v.terms}</small>
          </p>
        ))}
      </fieldset>
    </>
  );
}

export function CartBudget({
  api,
  room,
  busy,
  action,
}: {
  api: API;
  room: Room;
  busy: boolean;
  action: (op: string, args: object) => void;
}) {
  const [grams, set] = useState(""),
    [offers, list] = useState<any[]>(),
    request = useRequest();
  const bill = room.bill;
  const cheap = room.menu
    .filter((x) => x.available && !room.lines.some((l) => l.id === x.id))
    .sort((a, b) => a.price - b.price)
    .slice(0, 3);
  return (
    <details className="cart-budget">
      <summary>BudgetLock · spending & offers</summary>
      <Busy state={request} />
      <fieldset disabled={busy || request.pending}>
        <Form
          title="Update ceiling"
          submit={(v) => action("budget", { limit: +v.limit * 100 })}
        >
          <Input
            name="limit"
            label="Room limit in ₹ · 0 removes it"
            type="number"
            min={0}
            max={1000}
            initial={room.limit / 100}
          />
        </Form>
        {bill && (
          <>
            <label>
              Protein in whole cart · grams from labels
              <input
                type="number"
                min="0"
                value={grams}
                onChange={(e) => set(e.target.value)}
              />
            </label>
            {+grams > 0 && (
              <p>
                {((+grams * 10000) / bill.total).toFixed(1)} g per ₹100
                including fees
              </p>
            )}
            <button
              onClick={() =>
                request.run(async () => list(await api("coupons")))
              }
            >
              Check live coupons
            </button>
            {offers?.length === 0 && (
              <small>No applicable codes returned.</small>
            )}
            {offers?.map((c) => (
              <details key={c.code}>
                <summary>
                  {c.code} · {c.title}
                </summary>
                {c.terms.map((t: string, i: number) => (
                  <small key={i}>{t}</small>
                ))}
                <button
                  onClick={() =>
                    action("coupon", { couponCode: c.code, confirm: true })
                  }
                >
                  Apply to Swiggy cart and reprice
                </button>
              </details>
            ))}
          </>
        )}
        {cheap.length > 0 && (
          <>
            <h4>Lowest menu prices before fees</h4>
            {cheap.map((d) => (
              <small key={d.id}>
                {d.name} · {money(d.price)}
              </small>
            ))}
          </>
        )}
      </fieldset>
    </details>
  );
}
