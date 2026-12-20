import { randomUUID } from "node:crypto";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { StreamableHTTPClientTransport } from "@modelcontextprotocol/sdk/client/streamableHttp.js";
import { auth } from "@modelcontextprotocol/sdk/client/auth.js";
const sessions = new Map();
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
      data.tokens = v;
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
export function operation(op, q, addressId) {
  const loc = { latitude: 20.353, longitude: 85.819 };
  if (op === "addresses") return ["get_addresses", {}];
  if (op === "cart" && addressId) return ["get_food_cart", { addressId }];
  if (!q?.trim() || q.length > 80) throw Error("Invalid query");
  if (op === "food") return ["search_restaurants", { ...loc, query: q }];
  if (op === "dineout")
    return ["search_restaurants_dineout", { ...loc, query: q }];
  if (op === "menu" && addressId)
    return ["search_menu", { addressId, query: q }];
  throw Error("Unsupported operation");
}
export async function callReadOnly(client, op, q, addressId) {
  const [name, args] = operation(op, q, addressId);
  const result = await client.callTool({ name, arguments: args });
  if (result.isError) throw Error("Swiggy rejected this lookup");
  return (
    result.structuredContent ??
    result.content
      .filter((x) => x.type === "text")
      .map((x) => {
        try {
          return JSON.parse(x.text);
        } catch {
          return x.text;
        }
      })
  );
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
  for (const [k, v] of sessions) if (v.until < Date.now()) sessions.delete(k);
  let session = sessions.get(id);
  const param = (k) => url.searchParams.get(k),
    api = url.pathname.slice(5);
  try {
    if (api === "connect") {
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
      await auth(p, { serverUrl, scope: "mcp:tools" });
      if (!p.redirect()) throw Error();
      return go(p.redirect());
    }
    if (api === "status")
      return json(200, { channel: session?.ready ? session.channel : null });
    if (api === "disconnect") {
      sessions.delete(id);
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
        (await auth(p, { serverUrl, authorizationCode: param("code") })) ===
        "AUTHORIZED";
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
    for await (const chunk of req) {
      raw += chunk;
      if (raw.length > 2048) throw Error();
    }
    const { op, q, addressId } = JSON.parse(raw);
    if (channel !== (op === "dineout" ? "dineout" : "food")) throw Error();
    const client = new Client({ name: "campus-food", version: "1.0.0" });
    try {
      await client.connect(
        new StreamableHTTPClientTransport(new URL(serverUrl), {
          authProvider: p,
        }),
      );
      return json(200, await callReadOnly(client, op, q, addressId));
    } finally {
      await client.close();
    }
  } catch {
    if (res.writableEnded) return;
    if (["connect", "callback"].includes(api)) return go("/?failed");
    return json(502, {
      error:
        "Lookup failed. Check sign-in, address ID or service availability.",
    });
  }
}
