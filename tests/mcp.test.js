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
