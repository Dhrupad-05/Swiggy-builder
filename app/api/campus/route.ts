import { campus } from "../../../lib/campus";
import { scan } from "../../../lib/ocr";
import { CartConflict } from "../../../lib/cart";
import { createClient } from "@supabase/supabase-js";
import { randomUUID } from "node:crypto";
import { ZodError } from "zod";
import { Issue } from "../../../lib/model";
import {
  ProviderError,
  connect,
  read,
  save,
  session,
  origin,
} from "../../../lib/swiggy";
import { run } from "../../../lib/rooms";
export const maxDuration = 60;
const MAX_BODY = 64 * 1024;
// Lightweight per-user limit. It protects one server process; a shared store is
// required for multi-instance deployments and is documented as a limitation.
const windows = new Map<string, number[]>();
function limited(uid: string, op: string) {
  const checkout = [
    "create",
    "delivery",
    "review",
    "place",
    "verify",
    "coupon",
    "coupons",
    "reconcile",
    "change",
  ];
  const sensitive = checkout.includes(op);
  uid += op === "scan" ? ":ocr" : sensitive ? ":checkout" : ":general";
  const limit = op === "scan" ? 6 : sensitive ? 40 : 180;
  const now = Date.now();
  const recent = (windows.get(uid) ?? []).filter((t) => now - t < 60000);
  if (recent.length >= limit) {
    windows.set(uid, recent);
    return Math.max(1, recent[0] + 60000 - now);
  }
  recent.push(now);
  windows.set(uid, recent);
  if (windows.size > 5000) {
    for (const [key, list] of windows)
      if (!list.some((t) => now - t < 60000)) windows.delete(key);
  }
  return 0;
}
function issueCode(message: string) {
  if (/Reconnect Swiggy/i.test(message)) return "SWIGGY_RECONNECT_REQUIRED";
  if (
    /saved address|delivery address|another address|payment options refer/i.test(
      message,
    )
  )
    return "ADDRESS_UNVERIFIED";
  if (/budget|payment|₹1,000|cash on delivery/i.test(message))
    return "PAYMENT_UNAVAILABLE";
  if (/cart|items|kitchen|restaurant|price/i.test(message))
    return "CART_SYNC_FAILED";
  return "REQUEST_REJECTED";
}
export async function POST(req: Request) {
  const requestId = randomUUID();
  const reply = (value: unknown, status = 200, retry = 0) =>
    Response.json(value, {
      status,
      headers: {
        "Cache-Control": "private, no-store",
        "X-Request-Id": requestId,
        ...(retry ? { "Retry-After": String(Math.ceil(retry / 1000)) } : {}),
      },
    });
  let op = "";
  try {
    if (req.headers.get("origin") !== origin)
      return reply(
        {
          error: "Check APP_ORIGIN and open that URL.",
          code: "ORIGIN_REJECTED",
        },
        403,
      );
    const jwt = req.headers.get("authorization")?.match(/^Bearer (.+)$/)?.[1];
    if (!jwt)
      return reply({ error: "Sign in first.", code: "AUTH_REQUIRED" }, 401);
    const auth = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
      { auth: { persistSession: false, autoRefreshToken: false } },
    );
    const {
      data: { user },
    } = await auth.auth.getUser(jwt);
    if (!user?.email_confirmed_at)
      return reply(
        {
          error: "Sign in with a verified email.",
          code: "AUTH_REQUIRED",
        },
        401,
      );
    const uid = user.id;
    const maxBytes =
      req.headers.get("x-menu-scan") === "1" ? 3600000 : MAX_BODY;
    const declared = Number(req.headers.get("content-length") || 0);
    if (declared > maxBytes)
      return reply(
        { error: "Request is too large.", code: "INVALID_INPUT" },
        413,
      );
    let text: string;
    try {
      text = await req.text();
    } catch {
      return reply(
        { error: "Check your input and try again.", code: "INVALID_INPUT" },
        400,
      );
    }
    if (Buffer.byteLength(text, "utf8") > maxBytes)
      return reply(
        { error: "Request is too large.", code: "INVALID_INPUT" },
        413,
      );
    let b: any;
    try {
      b = JSON.parse(text);
    } catch {
      return reply(
        { error: "Check your input and try again.", code: "INVALID_INPUT" },
        400,
      );
    }
    if (
      !b ||
      typeof b !== "object" ||
      Array.isArray(b) ||
      typeof b.op !== "string"
    )
      return reply(
        { error: "Check your input and try again.", code: "INVALID_INPUT" },
        400,
      );
    if (b.op !== "scan" && Buffer.byteLength(text) > MAX_BODY)
      return reply({ error: "Request too large." }, 413);
    op = b.op.slice(0, 40);
    const localWait = limited(uid, op);
    if (localWait)
      return reply(
        {
          error:
            "Campus request limit reached. Try again in " +
            Math.ceil(localWait / 1000) +
            "s.",
          retryAfterMs: localWait,
          code: "RATE_LIMITED",
        },
        429,
        localWait,
      );
    if (b.op === "scan") return reply(await scan(b.image));
    if (b.op === "connect") return reply(await connect(uid));
    if (b.op === "disconnect") {
      await save("food", {}, 0);
      await save("flow", {}, 0);
      return reply({});
    }
    const food = await read("food"),
      token = food?.uid === uid ? food?.token : undefined;
    if (b.op === "status") return reply({ connected: !!token });
    if (b.op === "campus")
      return reply(await campus(uid, b, session(token, "dineout")));
    return reply(await run(uid, b, session(token)));
  } catch (e) {
    if (e instanceof CartConflict)
      return reply(
        {
          error: e.message,
          code: "CART_CONFLICT",
          kind: e.kind,
          canSyncAddress: e.canSyncAddress,
          cartConflict: e.fingerprint,
          preview: e.preview,
        },
        409,
      );
    if (e instanceof ProviderError) {
      console.warn(
        JSON.stringify({
          event: "provider_error",
          source: e.source,
          tool: e.tool,
          estimated: e.estimated,
          requestId,
          code: e.code,
          retryAfterMs: e.retryAfterMs,
        }),
      );
      const status =
        e.code === "SWIGGY_RECONNECT_REQUIRED"
          ? 401
          : e.code === "PROVIDER_RATE_LIMITED"
            ? 429
            : e.code === "PROVIDER_TIMEOUT"
              ? 504
              : 502;
      return reply(
        {
          error: e.message,
          code: e.code,
          retryAfterMs: e.retryAfterMs,
          source: e.source,
          tool: e.tool,
          estimated: e.estimated,
        },
        status,
        e.retryAfterMs,
      );
    }
    if (e instanceof Issue)
      return reply({ error: e.message, code: issueCode(e.message) }, 400);
    if (e instanceof ZodError)
      return reply(
        { error: "Check your input and try again.", code: "INVALID_INPUT" },
        400,
      );
    const database = String((e as Error)?.name).includes("Prisma");
    console.error(
      JSON.stringify({
        event: "campus_api_error",
        requestId,
        op,
        database,
        error: e instanceof Error ? e.name : "Unknown",
      }),
    );
    return reply(
      {
        error: database
          ? "Room storage unavailable. Check the database connection and migration."
          : "Service unavailable. Check your connection and refresh.",
        code: database ? "DATABASE_UNAVAILABLE" : "SERVICE_UNAVAILABLE",
      },
      503,
    );
  }
}
