import { provider, callReadOnly, operation } from "../mcp.js";
import test from "node:test";
import assert from "node:assert/strict";
test("OAuth state is unique and redirect restricted", () => {
  let p = provider("http://localhost:3100/api/callback");
  let state = p.state();
  assert(p.valid(state));
  p.state();
  assert(!p.valid(state));
  assert.throws(() =>
    p.redirectToAuthorization(new URL("https://example.com")),
  );
});
test("MCP read-only boundary and structured data", async () => {
  const client = {
    callTool: async ({ name, arguments: a }) => ({
      structuredContent: { name, a },
    }),
  };
  assert.deepEqual(await callReadOnly(client, "cart", "", "12"), {
    name: "get_food_cart",
    a: { addressId: "12" },
  });
  assert.equal(
    operation("dineout", "cafe", null, { latitude: 1, longitude: 2 })[0],
    "search_restaurants_dineout",
  );
  assert.throws(() => operation("place_food_order", "a"));
  assert.throws(() => operation("cart", ""));
});
import { project } from "../mcp.js";
test("Address lines and payment details remain outside the view", () => {
  assert.deepEqual(
    project("addresses", {
      data: {
        addresses: [
          { addressLine: "secret", id: "ab", addressCategory: "Home" },
        ],
      },
    }).rows,
    [{ id: "ab", name: "Home · 1" }],
  );
  const result = project("cart", {
    success: true,
    data: { data: { pricing: { to_pay: 333 }, paymentOptions: "secret" } },
  });
  assert.equal(result.to_pay, 333);
  assert(!JSON.stringify(result).includes("secret"));
  assert.throws(() => project("food", { success: false }));
});
test("Read-only area search and saved address search", () => {
  assert.throws(() => operation("menu", "dal"));
  assert.equal(operation("food", "dal", "X")[1].addressId, "X");
  assert.deepEqual(operation("menu", "dal", "A")[1], {
    query: "dal",
    addressId: "A",
  });
  assert.equal(
    project("dineout", {
      data: {
        restaurants: [
          { name: "Kitchen", offers: [{ offerTitle: "Lunch deal" }] },
        ],
      },
    }).rows[0].detail,
    "Lunch deal",
  );
  assert.ok(project("food", ["opaque"]).unrecognised);
});
test("Tool discovery and text fallback", async () => {
  const client = {
    listTools: async () => ({
      tools: [
        {
          name: "search_menu",
          inputSchema: { type: "object", required: ["addressId"] },
        },
      ],
    }),
    callTool: async () => ({
      content: [
        { type: "text", text: '{"items":[{"name":"Dal","price":240}]}' },
      ],
    }),
  };
  assert.equal(
    project("menu", await callReadOnly(client, "menu", "dal", "abc")).rows[0]
      .units,
    undefined,
  );
  await assert.rejects(callReadOnly(client, "food", "dal", "abc"));
  assert.equal(
    project("restaurant", {
      data: { categories: [{ title: "Sides", items: [{ name: "A" }] }] },
    }).rows[0].category,
    "Sides",
  );
});
test("Token refresh state, invalidation, redaction and unsafe coordinates", () => {
  const p = provider("http://localhost:3100/api/callback");
  p.saveTokens({ expires_in: 1, refresh_token: "opaque" });
  assert(p.expiresSoon());
  p.saveTokens({ expires_in: 3600 });
  assert.equal(p.tokens().refresh_token, "opaque");
  p.invalidateCredentials("tokens");
  assert(!p.tokens());
  assert.throws(() =>
    operation("food", "rice", "", { latitude: 90.1, longitude: 0 }),
  );
  assert(
    !project("food", {
      restaurants: [{ name: "X", imageUrl: "https://example.org/logo" }],
    }).rows[0].image,
  );
  assert(!project("food", { restaurants: [{ name: "X" }] }).rows[0].point);
});
test("Documented menu nesting and scoped lookup contracts", () => {
  const r = project("restaurant", {
    data: {
      categories: [
        {
          subcategories: [
            { title: "Meals", items: [{ id: "a", name: "Rice", isVeg: true }] },
          ],
        },
      ],
    },
  });
  assert.equal(r.rows[0].category, "Meals");
  assert.equal(
    operation("restaurant", "", "saved", { restaurantId: "r" })[1].page,
    1,
  );
  assert.equal(
    operation("coupons", "", "saved", { restaurantId: "r" })[0],
    "fetch_food_coupons",
  );
  assert.equal(
    operation("status", "", "", { orderId: "o" })[0],
    "get_food_delivery_status",
  );
  assert.equal(operation("track")[0], "track_food_order");
  assert.throws(() => operation("dineout", "cafe", "saved"));
});
