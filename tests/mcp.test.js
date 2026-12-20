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
  assert.equal(operation("dineout", "cafe")[0], "search_restaurants_dineout");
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
  assert.equal(operation("menu", "dal")[1].latitude, 20.353);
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
