"use client";
import { useEffect, useState, useRef, type FormEvent } from "react";
import { createClient, type Session } from "@supabase/supabase-js";
import {
  Utensils,
  ArrowRight,
  ArrowLeft,
  Users,
  Clock3,
  ShoppingBag,
  MapPin,
  LogOut,
  Search,
  Plus,
  Minus,
  Copy,
  LoaderCircle,
  X,
  Star,
  ReceiptText,
  Wallet,
  CheckCircle2,
  Link2,
} from "lucide-react";
import { money, type Room } from "../lib/model";
import Bowl from "./art";
const supa = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
);
const modes = ["Sign in", "Create account", "Reset password", "Save password"];
function Logo() {
  return (
    <div className="brand">
      <i>
        <Utensils />
      </i>
      Swiggy <em>Campus</em>
    </div>
  );
}
function Loading() {
  return (
    <div role="status" aria-label="Loading" className="loading">
      <span />
      <span />
      <span />
    </div>
  );
}
function Submit({
  busy,
  children,
}: {
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <button className="primary" disabled={busy}>
      {busy ? <LoaderCircle className="spin" /> : children}
    </button>
  );
}
function Sheet({
  close,
  title,
  children,
}: {
  close: () => void;
  title: string;
  children: React.ReactNode;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    ref.current?.showModal();
  }, []);
  return (
    <dialog ref={ref} aria-label={title} onCancel={close}>
      <div className="row">
        <h2>{title}</h2>
        <button aria-label="Close" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
function Photo({ src }: { src?: string }) {
  const [bad, set] = useState(false);
  return src && !bad && /^https:\/\/(?:[\w-]+\.)*swiggy\.com\//.test(src) ? (
    <img alt="" src={src} onError={() => set(true)} />
  ) : (
    <div className="photo">
      <Utensils />
    </div>
  );
}
type Kitchen = {
  id: string;
  name: string;
  avgRating?: number;
  deliveryTimeRange?: string;
  deliveryTimeMinutes?: number;
  distanceKm?: number;
  cuisines: string[];
  imageUrl?: string;
  areaName?: string;
};
type Address = { id: string; address: string; tag?: string };
type Recent = Pick<Room, "label" | "kitchen" | "id" | "phase" | "closes"> & {
  count: number;
};
export default function Home() {
  const [user, setUser] = useState<Session | null>(),
    [mode, M] = useState(0),
    [notice, N] = useState(""),
    [busy, B] = useState(false),
    [error, E] = useState("");
  const [connected, C] = useState(false),
    [addresses, A] = useState<Address[]>([]),
    [address, D] = useState(""),
    [rooms, R] = useState<Recent[]>([]),
    [room, V] = useState<Room>(),
    [sheet, S] = useState(""),
    [invite, I] = useState(""),
    [nick, H] = useState("");
  const [query, Q] = useState(""),
    [results, K] = useState<Kitchen[]>(),
    [kitchen, J] = useState<Kitchen>(),
    [offset, O] = useState<number | null>(null),
    [filter, F] = useState(""),
    [veg, G] = useState(false),
    [now, T] = useState(Date.now()),
    [historyError, HE] = useState(""),
    [offline, P] = useState(false);
  const uid = user?.user.id || "";
  useEffect(() => {
    if (error && !sheet)
      document
        .querySelector("[role=alert]")
        ?.scrollIntoView({ block: "nearest" });
  }, [error, sheet]);
  useEffect(() => {
    const url = new URL(location.href);
    if (url.hash.includes("error_description"))
      E("This email link is invalid or expired. Request a fresh link.");
    if (url.searchParams.get("swiggy") === "failed")
      E("Swiggy sign-in was cancelled or expired. Try connecting again.");
    if (url.searchParams.has("reset")) M(3);
    if (url.searchParams.has("invite")) {
      sessionStorage.invite = url.searchParams.get("invite");
      history.replaceState(null, "", "/");
    }
    if (url.searchParams.has("swiggy")) history.replaceState(null, "", "/");
    const { data } = supa.auth.onAuthStateChange((event, s) => {
      if (event === "PASSWORD_RECOVERY") M(3);
      setUser(s);
      if (!s) {
        I("");
        J(undefined);
        Q("");
        V(undefined);
        C(false);
        R([]);
        A([]);
        D("");
        K(undefined);
        S("");
      }
    });
    const timer = setInterval(() => T(Date.now()), 1000);
    return () => {
      data.subscription.unsubscribe();
      clearInterval(timer);
    };
  }, []);
  useEffect(() => {
    if (!notice) return;
    const t = setTimeout(() => N(""), 4500);
    return () => clearTimeout(t);
  }, [notice]);
  async function task(fn: () => Promise<void>) {
    if (busy) return;
    B(true);
    E("");
    try {
      await fn();
    } catch (e) {
      E(e instanceof Error ? e.message : "Please try again.");
    } finally {
      B(false);
    }
  }
  async function api(op: string, args: object = {}) {
    const token = (await supa.auth.getSession()).data.session?.access_token;
    const r = await fetch("/api/campus", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        op,
        id: room?.id,
        revision: room?.revision,
        ...args,
      }),
    });
    const d = await r.json();
    if (!r.ok) {
      if (d.error?.includes("Reconnect Swiggy")) {
        C(false);
        A([]);
        K(undefined);
      }
      throw Error(d.error);
    }
    return d;
  }
  async function historyList() {
    try {
      R(await api("list"));
      HE("");
    } catch (e) {
      HE((e as Error).message);
    }
  }
  async function init() {
    const c = await api("status");
    C(c.connected);
    if (c.connected) {
      const a = await api("addresses");
      A(a);
      D(a[0]?.id || "");
    }
  }
  useEffect(() => {
    if (!uid || mode === 3) return;
    H(user?.user.email?.split("@")[0].slice(0, 38) || "");
    if (sessionStorage.invite) {
      I(sessionStorage.invite);
      S("Join a cart");
      delete sessionStorage.invite;
    }
    void historyList();
    void task(init);
  }, [uid, mode]);
  function enter(r: Room) {
    V(r);
    S("");
    F("");
    G(false);
    P(false);
  }
  useEffect(() => {
    if (!room || busy) return;
    let active = true;
    const poll = setInterval(async () => {
      if (document.hidden) return;
      try {
        const r = await api("room");
        if (active) {
          P(false);
          V((old) =>
            old && old.id === r.id && r.revision >= old.revision ? r : old,
          );
        }
      } catch {
        if (active) P(true);
      }
    }, 5000);
    return () => {
      active = false;
      clearInterval(poll);
    };
  }, [room?.id, busy]);
  function auth(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const f = new FormData(e.currentTarget),
      email = String(f.get("email")).trim(),
      password = String(f.get("password"));
    void task(async () => {
      const a = supa.auth;
      if (mode === 3) {
        const r = await a.updateUser({ password });
        if (r.error) throw r.error;
        history.replaceState(null, "", "/");
        M(0);
        N("Password saved.");
        return;
      }
      if (mode === 2) {
        const r = await a.resetPasswordForEmail(email, {
          redirectTo: location.origin + "/?reset=1",
        });
        if (r.error) throw r.error;
        M(0);
        N("Check your inbox for the password reset link.");
        return;
      }
      const r =
        mode === 1
          ? await a.signUp({
              email,
              password,
              options: { emailRedirectTo: location.origin },
            })
          : await a.signInWithPassword({ email, password });
      if (r.error) throw r.error;
      if (!r.data.session) {
        M(0);
        N("Check your email to verify your account.");
      }
    });
  }
  function search(more = false) {
    void task(async () => {
      const r = await api("search", {
        query,
        addressId: address,
        offset: more ? offset : 0,
      });
      K(more ? [...(results || []), ...r.results] : r.results);
      O(r.next);
    });
  }
  function action(op: string, args: object = {}) {
    void task(async () => {
      try {
        const r = await api(op, args);
        V(r);
        S("");
        P(false);
      } catch (e) {
        if (room)
          try {
            V(await api("room"));
          } catch {
            P(true);
          }
        throw e;
      }
    });
  }
  const msg = error ? (
    <div role="alert" className="error">
      {error}
      <button aria-label="Dismiss" onClick={() => E("")}>
        <X size={18} />
      </button>
    </div>
  ) : null;
  const feedback = (
    <>
      {!sheet && msg}
      {notice && (
        <div className="toast" role="status">
          {notice}
        </div>
      )}
    </>
  );
  if (user === undefined)
    return (
      <main>
        <Logo />
        <Loading />
      </main>
    );
  if (!user || mode === 3)
    return (
      <main className="auth">
        <Logo />
        <div className="split">
          <section className="hero">
            <div className="tag">
              <Users size={16} /> HOSTEL GROUP ORDERS
            </div>
            <h1>
              One cart.
              <br />
              The whole wing.
            </h1>
            <p>
              Pick a restaurant, invite your friends and split the bill down to
              the last paisa.
            </p>
            <Bowl />
          </section>
          <form className="login" onSubmit={auth}>
            <h2>{mode === 0 ? "Welcome back" : modes[mode]}</h2>
            <p>
              {
                [
                  "Sign in to start or join a hostel cart.",
                  "Use your email and a new Campus password.",
                  "We’ll email you a secure reset link.",
                  "Set a new password for Campus.",
                ][mode]
              }
            </p>
            {mode !== 3 && (
              <label>
                Email address
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  placeholder="you@gmail.com"
                  required
                />
              </label>
            )}
            {mode !== 2 && (
              <label>
                Password
                <input
                  type="password"
                  autoComplete={mode ? "new-password" : "current-password"}
                  name="password"
                  placeholder={
                    mode ? "At least 8 characters" : "Enter password"
                  }
                  required
                  minLength={mode ? 8 : 1}
                />
              </label>
            )}
            {mode === 0 && (
              <button
                type="button"
                className="text right"
                onClick={() => {
                  M(2);
                  E("");
                }}
              >
                Forgot password?
              </button>
            )}
            <Submit busy={busy}>
              {modes[mode]} <ArrowRight size={20} />
            </Submit>
            <div className="center">
              {mode === 0 ? "New to Campus? " : ""}
              <button
                type="button"
                className="text"
                onClick={() => {
                  M(mode ? 0 : 1);
                  E("");
                  if (mode === 3) history.replaceState(null, "", "/");
                }}
              >
                {mode ? "Back to sign in" : "Create account"}
              </button>
            </div>
            {feedback}
          </form>
        </div>
        <footer>
          Independent student prototype · Use a separate Campus password, never
          your Gmail password.
        </footer>
      </main>
    );
  const sec = room
      ? Math.max(0, Math.ceil((Date.parse(room.closes) - now) / 1000))
      : 0,
    editable = room?.phase === "open" && sec > 0;
  const estimated =
    room?.lines.reduce(
      (n, l) => n + l.qty * room.menu.find((d) => d.id === l.id)!.price,
      0,
    ) || 0;
  const bill = room?.bill;
  const filtered = room?.menu.filter(
    (d) =>
      (!veg || d.veg) && d.name.toLowerCase().includes(filter.toLowerCase()),
  );
  const displayName = (
    <label>
      Your display name
      <input
        required
        maxLength={38}
        value={nick}
        onChange={(e) => H(e.target.value)}
      />
    </label>
  );
  return (
    <main>
      <header>
        <Logo />
        <div className="actions">
          {connected && (
            <button
              disabled={busy}
              onClick={() =>
                task(async () => {
                  await api("disconnect");
                  C(false);
                  A([]);
                  K(undefined);
                  V(undefined);
                  await historyList();
                })
              }
            >
              <Link2 size={17} /> Disconnect
            </button>
          )}
          <button
            aria-label="Sign out"
            disabled={busy}
            onClick={() =>
              task(async () => {
                try {
                  await api("disconnect");
                } finally {
                  await supa.auth.signOut({ scope: "local" });
                }
              })
            }
          >
            <LogOut size={19} />
          </button>
        </div>
      </header>
      {feedback}
      {busy && <div role="status" aria-label="Working" className="progress" />}
      {!room ? (
        <>
          <section className="hero banner">
            <div className="tag">
              <Users size={16} /> GROUP ORDERING
            </div>
            <h1>
              What’s the wing
              <br />
              having today?
            </h1>
            <button className="white" onClick={() => S("Join a cart")}>
              <Users size={19} /> Join a cart
            </button>
            <Bowl />
          </section>
          <div className="columns">
            <section>
              <h2>Start a cart</h2>
              {!connected ? (
                <div className="panel">
                  <ShoppingBag />
                  <h3>Find food near your hostel</h3>
                  <p>
                    Connect Swiggy to see restaurants serving your saved
                    addresses. Friends can join with just a Campus account.
                  </p>
                  <button
                    className="primary"
                    disabled={busy}
                    onClick={() =>
                      task(async () =>
                        location.assign((await api("connect")).url),
                      )
                    }
                  >
                    Connect Swiggy →
                  </button>
                </div>
              ) : (
                <>
                  <label>
                    <span>
                      <MapPin size={17} /> Deliver to
                    </span>
                    <select
                      value={address}
                      onChange={(e) => {
                        D(e.target.value);
                        K(undefined);
                      }}
                    >
                      {addresses.map((a) => (
                        <option key={a.id} value={a.id}>
                          {a.tag} · {a.address}
                        </option>
                      ))}
                    </select>
                  </label>
                  {!addresses.length && !busy && (
                    <p>
                      Add an address in Swiggy, then refresh.{" "}
                      <button onClick={() => task(init)}>Refresh</button>
                    </p>
                  )}
                  <form
                    className="find"
                    onSubmit={(e) => {
                      e.preventDefault();
                      search();
                    }}
                  >
                    <input
                      aria-label="Search restaurants"
                      placeholder="Restaurant or cuisine"
                      value={query}
                      onChange={(e) => {
                        Q(e.target.value);
                        K(undefined);
                      }}
                      required
                    />
                    <button
                      className="primary"
                      aria-label="Search"
                      disabled={!address || busy}
                    >
                      <Search />
                    </button>
                  </form>
                  {busy && <Loading />}
                  {results?.length === 0 && (
                    <p>No open restaurants found. Try another search.</p>
                  )}
                  <div className="grid">
                    {results?.map((k) => (
                      <button
                        key={k.id}
                        className="card"
                        onClick={() => {
                          J(k);
                          S("Start a cart");
                        }}
                      >
                        <Photo src={k.imageUrl} />
                        <strong>{k.name}</strong>
                        <small>{k.cuisines?.join(", ")}</small>
                        <span>
                          {!!k.avgRating && (
                            <>
                              <Star size={15} />
                              {k.avgRating}
                            </>
                          )}
                          {k.deliveryTimeRange ||
                            (k.deliveryTimeMinutes
                              ? k.deliveryTimeMinutes + " min"
                              : "")}{" "}
                          {k.distanceKm != null && k.distanceKm + " km"}
                        </span>
                      </button>
                    ))}
                  </div>
                  {offset != null && results && (
                    <button disabled={busy} onClick={() => search(true)}>
                      More restaurants
                    </button>
                  )}
                </>
              )}
            </section>
            <aside>
              <h2>Your carts</h2>
              {historyError ? (
                <p>
                  {historyError} <button onClick={historyList}>Retry</button>
                </p>
              ) : rooms.length ? (
                rooms.map((r) => (
                  <button
                    key={r.id}
                    className="recent"
                    onClick={() =>
                      task(async () => enter(await api("room", { id: r.id })))
                    }
                  >
                    <span>
                      <b>{r.label}</b>
                      <small>
                        {r.kitchen} · {r.count} joined
                      </small>
                    </span>
                    <em>
                      {r.phase === "open" && Date.parse(r.closes) <= now
                        ? "closed"
                        : r.phase}
                    </em>
                  </button>
                ))
              ) : (
                <p>
                  Start an order or join one with an invite. Your carts will
                  appear here.
                </p>
              )}
            </aside>
          </div>
        </>
      ) : (
        <>
          <button
            className="text"
            onClick={() => {
              V(undefined);
              E("");
              void historyList();
            }}
          >
            <ArrowLeft size={18} /> All carts
          </button>
          <section className="roomtop">
            <div>
              <small>
                {room.label} · {Object.keys(room.people).length} joined
              </small>
              <h1>{room.kitchen}</h1>
              <p>{room.host ? room.address : "The host handles delivery."}</p>
            </div>
            <div className="actions">
              <b className="timer">
                <Clock3 size={17} />
                {editable
                  ? Math.floor(sec / 60) +
                    ":" +
                    String(sec % 60).padStart(2, "0")
                  : room.phase === "open"
                    ? "Closed"
                    : room.phase}
              </b>
              {room.host && editable && (
                <button className="primary" onClick={() => S("Invite friends")}>
                  <Users size={18} /> Invite
                </button>
              )}
            </div>
          </section>
          {offline && <p role="alert">Connection lost. Reconnecting…</p>}
          {room.host && !connected && (
            <button
              className="primary"
              disabled={busy}
              onClick={() =>
                task(async () => location.assign((await api("connect")).url))
              }
            >
              Reconnect Swiggy
            </button>
          )}
          <div className="columns">
            <section>
              <div className="row">
                <h2>Menu</h2>
                <button
                  aria-pressed={veg}
                  className={veg ? "green" : ""}
                  onClick={() => G(!veg)}
                >
                  Veg only
                </button>
              </div>
              <input
                aria-label="Filter dishes"
                value={filter}
                placeholder="Find a dish in this menu"
                onChange={(e) => F(e.target.value)}
              />
              {!filtered?.length && (
                <p>No matching dishes in these categories.</p>
              )}
              {filtered?.map((d) => {
                const qty =
                  room.lines.find((l) => l.user === uid && l.id === d.id)
                    ?.qty || 0;
                const change = (qty: number) =>
                  action("change", { item: d.id, qty });
                return (
                  <div className="dish" key={d.id}>
                    <Photo src={d.image} />
                    <div>
                      <small>
                        {d.veg === true
                          ? "Veg · "
                          : d.veg === false
                            ? "Non-veg · "
                            : ""}
                        {d.section}
                      </small>
                      <h3>{d.name}</h3>
                      {money(d.price)}
                    </div>
                    {editable && d.available ? (
                      qty ? (
                        <div className="step">
                          <button
                            aria-label={"Remove " + d.name}
                            disabled={busy}
                            onClick={() => change(qty - 1)}
                          >
                            <Minus size={15} />
                          </button>
                          {qty}
                          <button
                            aria-label={"Add " + d.name}
                            disabled={busy || qty >= 15}
                            onClick={() => change(qty + 1)}
                          >
                            <Plus size={15} />
                          </button>
                        </div>
                      ) : (
                        <button
                          className="add"
                          disabled={busy}
                          onClick={() => change(1)}
                        >
                          ADD
                        </button>
                      )
                    ) : (
                      <small>
                        {!d.available ? "Unavailable or custom" : ""}
                      </small>
                    )}
                  </div>
                );
              })}
              {room.next &&
                editable &&
                (room.host ? (
                  <button disabled={busy} onClick={() => action("more")}>
                    Load more categories
                  </button>
                ) : (
                  <p>The host can load more categories.</p>
                ))}
            </section>
            <aside className="panel">
              <h2>
                <ReceiptText /> Shared cart
              </h2>
              {Object.entries(room.people).map(([id, n]) => (
                <div key={id} className="person">
                  <div className="row">
                    <b>
                      {n}
                      {id === uid ? " (you)" : ""}
                    </b>
                    {bill?.shares[id] != null && (
                      <b>{money(bill.shares[id])}</b>
                    )}
                  </div>
                  {room.lines
                    .filter((l) => l.user === id)
                    .map((l) => (
                      <small key={l.id}>
                        {l.qty} × {room.menu.find((d) => d.id === l.id)?.name}
                      </small>
                    ))}
                  {!room.lines.some((l) => l.user === id) && (
                    <small>No items yet</small>
                  )}
                  {room.phase === "placed" &&
                    bill?.shares[id] != null &&
                    (room.host && id !== uid ? (
                      <button
                        disabled={busy}
                        onClick={() => action("settle", { member: id })}
                      >
                        {room.settled?.includes(id)
                          ? "Received · Undo"
                          : "Mark share received"}
                      </button>
                    ) : (
                      <small>
                        {room.settled?.includes(id) ? "Settled with host" : ""}
                      </small>
                    ))}
                </div>
              ))}
              {room.limit > 0 && (
                <p>
                  <Wallet size={16} /> Room budget {money(room.limit)}
                </p>
              )}
              {bill ? (
                <>
                  <p className="row">
                    Food <b>{money(bill.base)}</b>
                  </p>
                  <p className="row">
                    Delivery <b>{money(bill.delivery)}</b>
                  </p>
                  <p className="row">
                    Other charges & discounts <b>{money(bill.other)}</b>
                  </p>
                  <h3 className="row">
                    Total <b>{money(bill.total)}</b>
                  </h3>
                  <small>
                    Net fees split equally among diners. Net discounts are
                    proportional. Settle with the host separately.
                  </small>
                </>
              ) : (
                <p className="row">
                  Before fees <b>{money(estimated)}</b>
                </p>
              )}
              {room.phase === "placed" ? (
                <>
                  <h3>
                    <CheckCircle2 /> Swiggy order placed successfully
                  </h3>
                  {room.host && (
                    <>
                      <p>Order {room.order}</p>
                      <button
                        onClick={() =>
                          task(async () => {
                            const t = await api("track");
                            N(
                              [t.status, t.eta].filter(Boolean).join(" · ") ||
                                "Check Swiggy for updates.",
                            );
                          })
                        }
                      >
                        Track order
                      </button>
                    </>
                  )}
                </>
              ) : ["sending", "uncertain"].includes(room.phase) ? (
                <p>
                  Awaiting confirmation. Check Swiggy order history before
                  making another order. Automatic retries are disabled.
                </p>
              ) : room.host ? (
                <>
                  {bill && (
                    <p>
                      Payment options ·{" "}
                      {bill.methods.join(", ") || "None returned"}
                    </p>
                  )}
                  {bill && !bill.cash && (
                    <p>
                      Cash on delivery unavailable. Only COD is supported here.
                    </p>
                  )}
                  {bill && room.limit > 0 && bill.total > room.limit && (
                    <p>Over budget. Reduce the cart before checkout.</p>
                  )}
                  {bill?.cash && (!room.limit || bill.total <= room.limit) && (
                    <button
                      className="primary"
                      disabled={busy}
                      onClick={() => S("Confirm order")}
                    >
                      Place order · {money(bill.total)}
                    </button>
                  )}
                  {room.lines.length > 0 && (
                    <button
                      disabled={busy}
                      className={bill ? "" : "primary"}
                      onClick={() => S("Review cart")}
                    >
                      {bill ? "Refresh bill" : "Review on Swiggy"}
                    </button>
                  )}
                  {room.phase === "review" && sec > 0 && (
                    <button disabled={busy} onClick={() => action("edit")}>
                      Unlock cart
                    </button>
                  )}
                </>
              ) : (
                <p>The host reviews and places the order.</p>
              )}
            </aside>
          </div>
        </>
      )}
      {sheet && (
        <Sheet
          title={sheet}
          close={() => {
            S("");
            E("");
          }}
        >
          {sheet === "Join a cart" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void task(async () =>
                  enter(await api("join", { invite: invite.trim(), nick })),
                );
              }}
            >
              {displayName}
              <label>
                Invite code
                <input
                  required
                  value={invite}
                  onChange={(e) => I(e.target.value)}
                />
              </label>
              <Submit busy={busy}>Join cart</Submit>
            </form>
          )}
          {sheet === "Start a cart" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                void task(async () =>
                  enter(
                    await api("create", {
                      addressId: address,
                      restaurant: kitchen?.id,
                      nick,
                      label: f.get("label"),
                      minutes: Number(f.get("minutes")),
                      limit: Math.round(Number(f.get("limit")) * 100),
                    }),
                  ),
                );
              }}
            >
              <p>{kitchen?.name}</p>
              {displayName}
              <label>
                Hostel or pickup point
                <input name="label" required maxLength={38} />
              </label>
              <label>
                Close cart after (minutes)
                <input
                  type="number"
                  min={1}
                  max={60}
                  defaultValue={10}
                  required
                  name="minutes"
                />
              </label>
              <label>
                Group budget in ₹ (optional)
                <input type="number" name="limit" min={1} max={1000} />
              </label>
              <Submit busy={busy}>Open cart</Submit>
            </form>
          )}
          {sheet === "Invite friends" && (
            <>
              <p>
                Share privately. Anyone with the link can join before closing
                and see names and items.
              </p>
              <code>{room?.invite}</code>
              <button
                className="primary"
                onClick={() =>
                  task(async () => {
                    await navigator.clipboard.writeText(
                      location.origin + "/?invite=" + room?.invite,
                    );
                    S("");
                    N("Invite link copied.");
                  })
                }
              >
                <Copy size={17} /> Copy invite link
              </button>
            </>
          )}
          {sheet === "Review cart" && (
            <>
              <p>
                Deliver to <strong>{room?.address}</strong>
              </p>
              <p>
                We’ll check your Swiggy cart before locking edits. Sync adds
                your items to an empty cart and gets the live bill. It won’t
                replace a different cart or place an order. Unlocking here won’t
                clear Swiggy.
              </p>
              <button
                disabled={busy}
                className="primary"
                onClick={() => action("review", { confirm: true })}
              >
                {busy ? "Checking prices…" : "Sync and review"}
              </button>
            </>
          )}
          {sheet === "Confirm order" && room && bill && (
            <>
              <p>{room.kitchen} · Cash on delivery</p>
              {room.lines.map((l) => (
                <small key={l.user + l.id}>
                  {l.qty} × {room.menu.find((d) => d.id === l.id)?.name}
                </small>
              ))}
              <p>
                Deliver to <b>{room.address}</b>
              </p>
              <p>
                You will owe the full {money(bill.total)}. This places a real
                order.
              </p>
              <button
                disabled={busy}
                className="primary"
                onClick={() => action("place", { confirm: true })}
              >
                {busy ? "Placing order…" : "Confirm COD · " + money(bill.total)}
              </button>
            </>
          )}
          {msg}
        </Sheet>
      )}
      <footer>Swiggy Campus · Independent student prototype</footer>
    </main>
  );
}
