import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
const boundedFetch = (url, opts = {}) =>
  fetch(url, {
    ...opts,
    signal: AbortSignal.any([
      AbortSignal.timeout(12000),
      ...(opts.signal ? [opts.signal] : []),
    ]),
  });
const sessions = new Map();
function clearExpired() {
  for (const [k, v] of sessions) if (v.until <= Date.now()) sessions.delete(k);
}
setInterval(clearExpired, 60000).unref();
export function provider(redirectUrl) {
  const data = {};
  return {
    redirectUrl,
    clientMetadata: {
      client_name: "KIIT Campus food demo",
      redirect_uris: [redirectUrl],
      grant_types: ["authorization_code", "refresh_token"],
      response_types: ["code"],
      token_endpoint_auth_method: "none",
      scope: "mcp:tools",
    },
    state: () => (data.nonce = randomUUID()),
    valid: (n) => !!n && data.nonce === n,
    clientInformation: () => data.client,
    saveClientInformation: (v) => {
      data.client = v;
    },
    tokens: () => data.tokens,
    saveTokens: (v) => {
      data.tokens = {
        ...v,
        refresh_token: v.refresh_token ?? data.tokens?.refresh_token,
      };
      data.expiry = v.expires_in ? Date.now() + v.expires_in * 1000 : Infinity;
    },
    expiresSoon: () => data.expiry < Date.now() + 30000,
    invalidateCredentials: (scope) => {
      if (scope === "all" || scope === "tokens") {
        delete data.tokens;
        delete data.expiry;
      }
      if (scope === "all" || scope === "client") delete data.client;
      if (scope === "all" || scope === "verifier") delete data.pkce;
    },
    redirectToAuthorization: (url) => {
      if (url.origin !== "https://mcp.swiggy.com") throw Error();
      data.redirect = url.href;
    },
    redirect: () => data.redirect,
    saveCodeVerifier: (v) => {
      data.pkce = v;
    },
    codeVerifier: () => data.pkce,
  };
}
import Ajv from "ajv";
import { throttle } from "./backend/account.js";
const validId = (x) => typeof x === "string" && x.trim() && x.length <= 200;
export function operation(
  op,
  q,
  addressId,
  { latitude, longitude, restaurantId, orderId, page = 1, offset = 0 } = {},
) {
  if (
    (addressId && !validId(addressId)) ||
    !Number.isSafeInteger(page) ||
    page < 1 ||
    !Number.isSafeInteger(offset) ||
    offset < 0
  )
    throw Error("input");
  if (op === "addresses") return ["get_addresses", { page }];
  if (op === "cart" && addressId) return ["get_food_cart", { addressId }];
  if (op === "coupons" && addressId && validId(restaurantId))
    return ["fetch_food_coupons", { restaurantId, addressId }];
  if (op === "track") return ["track_food_order", {}];
  if (op === "status" && validId(orderId))
    return ["get_food_delivery_status", { orderId }];
  const loc =
    addressId && op !== "dineout" ? { addressId } : { latitude, longitude };
  if (
    !loc.addressId &&
    !(
      Number.isFinite(latitude) &&
      Math.abs(latitude) <= 90 &&
      Number.isFinite(longitude) &&
      Math.abs(longitude) <= 180
    )
  )
    throw Error("location");
  if (op === "restaurant" && validId(restaurantId))
    return ["get_restaurant_menu", { ...loc, restaurantId, page }];
  const name = new Map([
    ["food", "search_restaurants"],
    ["menu", "search_menu"],
    ["dineout", "search_restaurants_dineout"],
  ]).get(op);
  if (!name || typeof q !== "string" || !q.trim() || q.length > 80)
    throw Error("input");
  return [name, { ...loc, query: q.trim(), ...(offset ? { offset } : {}) }];
}
export async function callReadOnly(client, op, q, addressId, params) {
  const [name, args] = operation(op, q, addressId, params);
  if (client.listTools) {
    let cursor, tool;
    for (let i = 0; i < 5; i++) {
      const r = await client.listTools({ cursor }, { timeout: 6000 });
      tool = r.tools.find((x) => x.name === name);
      cursor = r.nextCursor;
      if (tool || !cursor) break;
    }
    if (!tool || tool.annotations?.destructiveHint === true)
      throw Error("unsupported");
    const schema = { ...tool.inputSchema };
    delete schema.$schema;
    if (
      !new Ajv({ strict: false, validateFormats: false }).validate(schema, args)
    )
      throw Error("schema");
  }
  const result = await client.callTool({ name, arguments: args }, undefined, {
    timeout: 12000,
  });
  if (result.isError) throw Error("rejected");
  if (result.structuredContent && Object.keys(result.structuredContent).length)
    return result.structuredContent;
  return (result.content || [])
    .filter((x) => x.type === "text")
    .map((x) => {
      try {
        return JSON.parse(x.text);
      } catch {
        return null;
      }
    });
}
export async function bridge(req, res, url, port) {
  const origin = "http://localhost:" + port;
  const json = (status, body) => {
    res
      .writeHead(status, { "Content-Type": "application/json" })
      .end(JSON.stringify(body));
  };
  const go = (location) => res.writeHead(302, { location }).end();
  if (
    req.headers.host !== "localhost:" + port ||
    (req.headers["sec-fetch-site"] === "cross-site" &&
      url.pathname != "/api/callback")
  )
    return json(403, { error: "Open via localhost." });
  const id = req.headers.cookie?.match(/(?:^|; )campusId=([\w-]+)/)?.[1];
  clearExpired();
  let session = sessions.get(id);
  const param = (k) => url.searchParams.get(k),
    api = url.pathname.slice(5);
  try {
    if (api === "connect") {
      throttle("connect" + req.socket.remoteAddress, 10);
      const key = randomUUID(),
        p = provider(origin + "/api/callback");
      const channel = param("channel") === "dineout" ? "dineout" : "food";
      const serverUrl = "https://mcp.swiggy.com/" + channel;
      sessions.delete(id);
      sessions.set(key, { until: Date.now() + 1800000, p, channel, serverUrl });
      res.setHeader(
        "Set-Cookie",
        "campusId=" + key + "; HttpOnly; SameSite=Lax; Path=/api; Max-Age=1800",
      );
      await auth(p, { fetchFn: boundedFetch, serverUrl, scope: "mcp:tools" });
      if (!p.redirect()) throw Error();
      return go(p.redirect());
    }
    if (api === "status")
      return json(200, { channel: session?.ready ? session.channel : null });
    if (api === "disconnect") {
      sessions.delete(id);
      res.setHeader(
        "Set-Cookie",
        "campusId=; HttpOnly; SameSite=Lax; Path=/api; Max-Age=0",
      );
      return go("/");
    }
    if (!session)
      return json(401, { error: "Connect to Swiggy on localhost first." });
    const { p, serverUrl, channel } = session;
    if (api === "callback") {
      if (!p.valid(param("state")) || !param("code") || session.ready)
        return json(400, { error: "Invalid sign-in response" });
      p.state();
      session.ready =
        (await auth(p, {
          fetchFn: boundedFetch,
          serverUrl,
          authorizationCode: param("code"),
        })) === "AUTHORIZED";
      return go(session.ready ? "/?linked" : "/?failed");
    }
    if (
      api !== "read" ||
      req.method !== "POST" ||
      req.headers.origin !== origin ||
      !session.ready
    )
      return json(403, { error: "Sign-in required" });
    let raw = "";
    req.setEncoding("utf8");
    for await (const chunk of req) {
      raw += chunk;
      if (Buffer.byteLength(raw) > 2048)
        return json(413, { error: "Request too large" });
    }
    throttle("reads" + id, 30);
    if (session.busy)
      return json(429, { error: "A lookup is still running. Retry shortly." });
    const params = JSON.parse(raw);
    if (!params || Array.isArray(params) || typeof params !== "object")
      return json(400, { error: "Invalid request." });
    const { op, q, addressId } = params;
    const start = Date.now();
    if (channel !== (op === "dineout" ? "dineout" : "food")) throw Error();
    const [tool] = operation(op, q, addressId, params);
    session.busy = true;
    const client = new Client({ name: "campus-food", version: "1.0.0" });
    try {
      if (
        p.expiresSoon() &&
        (!p.tokens()?.refresh_token ||
          (await auth(p, { serverUrl, fetchFn: boundedFetch })) !==
            "AUTHORIZED")
      ) {
        session.ready = false;
        return json(401, { error: "Session expired. Reconnect." });
      }
      await client.connect(
        new StreamableHTTPClientTransport(new URL(serverUrl), {
          authProvider: p,
          fetch: boundedFetch,
        }),
      );
      const data = project(
        op,
        await callReadOnly(client, op, q, addressId, params),
      );
      if (sessions.get(id) !== session || session.until <= Date.now())
        return json(401, { error: "Session expired." });
      return json(200, {
        ...data,
        tool,
        latency: Date.now() - start,
        at: new Date().toISOString(),
      });
    } finally {
      session.busy = false;
      await client.close();
    }
  } catch (e) {
    if (res.writableEnded) return;
    if (["connect", "callback"].includes(api)) return go("/?failed");
    const reason = {
      location: "Choose a saved address or map pin.",
      input: "Check request fields.",
      unsupported: "Tool unavailable on this service.",
      schema: "Provider schema changed.",
      rejected: "Provider rejected request.",
      TimeoutError: "Request timed out.",
    }[e.message];
    const code =
      e.status || e.code || (e.name === "UnauthorizedError" ? 401 : 0);
    if (session && code === 401) session.ready = false;
    return json(code === 429 ? 429 : 401 === code ? 401 : reason ? 400 : 502, {
      error:
        code === 429
          ? "Rate limit. Retry later."
          : code === 401
            ? "Session expired. Reconnect."
            : reason || "Lookup failed. Check access or reconnect.",
    });
  }
}
const scalar = (v) =>
  ["string", "number", "boolean"].includes(typeof v)
    ? String(v).slice(0, 500)
    : undefined;
function listing(x, category) {
  const rating = scalar(x.rating?.value ?? x.avgRating ?? x.rating);
  const eta = x.deliveryTimeMinutes ?? x.deliveryTime;
  const price = scalar(x.price?.rupees ?? x.price?.amount ?? x.price);
  const units = scalar(
    x.price?.currency ??
      x.currency ??
      (x.price?.rupees != null ? "INR" : undefined),
  );
  const image = scalar(x.imageUrl);
  return {
    id: scalar(x.menu_item_id ?? x.id),
    restaurantId: scalar(x.restaurant_id ?? x.restaurantId),
    category: scalar(x.category ?? category),
    name: scalar(x.name ?? x.restaurantName ?? x.title) || "Unnamed",
    image: /^https:\/\/(?:[\w-]+\.)*swiggy\.com\//.test(image)
      ? image
      : undefined,
    price,
    units,
    eta: Number.isFinite(eta) ? eta : undefined,
    point:
      Number.isFinite(x.latitude) &&
      Number.isFinite(x.longitude) &&
      Math.abs(x.latitude) <= 90 &&
      Math.abs(x.longitude) <= 180
        ? [x.latitude, x.longitude]
        : undefined,
    detail: [
      category,
      x.restaurant_name,
      x.locality || x.area || x.areaName,
      x.distance,
      Number.isFinite(x.distanceKm) ? x.distanceKm + " km" : "",
      x.deliveryTimeRange || (Number.isFinite(eta) ? eta + " min" : ""),
      x.costForTwo,
      x.description,
      x.availabilityStatus,
      x.inStock === 0 || x.inStock === false ? "Unavailable" : "",
      rating ? "★ " + rating : "",
      x.offer,
      x.offers?.[0]?.offerTitle,
      x.hasVariants ? "Variants" : "",
      x.hasAddons ? "Add-ons" : "",
      x.isVeg === true ? "Veg" : x.isVeg === false ? "Non-veg" : "",
      price ? price + " " + (units || "(unit unknown)") : "",
      x.applicable === false ? "Ineligible" : "",
    ]
      .filter((x) => typeof x === "string" && x)
      .join(" · ")
      .slice(0, 1500),
  };
}
function categoryRows(c) {
  return [
    ...(c.items ?? c.dishes ?? []).map((x) => listing(x, c.title)),
    ...(
      c.categories ??
      c.subcategories ??
      c.subCategories ??
      c.nestedCategories ??
      []
    ).flatMap(categoryRows),
  ];
}
// Project only fields used by the display. Never forward raw account or payment data.
export function project(op, payload) {
  const roots = Array.isArray(payload) ? payload : [payload];
  if (roots.some((x) => x?.success === false)) throw Error("rejected");
  const objects = roots
    .map((x) => x?.data?.data ?? x?.data ?? x)
    .filter((x) => x && typeof x === "object");
  if (op === "cart") {
    const cart = objects.find((x) => x.pricing || x.items || x.to_pay != null);
    if (!cart) return { rows: [], unrecognised: true };
    const amount = cart.pricing?.to_pay ?? cart.to_pay;
    return {
      rows: (cart.items || []).map((x) => ({
        name: scalar(x.name),
        detail: "Quantity " + x.quantity,
      })),
      to_pay:
        typeof amount === "object"
          ? {
              currency: scalar(amount?.currency),
              rupees: Number.isFinite(amount?.rupees)
                ? amount.rupees
                : undefined,
            }
          : amount,
    };
  }

  let known = false,
    rows = [];
  for (const x of objects) {
    const values = Array.isArray(x)
      ? x
      : ({
          addresses: x.addresses,
          menu: x.items,
          restaurant: x.categories,
          food: x.restaurants,
          dineout: x.restaurants,
          coupons: x.coupon_sections,
          track: x.orders,
          status: x.disabled !== undefined || "deliveryBy" in x ? [x] : null,
        }[op] ?? (x.id ? [x] : null));
    if (!Array.isArray(values)) continue;
    known = true;
    if (op === "restaurant") rows.push(...values.flatMap(categoryRows));
    else if (op === "coupons")
      rows.push(...values.flatMap((c) => c.coupons.map((v) => listing(v))));
    else if (op === "addresses")
      rows.push(
        ...values.map((v, i) => ({
          id: scalar(v.id ?? v.addressId),
          name:
            (["Home", "Work", "Other", "HOME", "WORK"].includes(
              v.addressCategory,
            )
              ? v.addressCategory
              : "Saved address") +
            " · " +
            (i + 1),
        })),
      );
    else if (op === "track" || op === "status")
      rows.push(
        ...values.map((v) => ({
          name: scalar(v.orderStatus) || "Delivery",
          id: scalar(v.orderId),
          detail: v.disabled
            ? "ETA disabled"
            : scalar(v.etaText) ||
              (Number.isFinite(v.deliveryBy)
                ? new Date(v.deliveryBy).toISOString()
                : "ETA unavailable"),
        })),
      );
    else
      rows.push(
        ...values.map((v) => listing(v)),
        ...(x.dishes || []).map((v) => listing(v, v.category)),
      );
  }
  const root = objects[0];
  return {
    rows: rows.slice(0, 200),
    unrecognised: !known,
    nextOffset: Number.isSafeInteger(root?.nextOffset)
      ? root.nextOffset
      : undefined,
    more: !!(root?.hasMore || root?.pagination?.hasMore),
  };
}
