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
import { Moon, Sun, MapPinned, ChevronDown, Truck } from "lucide-react";
import PickupMap from "./map";
import type { Pin } from "../lib/location";
import Bowl from "./art";
import Campus, { CartBudget } from "./campus";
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
  selected?: { id: string; name: string; budget: number };
  offer?: string;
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
  const [dark, theme] = useState(false),
    [pin, setPin] = useState<Pin>(),
    [hostel, setHostel] = useState(""),
    [board, setBoard] = useState<
      (Recent & { restaurant: string; distance: number })[]
    >([]),
    [joinId, join] = useState(""),
    [kind, choose] = useState<"solo" | "invite" | "hostel">("solo"),
    [live, setLive] = useState(false),
    [loading, fetching] = useState(false),
    [sort, sortBy] = useState("Nearest"),
    [boardIssue, boardError] = useState(""),
    [boardLoading, setBoardLoading] = useState(false),
    [booting, setBooting] = useState(true),
    [reconcile, setReconcile] = useState<
      {
        id: string;
        name?: string;
        status?: string;
        total?: string;
        time?: string;
      }[]
    >(),
    [trackError, trackFail] = useState("");
  const [orders, setOrders] = useState<
      {
        id: string;
        name: string;
        status: string;
        total: string;
        time: string;
      }[]
    >(),
    [orderError, setOrderError] = useState("");
  useEffect(() => {
    setOrders(undefined);
    setOrderError("");
    if (sheet !== "My orders" || !connected || !address) return;
    let active = true;
    api("orders", { addressId: address })
      .then((r) => {
        if (active) setOrders(r);
      })
      .catch((e) => {
        if (active) setOrderError(e.message);
      });
    return () => {
      active = false;
    };
  }, [sheet, connected, address, user?.user.id]);
  const [choice, chooseAddress] = useState<Address>();
  function editAddress() {
    void task(async () => {
      const options = await api("addresses");
      A(options);
      chooseAddress(undefined);
      S("Delivery address");
    });
  }
  const [conflict, setConflict] = useState<{
    key: string;
    reason: string;
    kind?: "address" | "items" | "unknown";
    canSyncAddress?: boolean;
    canCheckEmpty?: boolean;
    address?: string;
    addressUnmapped?: boolean;
    addressUnknown?: boolean;
    restaurant?: string;
    items: string[];
  }>();
  const version = useRef(0);
  useEffect(() => {
    theme(
      localStorage.getItem("campus-theme") === "dark" ||
        (!localStorage.getItem("campus-theme") &&
          matchMedia("(prefers-color-scheme: dark)").matches),
    );
  }, []);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? "dark" : "light";
  }, [dark]);
  const toggle = (
    <button
      className="theme"
      aria-label={dark ? "Light mode" : "Dark mode"}
      onClick={() => {
        localStorage.setItem("campus-theme", dark ? "light" : "dark");
        theme(!dark);
      }}
    >
      {dark ? <Sun size={19} /> : <Moon size={19} />}
    </button>
  );
  const uid = user?.user.id || "";
  const [limitInfo, describeLimit] = useState<{
    estimated?: boolean;
    tool?: string;
    source?: string;
  }>({});
  const [pauseUntil, pause] = useState(0);
  const remaining = Math.max(0, Math.ceil((pauseUntil - now) / 1000));
  const cooldownKey = "swiggy-pause-" + uid;
  useEffect(() => {
    const until = Number(sessionStorage.getItem(cooldownKey)) || 0;
    pause(until);
    describeLimit({});
    if (until > Date.now()) {
      try {
        const info = JSON.parse(
          sessionStorage.getItem(cooldownKey + "-info") || "{}",
        );
        if (info && typeof info.tool === "string")
          describeLimit({
            estimated: info.estimated === true,
            tool: info.tool,
            source: info.source,
          });
      } catch {}
    }
  }, [cooldownKey]);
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
        setPin(undefined);
        setHostel("");
        setBoard([]);
        setBooting(true);
        setReconcile(undefined);
        join("");
        version.current++;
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
    const until = Number(sessionStorage.getItem(cooldownKey));
    if (
      until > Date.now() &&
      [
        "addresses",
        "nearby",
        "dishes",
        "coupon",
        "coupons",
        "search",
        "more",
        "create",
        "delivery",
        "review",
        "place",
        "verify",
        "reconcile",
        "orders",
        "track",
        "connect",
      ].includes(op)
    )
      throw Error("Swiggy requests are paused.");
    const token = (await supa.auth.getSession()).data.session?.access_token;
    const r = await fetch("/api/campus", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + token,
        ...(op === "scan" ? { "X-Menu-Scan": "1" } : {}),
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
      if (d.code === "PROVIDER_RATE_LIMITED" && op === "campus") {
        throw Error(
          "Dineout paused requests. Try again in " +
            Math.ceil((Number(d.retryAfterMs) || 60000) / 1000) +
            "s. Food checkout remains separate.",
        );
      }
      if (d.code === "PROVIDER_RATE_LIMITED") {
        const end = Math.max(
          Number(sessionStorage.getItem(cooldownKey)) || 0,
          Date.now() + (Number(d.retryAfterMs) || 60000),
        );
        sessionStorage.setItem(cooldownKey, String(end));
        sessionStorage.setItem(
          cooldownKey + "-info",
          JSON.stringify({
            estimated: d.estimated,
            tool: d.tool,
            source: d.source,
          }),
        );
        describeLimit({
          estimated: d.estimated,
          tool: d.tool,
          source: d.source,
        });
        pause(end);
        throw Error(
          "Swiggy paused requests. When the timer ends, retry manually.",
        );
      }
      if (op === "review" && d.cartConflict) {
        setConflict({
          ...d.preview,
          key: d.cartConflict,
          reason: d.error,
          kind: d.kind,
          canSyncAddress: d.canSyncAddress,
          items: d.preview?.items ?? [],
        });
        S("Check Swiggy cart");
        return null;
      }
      if (d.code === "SWIGGY_RECONNECT_REQUIRED") {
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
    try {
      const c = await api("status");
      C(c.connected);
      if (c.connected) {
        const a = await api("addresses");
        A(a);
        D(
          a.find(
            (v: Address) => v.id === sessionStorage.getItem("address-" + uid),
          )?.id ||
            a[0]?.id ||
            "",
        );
      }
    } finally {
      setBooting(false);
    }
  }
  async function checkOrders() {
    setReconcile(undefined);
    await task(async () => {
      const r = await api("reconcile");
      setReconcile(r.candidates ?? []);
    });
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
    if (!uid || mode === 3) return;
    let active = true,
      running = false,
      again = false;
    const refresh = async () => {
      if (!active || document.hidden) return;
      if (running) {
        again = true;
        return;
      }
      running = true;
      try {
        if (room) {
          const r = await api("room");
          if (active) {
            P(false);
            V((old) =>
              old && old.id === r.id && r.revision > old.revision ? r : old,
            );
          }
        } else {
          const rows = await api("list");
          if (active) {
            R(rows);
            HE("");
          }
        }
      } catch {
        if (active && room) P(true);
      } finally {
        running = false;
        if (again) {
          again = false;
          void refresh();
        }
      }
    };
    const channel = supa
      .channel("campus-" + uid)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "CampusSignal",
          filter: "recipient=eq." + uid,
        },
        refresh,
      )
      .subscribe((status) => {
        if (active) {
          setLive(status === "SUBSCRIBED");
          if (status === "SUBSCRIBED") void refresh();
        }
      });
    const timer = setInterval(refresh, room ? 7000 : 30000);
    document.addEventListener("visibilitychange", refresh);
    return () => {
      active = false;
      setLive(false);
      clearInterval(timer);
      document.removeEventListener("visibilitychange", refresh);
      void supa.removeChannel(channel);
    };
  }, [uid, room?.id, mode]);
  useEffect(() => {
    if (!uid || room || !pin || hostel.trim().length < 2) {
      setBoard([]);
      return;
    }
    let active = true;
    const refresh = async () => {
      if (document.hidden) return;
      if (active) setBoardLoading(true);
      try {
        const r = await api("board", { hostel, pin });
        if (active) {
          setBoard(r);
          boardError("");
        }
      } catch {
        if (active) boardError("Unable to refresh hostel carts.");
      } finally {
        if (active) setBoardLoading(false);
      }
    };
    setBoard([]);
    const delay = setTimeout(refresh, 400),
      timer = setInterval(refresh, 12000);
    return () => {
      active = false;
      clearTimeout(delay);
      clearInterval(timer);
    };
  }, [uid, pin, hostel, room?.id]);
  useEffect(() => {
    trackFail("");
    if (
      !connected ||
      !room?.host ||
      room.phase !== "placed" ||
      room.tracking?.done
    )
      return;
    let active = true,
      timer: ReturnType<typeof setTimeout>;
    const update = async () => {
      if (!active) return;
      if (!document.hidden)
        try {
          const r = await api("track");
          if (active) {
            trackFail("");
            V((old) =>
              old?.id === r.id && r.revision >= old!.revision ? r : old,
            );
          }
          if (r.tracking?.done) return;
          if (active)
            timer = setTimeout(
              update,
              Math.max(10000, (r.tracking?.next || 0) - Date.now() + 500),
            );
          return;
        } catch {
          if (active)
            trackFail("Tracking unavailable. Updates resume after the wait.");
        }
      if (active)
        timer = setTimeout(
          update,
          Math.max(
            60000,
            (Number(sessionStorage.getItem(cooldownKey)) || 0) -
              Date.now() +
              500,
          ),
        );
    };
    timer = setTimeout(
      update,
      Math.max(0, (room.tracking?.next || 0) - Date.now()),
    );
    return () => {
      active = false;
      clearTimeout(timer);
    };
  }, [room?.id, room?.phase, room?.host, room?.revision, connected]);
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
  async function search(more = false, term = query) {
    const key = ++version.current;
    fetching(true);
    E("");
    try {
      const r = await api(term.trim() ? "search" : "nearby", {
        query: term.trim(),
        addressId: address,
        pin,
        offset: more ? offset : 0,
      });
      if (key !== version.current) return;
      const distinct = new Map<string, Kitchen>();
      for (const k of [...(more ? results || [] : []), ...r.results])
        distinct.set(k.id, k);
      K([...distinct.values()]);
      O(r.next);
    } catch (e) {
      if (key === version.current) E((e as Error).message);
    } finally {
      if (key === version.current) fetching(false);
    }
  }
  useEffect(() => {
    version.current++;
    fetching(false);
    K(undefined);
    O(null);
    Q("");
    if (!connected || !(address || pin)) return;
    const initial = version.current;
    const pending = setTimeout(() => {
      if (initial === version.current) void search(false, "");
    }, 200);
    return () => clearTimeout(pending);
  }, [address, pin, connected]);
  function action(op: string, args: object = {}) {
    void task(async () => {
      try {
        const r = await api(op, args);
        if (op === "review" && r === null) return;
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
  useEffect(() => {
    if (!remaining && pauseUntil && pauseUntil <= Date.now()) {
      pause(0);
      if (Number(sessionStorage.getItem(cooldownKey)) <= Date.now()) {
        sessionStorage.removeItem(cooldownKey);
        sessionStorage.removeItem(cooldownKey + "-info");
      }
      if (
        error.startsWith("Swiggy paused requests") ||
        error === "Swiggy requests are paused."
      )
        E("");
    }
  }, [remaining, pauseUntil, error, cooldownKey]);
  const msg =
    remaining > 0 ? (
      <div className="error" role="status">
        <strong>Swiggy paused requests. Try again in {remaining}s.</strong>
        <small>
          {limitInfo.estimated === false
            ? "Swiggy supplied the wait time."
            : "This is a local wait timer. Swiggy’s reset time is unknown."}
        </small>
        {limitInfo.tool && (
          <small>
            Request · {limitInfo.tool}{" "}
            {limitInfo.source === "cooldown" ? "(already paused)" : ""}
          </small>
        )}
        {room && (
          <small>
            Your Campus items are saved. If sync stopped, check Swiggy before
            retrying.
          </small>
        )}
      </div>
    ) : error ? (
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
        <div className="row">
          <Logo />
          {toggle}
        </div>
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
      (n, l) => n + l.qty * (room.menu.find((d) => d.id === l.id)?.price ?? 0),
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
        <button
          className="homeLogo"
          aria-label="Home"
          disabled={busy}
          onClick={() => {
            V(undefined);
            E("");
            void historyList();
          }}
        >
          <Logo />
        </button>
        {!room && connected && (
          <button
            className="destination"
            onClick={() => S("Delivery location")}
          >
            <MapPin size={18} />
            <span>
              {pin
                ? "Map pin · " + (hostel || "Nearby")
                : addresses.find((a) => a.id === address)?.address ||
                  "Choose location"}
            </span>
            <ChevronDown size={16} />
          </button>
        )}
        <div className="actions">
          {toggle}
          <button
            aria-label="My orders"
            title="My orders"
            onClick={() => {
              void historyList();
              S("My orders");
            }}
          >
            <ShoppingBag size={18} />
          </button>
          {connected && (
            <button
              aria-label="Disconnect Swiggy"
              title="Disconnect Swiggy"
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
              <Link2 size={17} />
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
              <Users size={16} /> CAMPUS DELIVERY
            </div>
            <h1>
              Just you or
              <br />
              the whole hostel?
            </h1>
            <div className="actions">
              <button
                className="white"
                onClick={() => {
                  join("");
                  S("Join a cart");
                }}
              >
                <Users size={18} /> Join a cart
              </button>
            </div>
            <Bowl />
          </section>
          <Campus
            key={uid}
            uid={uid}
            api={api}
            block={hostel}
            setBlock={setHostel}
            pin={pin}
            setPin={setPin}
            address={address}
            connected={connected}
            open={(d, budget) => {
              choose("solo");
              J({
                id: d.restaurant,
                name: d.kitchen,
                cuisines: [],
                selected: { id: d.id, name: d.name, budget },
              });
              S("Start a cart");
            }}
          />
          <div className="discover">
            <section>
              <h2>What’s on your mind?</h2>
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
              ) : booting ? (
                <div className="panel">
                  <Loading />
                  <p>Loading your Swiggy addresses…</p>
                </div>
              ) : (
                <>
                  <div className="chips">
                    {[
                      "Biryani",
                      "Pizza",
                      "Dosa",
                      "Rolls",
                      "North Indian",
                      "Chinese",
                      "Burgers",
                      "Desserts",
                    ].map((term) => (
                      <button
                        key={term}
                        aria-pressed={term === query}
                        onClick={() => {
                          Q(term);
                          void search(false, term);
                        }}
                      >
                        {term}
                      </button>
                    ))}
                  </div>
                  {!addresses.length && !busy && (
                    <p>
                      Refresh saved addresses or add one in Swiggy.{" "}
                      <button
                        disabled={remaining > 0}
                        onClick={() => task(init)}
                      >
                        Refresh
                      </button>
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
                        version.current++;
                        fetching(false);
                        K(undefined);
                        O(null);
                        if (!e.target.value) void search(false, "");
                      }}
                    />
                    <button
                      className="primary"
                      aria-label="Search"
                      disabled={(!address && !pin) || busy}
                    >
                      <Search />
                    </button>
                  </form>
                  <div className="row">
                    <h2>
                      {query.trim()
                        ? "Search results"
                        : "North Indian near you"}
                    </h2>
                    <select
                      className="sort"
                      aria-label="Sort restaurants"
                      value={sort}
                      onChange={(e) => sortBy(e.target.value)}
                    >
                      <option>Nearest</option>
                      <option>Fastest</option>
                      <option>Rating</option>
                    </select>
                  </div>
                  <small>
                    {pin
                      ? "Browsing around your map pin. Delivery uses your selected Swiggy address."
                      : "Open kitchens serving your selected address."}
                  </small>
                  {(loading || busy) && <Loading />}
                  {results?.length === 0 && (
                    <p>No open restaurants found. Try another search.</p>
                  )}
                  <div className="grid">
                    {results
                      ?.slice()
                      .sort((a, b) =>
                        sort === "Nearest"
                          ? (a.distanceKm ?? Infinity) -
                            (b.distanceKm ?? Infinity)
                          : sort === "Rating"
                            ? (b.avgRating || 0) - (a.avgRating || 0)
                            : (a.deliveryTimeMinutes ?? Infinity) -
                              (b.deliveryTimeMinutes ?? Infinity),
                      )
                      .map((k) => (
                        <button
                          key={k.id}
                          className="card"
                          onClick={() => {
                            choose("solo");
                            J(k);
                            S("Start a cart");
                          }}
                        >
                          <Photo src={k.imageUrl} />
                          {k.offer && <em className="offer">{k.offer}</em>}
                          <strong>{k.name}</strong>
                          {board.some((r) => r.restaurant === k.id) && (
                            <small className="joinable">Hostel cart open</small>
                          )}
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
                    <button
                      disabled={busy || loading}
                      onClick={() => search(true)}
                    >
                      More restaurants
                    </button>
                  )}
                </>
              )}
            </section>
            <aside id="hostel-board" className="panel board">
              <h2>
                <Users /> Hostel carts
              </h2>
              <p>
                Find people ordering from the same restaurant within 750 m of
                your pickup pin.
              </p>
              <label>
                Hostel block
                <input
                  maxLength={38}
                  placeholder="e.g. KP-25D"
                  value={hostel}
                  onChange={(e) => setHostel(e.target.value)}
                />
              </label>
              <button onClick={() => S("Pickup point")}>
                <MapPinned size={18} />
                {pin ? "Change pickup pin" : "Choose on map"}
              </button>
              {boardIssue && <p>{boardIssue}</p>}
              {pin &&
                hostel.trim().length >= 2 &&
                boardLoading &&
                !board.length && <p role="status">Looking for open carts…</p>}
              {pin &&
                hostel.trim().length >= 2 &&
                !boardLoading &&
                !board.length && (
                  <p>
                    No open carts here yet. Choose a restaurant and start a
                    hostel cart.
                  </p>
                )}
              {board.map((r) => (
                <button
                  className="recent"
                  key={r.id}
                  onClick={() => {
                    join(r.id);
                    S("Join a cart");
                  }}
                >
                  <span>
                    <b>{r.kitchen}</b>
                    <small>
                      {r.count} joined · ~{r.distance} m ·{" "}
                      {Math.max(
                        0,
                        Math.ceil((Date.parse(r.closes) - now) / 60000),
                      )}{" "}
                      min left
                    </small>
                  </span>
                  <em>Join</em>
                </button>
              ))}
              <button
                className="text"
                onClick={() => {
                  join("");
                  S("Join a cart");
                }}
              >
                Use invite code
              </button>
              <hr />
              <h3>Recent orders & carts</h3>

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
                {room.label}{" "}
                {room.mode !== "solo" && (
                  <>
                    · {Object.keys(room.people).length} joined ·{" "}
                    {live ? "Live" : "Auto-refresh"}
                  </>
                )}
              </small>
              <h1>{room.kitchen}</h1>
              <p>{room.host ? room.address : "The host handles delivery."}</p>
              {room.host &&
                connected &&
                ["open", "review"].includes(room.phase) && (
                  <button
                    className="text"
                    disabled={busy}
                    onClick={editAddress}
                  >
                    Change delivery address
                  </button>
                )}
            </div>
            <div className="actions">
              <b className="timer">
                <Clock3 size={17} />
                {editable && room.mode === "solo"
                  ? "Private"
                  : editable
                    ? Math.floor(sec / 60) +
                      ":" +
                      String(sec % 60).padStart(2, "0")
                    : room.phase === "open"
                      ? "Closed"
                      : room.phase}
              </b>
              {room.pin && (
                <button onClick={() => S("Meetup pin")}>
                  <MapPinned size={17} /> Map
                </button>
              )}
              {room.mode !== "solo" && room.host && editable && (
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
                <ReceiptText />{" "}
                {room.mode === "solo" ? "Your cart" : "Shared cart"}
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
              {room.host && ["open", "review"].includes(room.phase) && (
                <CartBudget
                  key={room.id + room.revision}
                  api={api}
                  room={room}
                  busy={busy}
                  action={action}
                />
              )}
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
                  {room.mode !== "solo" && (
                    <small>
                      Net fees split equally among diners. Net discounts are
                      proportional. Settle with the host separately.
                    </small>
                  )}
                </>
              ) : (
                <p className="row">
                  Before fees <b>{money(estimated)}</b>
                </p>
              )}
              {room.phase === "placed" ? (
                <>
                  <h3>
                    <CheckCircle2 />{" "}
                    {room.tracking?.done
                      ? room.tracking.status
                      : "Swiggy order placed successfully"}
                  </h3>
                  {room.host && <p>Order {room.order}</p>}
                  <div className="tracking">
                    <Truck />
                    <h3>
                      {room.tracking?.status || "Waiting for delivery status"}
                    </h3>
                    {room.tracking?.eta && <b>{room.tracking.eta}</b>}
                    {room.tracking && (
                      <small>
                        Updated{" "}
                        {new Date(room.tracking.updated).toLocaleTimeString()}
                      </small>
                    )}
                    {trackError && <small>{trackError}</small>}
                    {!room.tracking?.done && (
                      <small>
                        {room.host
                          ? "Tracking automatically while this page is open."
                          : "Updates when the host tracks delivery."}
                      </small>
                    )}
                  </div>
                  {room.pin && (
                    <section className="tracking-map">
                      <h3>Meetup map</h3>
                      <small>
                        Your group’s pickup pin. Live rider GPS is available
                        only if shown in Swiggy.
                      </small>
                      <PickupMap key={room.id} initial={room.pin} readonly />
                    </section>
                  )}
                  {room.host && room.address && (
                    <details>
                      <summary>Delivery address</summary>
                      <p>{room.address}</p>
                      <small>
                        Opening Google Maps shares this address with Google.
                        Check the pin against Swiggy.
                      </small>
                      <a
                        target="_blank"
                        rel="noopener noreferrer"
                        href={
                          "https://www.google.com/maps/search/?api=1&query=" +
                          encodeURIComponent(
                            room.address.replace(/^[^,:]{1,64}:\s*/, ""),
                          )
                        }
                      >
                        Find destination in Google Maps
                      </a>
                    </details>
                  )}
                  <small>Open this order in Swiggy for rider tracking.</small>
                </>
              ) : room.phase === "syncing" ? (
                <p role="status">
                  <LoaderCircle className="spin" size={16} /> Syncing with
                  Swiggy… Refresh in a moment.
                </p>
              ) : ["sending", "uncertain"].includes(room.phase) ? (
                <>
                  <p>
                    Order submission is unconfirmed. Check Swiggy order history
                    before making another order. Automatic retries are disabled.
                  </p>
                  {room.host && (
                    <>
                      <button disabled={busy} onClick={checkOrders}>
                        {busy
                          ? "Checking Swiggy orders…"
                          : "Check Swiggy orders"}
                      </button>
                      {reconcile && (
                        <div className="reconcile">
                          {reconcile.length === 0 ? (
                            <small>
                              No recent order matched. Check the Swiggy app
                              before placing another order.
                            </small>
                          ) : (
                            reconcile.map((o) => (
                              <div className="orderRecord" key={o.id}>
                                <div className="row">
                                  <b>{o.name}</b>
                                  <b>{o.total}</b>
                                </div>
                                <small>
                                  {o.time} · {o.status}
                                </small>
                                <small>Order {o.id}</small>
                                <button
                                  disabled={busy}
                                  onClick={() =>
                                    task(async () => {
                                      const r = await api("reconcile", {
                                        orderId: o.id,
                                        confirm: true,
                                      });
                                      V(r);
                                      setReconcile(undefined);
                                      N("Order linked to this room.");
                                    })
                                  }
                                >
                                  This is my order
                                </button>
                              </div>
                            ))
                          )}
                        </div>
                      )}
                    </>
                  )}
                </>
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
                      {room.reviewOnly ? "Review payment" : "Place order"} ·{" "}
                      {money(bill.total)}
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
          key={sheet}
          title={sheet}
          close={() => {
            S("");
            E("");
          }}
        >
          {sheet === "My orders" && (
            <>
              {connected && address && (
                <section>
                  <h3>Swiggy order history</h3>
                  <small>Across all saved addresses</small>
                  {orderError ? (
                    <p role="alert">{orderError}</p>
                  ) : !orders ? (
                    <Loading />
                  ) : orders.length === 0 ? (
                    <p>No Swiggy orders returned.</p>
                  ) : (
                    orders.map((o) => (
                      <div className="orderRecord" key={o.id}>
                        <div className="row">
                          <b>{o.name}</b>
                          <b>{o.total}</b>
                        </div>
                        <small>
                          {o.time} · {o.status}
                        </small>
                        <small>Order {o.id}</small>
                      </div>
                    ))
                  )}
                </section>
              )}
              <h3>Campus carts</h3>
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
            </>
          )}
          {sheet === "Delivery location" && (
            <>
              <p>
                Choose the Swiggy address for delivery or browse around a map
                pin.
              </p>
              {!addresses.length && (
                <p>
                  No saved Swiggy addresses returned. Add one in Swiggy, then
                  refresh.
                </p>
              )}
              {addresses.map((a) => (
                <button
                  key={a.id}
                  className="recent"
                  onClick={() => {
                    D(a.id);
                    sessionStorage.setItem("address-" + uid, a.id);
                    setPin(undefined);
                    S("");
                  }}
                >
                  {a.address}
                  {a.id === address && <CheckCircle2 />}
                </button>
              ))}
              <div className="sheet-actions">
                <button
                  className="text"
                  disabled={busy}
                  onClick={() => task(init)}
                >
                  {busy ? "Refreshing…" : "Refresh saved addresses"}
                </button>
                <button className="primary" onClick={() => S("Pickup point")}>
                  <MapPinned /> Choose on map
                </button>
              </div>
            </>
          )}
          {sheet === "Pickup point" && (
            <PickupMap
              initial={pin}
              hostel={hostel}
              onSave={(p) => {
                setPin(p);
                S("");
              }}
            />
          )}
          {sheet === "Meetup pin" && room?.pin && (
            <PickupMap initial={room.pin} readonly />
          )}
          {sheet === "Join a cart" && (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                void task(async () =>
                  enter(
                    await api(
                      "join",
                      joinId
                        ? { board: true, id: joinId, hostel, pin, nick }
                        : { invite: invite.trim(), nick },
                    ),
                  ),
                );
              }}
            >
              {displayName}
              {joinId ? (
                <p>
                  Join {board.find((r) => r.id === joinId)?.kitchen} at {hostel}
                  . Members can see your display name and items.
                </p>
              ) : (
                <label>
                  Invite code
                  <input
                    required
                    value={invite}
                    onChange={(e) => I(e.target.value)}
                  />
                </label>
              )}
              <Submit busy={busy}>Join cart</Submit>
              {!joinId && !room && (
                <button
                  type="button"
                  className="text"
                  onClick={() => {
                    S("");
                    requestAnimationFrame(() =>
                      document.getElementById("hostel-board")?.scrollIntoView(),
                    );
                  }}
                >
                  Find a cart by hostel instead
                </button>
              )}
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
                      focus: kitchen?.selected
                        ? {
                            id: kitchen.selected.id,
                            name: kitchen.selected.name,
                          }
                        : undefined,
                      nick,
                      label: kind === "solo" ? "Solo order" : f.get("label"),
                      mode: kind,
                      pin: kind === "hostel" ? pin : undefined,
                      minutes: Number(f.get("minutes") || 10),
                      limit: Math.round(Number(f.get("limit")) * 100),
                    }),
                  ),
                );
              }}
            >
              <h3>{kitchen?.name}</h3>
              {kitchen?.selected && (
                <p>
                  Find {kitchen.selected.name} in the menu and confirm the
                  current price before adding.
                </p>
              )}
              <div className="choices">
                {(["solo", "invite", "hostel"] as const).map((v) => (
                  <button
                    key={v}
                    type="button"
                    aria-pressed={kind === v}
                    onClick={() => choose(v)}
                  >
                    {v === "solo"
                      ? "Just me"
                      : v === "invite"
                        ? "Invite only"
                        : "Hostel"}
                  </button>
                ))}
              </div>
              {board
                .filter((r) => r.restaurant === kitchen?.id)
                .map((r) => (
                  <button
                    type="button"
                    className="recent"
                    key={r.id}
                    onClick={() => {
                      join(r.id);
                      S("Join a cart");
                    }}
                  >
                    Join {r.label} · {r.count} people
                  </button>
                ))}
              <label>
                Swiggy delivery address
                <select
                  required
                  value={address}
                  onChange={(e) => {
                    D(e.target.value);
                    sessionStorage.setItem("address-" + uid, e.target.value);
                  }}
                >
                  {addresses.map((a) => (
                    <option key={a.id} value={a.id}>
                      {a.address}
                    </option>
                  ))}
                </select>
              </label>
              {kind === "solo" ? (
                <p>
                  Private cart. Only you can add items and place this order.
                </p>
              ) : (
                <>
                  {displayName}
                  <label>
                    Hostel or pickup point
                    <input
                      name="label"
                      required
                      maxLength={38}
                      value={hostel}
                      onChange={(e) => setHostel(e.target.value)}
                    />
                  </label>
                  {kind === "hostel" && (
                    <>
                      <p>
                        Anyone signed in who selects this block and a nearby pin
                        can join. Members see the meetup pin, display names and
                        items. Use a public gate.
                      </p>
                      {pin ? (
                        <button type="button" onClick={() => setPin(undefined)}>
                          Change pin · {pin.latitude.toFixed(4)},{" "}
                          {pin.longitude.toFixed(4)}
                        </button>
                      ) : (
                        <PickupMap hostel={hostel} onSave={setPin} />
                      )}
                    </>
                  )}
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
                </>
              )}
              {pin && (
                <label className="confirm">
                  <input type="checkbox" required />I checked that the Swiggy
                  address matches the pickup location.
                </label>
              )}
              <label>
                Budget in ₹ (optional)
                <input
                  type="number"
                  name="limit"
                  min={1}
                  max={1000}
                  defaultValue={kitchen?.selected?.budget || ""}
                />
              </label>
              <Submit busy={busy || !address || (kind === "hostel" && !pin)}>
                Open cart
              </Submit>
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
          {sheet === "Delivery address" && room?.host && (
            <>
              <p>
                Select a saved Swiggy address for{" "}
                <strong>{room.kitchen}</strong>. Your items and group stay
                together. You’ll need to review a fresh bill.
              </p>
              {room.pin && (
                <p>
                  The meetup pin stays the same. Choose the matching delivery
                  gate.
                </p>
              )}
              {addresses.map((a) => (
                <button
                  className="recent"
                  key={a.id}
                  aria-pressed={choice?.id === a.id}
                  onClick={() => chooseAddress(a)}
                >
                  <span>
                    {a.tag && <small>{a.tag}</small>}
                    {a.address}
                  </span>
                  {choice?.id === a.id && <CheckCircle2 />}
                </button>
              ))}
              {!addresses.length && (
                <p>Add an address in Swiggy, then refresh.</p>
              )}
              <button className="text" disabled={busy} onClick={editAddress}>
                Refresh saved addresses
              </button>
              <button
                className="primary"
                disabled={busy || !choice}
                onClick={() =>
                  task(async () => {
                    if (!choice) return;
                    const r = await api("delivery", {
                      addressId: choice.id,
                      addressLine: choice.address,
                      confirm: true,
                    });
                    V(r);
                    D(choice.id);
                    sessionStorage.setItem("address-" + uid, choice.id);
                    setConflict(undefined);
                    S(r.lines.length ? "Review cart" : "");
                  })
                }
              >
                {busy ? "Confirming address…" : "Confirm delivery address"}
              </button>
            </>
          )}
          {sheet === "Check Swiggy cart" && room?.host && conflict && (
            <>
              <p role="status">{conflict.reason}</p>
              {conflict.canSyncAddress && (
                <p>
                  Your food selections match. Only the delivery address needs to
                  be verified at Swiggy.
                </p>
              )}
              <div className="cart-compare-grid">
                <section className="cart-compare">
                  <strong>
                    Current Swiggy cart
                    {conflict.restaurant && " · " + conflict.restaurant}
                  </strong>
                  <span>
                    {conflict.address ||
                      (conflict.addressUnmapped
                        ? "A Swiggy address that is not in your saved list"
                        : "Swiggy did not return an address for this cart")}
                  </span>
                  {conflict.items.length ? (
                    conflict.items.map((item, i) => (
                      <small key={i}>{item}</small>
                    ))
                  ) : (
                    <small>
                      Items unavailable. Check your cart in Swiggy before
                      replacing it.
                    </small>
                  )}
                </section>
                <section className="cart-compare destination">
                  <strong>New cart · {room.kitchen}</strong>
                  <span>{room.address}</span>
                  {room.lines.map((l) => (
                    <small key={l.user + l.id}>
                      {l.qty} × {room.menu.find((d) => d.id === l.id)?.name}
                    </small>
                  ))}
                </section>
              </div>
              {conflict.canSyncAddress ? (
                <p>
                  Sync the matching items to your selected address, then verify
                  the new bill.
                </p>
              ) : conflict.kind === "unknown" ? (
                <p>
                  Open Swiggy Food and check the cart. If it has items, check
                  again or review replacement. Your Campus selections are saved.
                </p>
              ) : (
                <p>
                  To keep your current Swiggy items, finish that order in Swiggy
                  first. To use this room’s items, choose the replace option
                  below.
                </p>
              )}
              <div className="sheet-actions">
                {conflict.kind === "unknown" &&
                  !conflict.canSyncAddress &&
                  conflict.canCheckEmpty && (
                    <button
                      disabled={busy || remaining > 0}
                      className="primary"
                      onClick={() => S("Sync checked cart?")}
                    >
                      I checked Swiggy, it’s empty
                    </button>
                  )}
                {conflict.canSyncAddress && (
                  <button
                    disabled={busy || remaining > 0}
                    className="primary"
                    onClick={() =>
                      action("review", {
                        confirm: true,
                        addressSync: true,
                        fingerprint: conflict.key,
                      })
                    }
                  >
                    {busy ? "Moving cart…" : "Move cart to this address"}
                  </button>
                )}
                <button
                  disabled={busy || remaining > 0}
                  className={
                    conflict.canSyncAddress || conflict.kind === "unknown"
                      ? ""
                      : "primary"
                  }
                  onClick={() => action("review", { confirm: true })}
                >
                  {busy ? "Checking…" : "Check again"}
                </button>
                <button
                  className="text"
                  disabled={busy || remaining > 0}
                  onClick={editAddress}
                >
                  Change delivery address
                </button>
                {!conflict.canSyncAddress && (
                  <button
                    disabled={busy || remaining > 0}
                    className="text"
                    onClick={() => {
                      E("");
                      S("Replace Swiggy cart?");
                    }}
                  >
                    Replace existing items…
                  </button>
                )}
                {conflict.kind === "unknown" && connected && (
                  <button
                    disabled={busy || remaining > 0}
                    className="text"
                    onClick={() =>
                      task(async () =>
                        location.assign((await api("connect")).url),
                      )
                    }
                  >
                    Reconnect Swiggy
                  </button>
                )}
              </div>
            </>
          )}
          {sheet === "Sync checked cart?" && room?.host && conflict && (
            <>
              <p>
                Sync {room.kitchen} to <strong>{room.address}</strong> only if
                you verified the Swiggy Food cart is empty.
              </p>
              <p>
                Swiggy may clear existing items from another restaurant or
                change quantities. Continue only if you accept that risk. This
                won’t place an order.
              </p>
              <button
                disabled={busy || remaining > 0}
                onClick={() => S("Check Swiggy cart")}
              >
                Cancel
              </button>
              <button
                disabled={busy || remaining > 0}
                className="primary"
                onClick={() => {
                  S("Review cart");
                  action("review", {
                    confirm: true,
                    checkedEmpty: true,
                    fingerprint: conflict.key,
                  });
                }}
              >
                Accept and sync
              </button>
            </>
          )}
          {sheet === "Replace Swiggy cart?" && room?.host && conflict && (
            <>
              <p>
                This permanently clears the current Swiggy Food cart and syncs
                the items from {room?.kitchen} for{" "}
                <strong>{room?.address}</strong>. The old items will be lost
                even if sync fails. This won’t place an order.
              </p>
              <button
                disabled={busy || remaining > 0}
                onClick={() => {
                  S("");
                  E("");
                }}
              >
                Keep current cart
              </button>
              <button
                className="primary"
                disabled={busy || remaining > 0}
                onClick={() => {
                  S("Review cart");
                  action("review", {
                    confirm: true,
                    replace: true,
                    fingerprint: conflict.key,
                  });
                }}
              >
                {busy ? "Syncing…" : "Clear and sync"}
              </button>
            </>
          )}
          {sheet === "Review cart" && (
            <>
              <p>
                Deliver to <strong>{room?.address}</strong>
              </p>
              <button
                className="text"
                disabled={busy || remaining > 0}
                onClick={editAddress}
              >
                Change delivery address
              </button>
              <p>
                Sync checks the saved address and gets a live bill. You’ll
                confirm separately before replacing items or placing an order.
              </p>
              <button
                disabled={busy || remaining > 0}
                className="primary"
                onClick={() => action("review", { confirm: true })}
              >
                {busy ? (
                  <>
                    <LoaderCircle className="spin" size={18} /> Checking prices…
                  </>
                ) : (
                  "Sync and review"
                )}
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
              <button
                disabled={busy || remaining > 0}
                className={room.reviewOnly ? "primary" : "text"}
                onClick={() =>
                  task(async () => {
                    const proof = await api("verify", { confirm: true });
                    if (proof.verified && proof.total === bill.total)
                      S("Checkout verified");
                    else throw Error("The bill changed. Review it again.");
                  })
                }
              >
                {busy ? "Checking…" : "Verify COD without ordering"}
              </button>
              {room.reviewOnly ? (
                <p>Review-only mode is on. This server blocks purchases.</p>
              ) : (
                <>
                  <p>
                    You will owe the full {money(bill.total)}. This places a
                    real order.
                  </p>
                  <button
                    disabled={busy || remaining > 0}
                    className="primary"
                    onClick={() => action("place", { confirm: true })}
                  >
                    {busy
                      ? "Placing order…"
                      : "Confirm COD · " + money(bill.total)}
                  </button>
                </>
              )}
            </>
          )}
          {sheet === "Checkout verified" && (
            <>
              <p>
                Swiggy returned a matching address, items, total and cash on
                delivery option at the time of this check.
              </p>
              <strong>No order was submitted and no payment was made.</strong>
              <button onClick={() => S("")}>Back to cart</button>
            </>
          )}
          {msg}
        </Sheet>
      )}
      <footer>Swiggy Campus · Independent student prototype</footer>
    </main>
  );
}
