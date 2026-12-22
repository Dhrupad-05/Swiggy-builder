import { emptyMessage } from "./cart";
import { cookies } from "next/headers";
import {
  randomBytes,
  createHash,
  createCipheriv,
  createDecipheriv,
} from "node:crypto";
import { check, Issue, type Dish } from "./model";
export const origin = process.env.APP_ORIGIN!;
const root = "https://mcp.swiggy.com",
  redirect_uri = origin + "/api/callback";
const key = () => Buffer.from(process.env.COOKIE_KEY!, "hex");
export type ProviderCode =
  | "SWIGGY_RECONNECT_REQUIRED"
  | "PROVIDER_RATE_LIMITED"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_TIMEOUT"
  | "INVALID_RESPONSE";
export class ProviderError extends Issue {
  tool?: string;
  source?: "http" | "rpc" | "tool" | "cooldown";
  estimated?: boolean;
  constructor(
    message: string,
    readonly code: ProviderCode,
    readonly transient = false,
    readonly retryAfterMs = 0,
  ) {
    super(message);
  }
}
function rateError(value?: unknown, source: ProviderError["source"] = "tool") {
  const raw = String(value ?? "").trim();
  const ms = /^\d+(?:\.\d+)?$/.test(raw)
    ? Number(raw) * 1000
    : Date.parse(raw) - Date.now();
  const e = new ProviderError(
    "Swiggy is busy. Wait before trying again.",
    "PROVIDER_RATE_LIMITED",
    false,
    Number.isFinite(ms) && ms > 0 ? Math.ceil(ms) : 60000,
  );
  e.estimated = !(Number.isFinite(ms) && ms > 0);
  e.source = source;
  return e;
}
function checkLimit(error: any, source: ProviderError["source"] = "tool") {
  if (!error) return;
  const message = String(error.message ?? error);
  if (
    Number(error.code) === 429 ||
    /too many requests|rate[ _-]?limit|request limit (?:reached|exceeded)|swiggy limit reached|quota exceeded/i.test(
      message,
    )
  )
    throw rateError(
      error.data?.retryAfter ??
        error.data?.retry_after ??
        error.retryAfter ??
        error.retry_after,
      source,
    );
}
export async function save(name: string, value: object, seconds: number) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(name));
  const payload = Buffer.concat([
    iv,
    c.update(JSON.stringify({ ...value, exp: Date.now() + seconds * 1000 })),
    c.final(),
    c.getAuthTag(),
  ]);
  (await cookies()).set(name, payload.toString("base64url"), {
    httpOnly: true,
    sameSite: "lax",
    secure: origin.startsWith("https:"),
    path: "/api",
    maxAge: seconds,
  });
}
export async function read(name: string) {
  try {
    const b = Buffer.from((await cookies()).get(name)!.value, "base64url");
    const c = createDecipheriv("aes-256-gcm", key(), b.subarray(0, 12));
    c.setAAD(Buffer.from(name));
    c.setAuthTag(b.subarray(-16));
    const val = JSON.parse(
      Buffer.concat([c.update(b.subarray(12, -16)), c.final()]).toString(),
    );
    if (val.exp > Date.now()) return val;
  } catch {
    return;
  }
}
// Streamable HTTP servers may answer with JSON or an SSE stream. Parse both,
// keeping the JSON-RPC response and never treating prose as data.
export function parseSse(text: string) {
  const messages = text
    .split(/\r?\n/)
    .filter((line) => line.startsWith("data:"))
    .map((line) => line.slice(5).trim())
    .filter(Boolean);
  let last: any;
  for (const message of messages) {
    try {
      const value = JSON.parse(message);
      last = value;
      if (value?.result !== undefined || value?.error !== undefined)
        return value;
    } catch {}
  }
  return last;
}
async function post(
  path: string,
  body: object,
  token?: string,
  timeoutMs = 15000,
) {
  let res: Response;
  try {
    res = await fetch(root + path, {
      method: "POST",
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(timeoutMs),
      headers: {
        "Content-Type": "application/json",
        Accept: "application/json, text/event-stream",
        ...(token
          ? {
              Authorization: "Bearer " + token,
              "MCP-Protocol-Version": "2025-06-18",
            }
          : {}),
      },
      body: JSON.stringify(body),
    });
  } catch (e) {
    const name = (e as Error)?.name;
    if (name === "TimeoutError" || name === "AbortError")
      throw new ProviderError(
        "Swiggy did not respond in time. Try again.",
        "PROVIDER_TIMEOUT",
        true,
      );
    throw new ProviderError(
      "Could not reach Swiggy. Check your connection and try again.",
      "PROVIDER_UNAVAILABLE",
      true,
    );
  }
  if (res.status === 401)
    throw new ProviderError(
      "Reconnect Swiggy to continue.",
      "SWIGGY_RECONNECT_REQUIRED",
    );
  if (res.status === 429)
    throw rateError(res.headers.get("retry-after"), "http");
  if (!res.ok)
    throw new ProviderError(
      "Swiggy could not complete this request. Check your connection and try again.",
      "PROVIDER_UNAVAILABLE",
      res.status >= 500 || res.status === 408,
    );
  if (res.status === 202 || res.status === 204) return;
  const text = await res.text();
  if (!text) return;
  const type = res.headers.get("content-type") || "";
  if (type.includes("text/event-stream")) return parseSse(text);
  try {
    return JSON.parse(text);
  } catch {
    throw new ProviderError(
      "Swiggy returned an unreadable response. Try again.",
      "INVALID_RESPONSE",
    );
  }
}
export async function connect(uid: string) {
  const client_id =
    process.env.SWIGGY_CLIENT_ID ||
    (
      await post("/auth/register", {
        client_name: "Swiggy Campus",
        redirect_uris: [redirect_uri],
        grant_types: ["authorization_code"],
        response_types: ["code"],
        scope: "mcp:tools",
        token_endpoint_auth_method: "none",
      })
    )?.client_id;
  check(client_id, "Swiggy registration failed.");
  const state = randomBytes(32).toString("base64url"),
    verifier = randomBytes(32).toString("base64url");
  await save("flow", { uid, state, verifier, client_id }, 600);
  return {
    url:
      root +
      "/auth/authorize?" +
      new URLSearchParams({
        response_type: "code",
        client_id,
        redirect_uri,
        scope: "mcp:tools",
        state,
        code_challenge_method: "S256",
        code_challenge: createHash("sha256")
          .update(verifier)
          .digest("base64url"),
      }),
  };
}
export async function complete(q: URLSearchParams) {
  const f = await read("flow");
  check(f && q.get("state") === f.state && q.get("code"), "Invalid callback.");
  await save("flow", {}, 0);
  const t = await post("/auth/token", {
    client_id: f.client_id,
    grant_type: "authorization_code",
    redirect_uri,
    code: q.get("code"),
    code_verifier: f.verifier,
  });
  check(t?.access_token, "No Swiggy token.");
  await save(
    "food",
    { uid: f.uid, token: t.access_token },
    Math.min(t.expires_in || 3600, 86400),
  );
}
// The Food cart has its own "data" field. Keep its sibling address and
// payment metadata whether the MCP server returns an envelope or a flat cart.
const WRAPPER_KEYS = [
  "data",
  "cart",
  "food_cart",
  "foodCart",
  "cartData",
  "cart_data",
  "payload",
  "result",
];
const CART_SIGNALS = [
  "items",
  "cartItems",
  "cart_items",
  "lineItems",
  "pricing",
  "restaurant",
  "item_count",
  "itemCount",
  "total_items",
  "is_empty",
  "isEmpty",
  "offers",
  "modifier_issue",
];
const CART_KEYS = [
  ...CART_SIGNALS,
  "cart_id",
  "result",
  "status",
  "code",
  "message",
  "statusMessage",
];
export function foodCart(raw: any) {
  const layers: any[] = [];
  const seen = new Set<any>();
  // Walk documented and common wrapper keys. Some responses put the cart under
  // data.cart or data.data; collect metadata (addressId, payment options) from
  // every wrapper layer.
  const queue: [any, number][] = [[raw, 0]];
  while (queue.length) {
    const [node, depth] = queue.shift()!;
    if (
      !node ||
      typeof node !== "object" ||
      Array.isArray(node) ||
      seen.has(node) ||
      depth > 5
    )
      continue;
    seen.add(node);
    check(
      node.success !== false && !node.error,
      "Swiggy could not read your cart. Try refreshing it.",
    );
    layers.push(node);
    for (const key of WRAPPER_KEYS) {
      const child = node[key];
      if (child && typeof child === "object" && !Array.isArray(child))
        queue.push([child, depth + 1]);
    }
  }
  check(layers.length, "Unexpected Swiggy cart format.");
  const score = (node: any) =>
    CART_SIGNALS.filter((k) => node[k] !== undefined && node[k] !== null)
      .length;
  let cartNode: any;
  let best = 0;
  for (const layer of layers) {
    const s = score(layer);
    if (s > best) {
      best = s;
      cartNode = layer;
    }
  }
  const ids = layers
    .flatMap((x) => [
      x.addressId,
      x.address_id,
      x.deliveryAddressId,
      x.delivery_address_id,
    ])
    .filter((x) => x != null && x !== "");
  check(
    ids.every(
      (x) =>
        (typeof x === "string" || Number.isSafeInteger(x)) &&
        String(x) === String(ids[0]),
    ),
    "Swiggy returned conflicting addresses. Check your delivery address.",
  );
  // Payment options may echo our input. They can veto a mismatch but
  // cannot supply a missing cart address.
  const echoes = layers.flatMap((x) => [
    x.paymentOptions?.addressId,
    x.payment_options?.addressId,
    x.payment_options?.address_id,
  ]);
  check(
    !ids.length ||
      echoes.every(
        (x) => x == null || x === "" || String(x) === String(ids[0]),
      ),
    "Swiggy returned conflicting addresses. Check your delivery address.",
  );
  const details = Object.assign({}, ...layers);
  const payload: any = { ...(cartNode ?? {}) };
  for (const field of CART_KEYS) {
    if (payload[field] === undefined && details[field] !== undefined)
      payload[field] = details[field];
  }
  const shape = layers.map((layer) =>
    Object.keys(layer)
      .slice(0, 30)
      .map((k) => {
        const v = layer[k];
        return (
          k +
          ":" +
          (v === null
            ? "null"
            : Array.isArray(v)
              ? "array"
              : typeof v === "object"
                ? "object"
                : typeof v)
        );
      })
      .join(","),
  );
  return {
    data: payload,
    addressId: ids.length ? String(ids[0]) : undefined,
    availablePaymentMethods:
      details.availablePaymentMethods ??
      details.available_payment_methods ??
      details.payment_options?.allMethods ??
      details.allMethods,
    paymentOptions: details.paymentOptions ?? details.payment_options,
    shape,
  };
}
export function unwrap(r: any, name?: string) {
  let v = r?.structuredContent;
  if (!v || !Object.keys(v).length) {
    try {
      v = JSON.parse(r.content[0].text);
    } catch {}
  }
  checkLimit(v?.error);
  if (
    r?.isError ||
    v?.success === false ||
    !v ||
    name === "get_food_cart" ||
    v?.message ||
    v?.data?.message
  ) {
    checkLimit(v?.message);
    checkLimit(v?.data?.message);
    checkLimit(v?.data?.gpoError ?? v?.gpoError);
    checkLimit(v?.data?.data?.result ?? v?.data?.result ?? v?.result);
    if (r?.isError || !v || v.success === false || !v?.data?.data?.items)
      checkLimit(r?.content?.[0]?.text);
  }
  if (
    name === "get_food_cart" &&
    !r?.isError &&
    !v?.error &&
    v?.success !== false &&
    emptyMessage(r?.content?.[0]?.text)
  ) {
    v = { ...v, message: r.content[0].text };
  }
  check(
    !r?.isError && v && v.success !== false && !v.error,
    String(
      v?.error?.message ||
        r?.content?.[0]?.text ||
        "Swiggy returned no usable data.",
    ).slice(0, 200),
  );
  if (name === "get_food_cart") return foodCart(v);
  if (name === "flush_food_cart") return { ...v, ...v.data };
  return v.success === true && v.data !== undefined ? v.data : v;
}
// Only these tools are safe to retry after a transient failure. Cart mutations,
// coupon changes and order placement are never retried automatically.
const READ_TOOLS = new Set([
  "get_addresses",
  "search_restaurants",
  "get_restaurant_menu",
  "search_menu",
  "search_restaurants_dineout",
  "get_food_cart",
  "get_payment_options",
  "fetch_food_coupons",
  "get_food_orders",
  "get_food_order_details",
  "get_food_delivery_status",
  "track_food_order",
]);
// One initialize handshake per signed-in user token, not per API request.
const initialized = ((globalThis as any).campusMcpSessions ??= new Map<
  string,
  number
>()) as Map<string, number>;
function tokenKey(token: string) {
  return createHash("sha256").update(token).digest("hex");
}
function rememberSession(token: string) {
  const now = Date.now();
  if (initialized.size > 1000) {
    for (const [key, at] of initialized)
      if (now - at > 24 * 60 * 60 * 1000) initialized.delete(key);
  }
  initialized.set(tokenKey(token), now);
  if (initialized.size > 1000)
    initialized.delete(initialized.keys().next().value!);
}
const cooldowns = new Map<
  string,
  { until: number; estimated?: boolean; tool?: string }
>();
const starting = new Map<string, Promise<void>>();
const searches = new Map<string, { until: number; result: Promise<any> }>();
export function session(token?: string, channel: "food" | "dineout" = "food") {
  const identity = channel + ":" + (token || "");
  const key = tokenKey(identity);
  let id = 0;
  function guard() {
    const block = cooldowns.get(key);
    if (block && block.until > Date.now()) {
      const error = rateError((block.until - Date.now()) / 1000, "cooldown");
      error.tool = block.tool;
      error.estimated = block.estimated;
      throw error;
    }
    cooldowns.delete(key);
  }
  async function rpc(
    method: string,
    params: object,
    notify = false,
    timeoutMs = 15000,
  ) {
    check(token, "Connect your Swiggy account first.");
    guard();
    const response = await post(
      "/" + channel,
      { jsonrpc: "2.0", method, params, ...(notify ? {} : { id: ++id }) },
      token,
      timeoutMs,
    ).catch((error) => {
      if (error instanceof ProviderError && method !== "tools/call")
        error.tool = method;
      throw error;
    });
    if (notify) return;
    if (response?.error) {
      const code = Number(response.error.code),
        message = String(response.error.message || "").slice(0, 200);
      checkLimit(response.error, "rpc");
      if (code === -32001)
        throw new ProviderError(
          "Reconnect Swiggy to continue.",
          "SWIGGY_RECONNECT_REQUIRED",
        );
      if (
        code === -32000 &&
        (response.error.data?.retryAfter ||
          response.error.data?.retry_after ||
          /too many requests/i.test(message))
      )
        throw rateError(
          response.error.data?.retryAfter ?? response.error.data?.retry_after,
          "rpc",
        );
      if (code === -32000 && /busy|try (again )?later/i.test(message))
        throw new ProviderError(
          "Swiggy is temporarily unavailable. Try again later.",
          "PROVIDER_UNAVAILABLE",
        );
      if (code === -32603 || /timeout/i.test(message))
        throw new ProviderError(
          code === -32603
            ? "Swiggy could not complete this request. Check your connection and try again."
            : "Swiggy did not respond in time. Try again.",
          code === -32603 ? "PROVIDER_UNAVAILABLE" : "PROVIDER_TIMEOUT",
          true,
        );
      throw new Issue(
        String(message || "Swiggy tool unavailable. Reconnect and try again."),
      );
    }
    check(
      response?.result,
      "Swiggy tool unavailable. Reconnect and try again.",
    );
    return response.result;
  }
  async function initialize() {
    await rpc("initialize", {
      protocolVersion: "2025-06-18",
      clientInfo: { name: "campus", version: "1.0" },
      capabilities: {},
    });
    await rpc("notifications/initialized", {}, true);
    if (token) rememberSession(identity);
  }
  async function execute(name: string, args: object) {
    guard();
    if (!initialized.has(key)) {
      if (!starting.has(key))
        starting.set(
          key,
          initialize()
            .catch((error) => {
              if (error instanceof ProviderError) error.tool ??= "initialize";
              throw error;
            })
            .finally(() => {
              starting.delete(key);
            }),
        );
      await starting.get(key);
    }
    const timeoutMs = name === "place_food_order" ? 25000 : 15000;
    for (let attempt = 0; ; attempt++) {
      try {
        return unwrap(
          await rpc("tools/call", { name, arguments: args }, false, timeoutMs),
          name,
        );
      } catch (e) {
        if (
          READ_TOOLS.has(name) &&
          e instanceof ProviderError &&
          e.transient &&
          attempt < 1 &&
          e.code !== "PROVIDER_RATE_LIMITED" &&
          e.code !== "PROVIDER_TIMEOUT"
        ) {
          const wait = Math.min(
            (e.retryAfterMs || 400 * 2 ** attempt) + Math.random() * 250,
            10000,
          );
          await new Promise((resolve) => setTimeout(resolve, wait));
          continue;
        }
        throw e;
      }
    }
  }
  return async (name: string, args: object = {}) => {
    if (process.env.SWIGGY_REVIEW_ONLY === "true")
      check(
        !["place_food_order", "confirm_order", "cancel_food_order"].includes(
          name,
        ),
        "Purchase disabled in review-only mode.",
      );
    const cacheKey =
      name === "search_restaurants"
        ? tokenKey(key + JSON.stringify(args))
        : null;
    try {
      if (!cacheKey) return await execute(name, args);
      const hit = searches.get(cacheKey);
      if (hit && hit.until > Date.now()) return await hit.result;
      const result = execute(name, args);
      if (searches.size >= 200) searches.delete(searches.keys().next().value!);
      searches.set(cacheKey, { until: Date.now() + 60000, result });
      try {
        return await result;
      } catch (error) {
        searches.delete(cacheKey);
        throw error;
      }
    } catch (error) {
      if (
        error instanceof ProviderError &&
        error.code === "PROVIDER_RATE_LIMITED"
      ) {
        error.tool ??= name;
        if (error.source !== "cooldown") {
          if (cooldowns.size >= 2000)
            cooldowns.delete(cooldowns.keys().next().value!);
          const until = Date.now() + error.retryAfterMs;
          if (until > (cooldowns.get(key)?.until ?? 0))
            cooldowns.set(key, {
              until,
              estimated: error.estimated,
              tool: error.tool,
            });
        }
      }
      throw error;
    }
  };
}
export function dishes(raw: any): Dish[] {
  const out = new Map<string, Dish>();
  function collect(c: any) {
    if (!c || typeof c !== "object") return;
    for (const i of Array.isArray(c.items) ? c.items : []) {
      if (!i || !i.id || !i.name || !Number.isFinite(i.price)) continue;
      out.set(String(i.id), {
        id: String(i.id),
        name: i.name,
        price: Math.round(i.price * 100),
        section: c.title,
        veg: i.isVeg,
        image: i.imageUrl,
        available: !!i.inStock && !i.hasVariants && i.price > 0,
      });
    }
    if (Array.isArray(c.subcategories)) c.subcategories.forEach(collect);
  }
  if (Array.isArray(raw?.categories)) raw.categories.forEach(collect);
  return [...out.values()];
}
