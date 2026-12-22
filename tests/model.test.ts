import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, quantities } from "../lib/model";
import { unwrap, dishes } from "../lib/swiggy";
test("every paisa is assigned deterministically", () => {
  for (let i = 0; i < 1000; i++) {
    const a = allocate(i, { a: 1, b: 2, c: 3 });
    assert.equal(a.a + a.b + a.c, i);
    assert.deepEqual(a, allocate(i, { b: 2, c: 3, a: 1 }));
  }
});
test("combine items across members", () =>
  assert.deepEqual(
    quantities([
      { id: "i", user: "a", qty: 1 },
      { id: "i", user: "b", qty: 2 },
    ]),
    [{ menu_item_id: "i", quantity: 3 }],
  ));
test("MCP envelopes, nested categories, no invented availability", () => {
  const data = {
    categories: [
      { subcategories: [{ items: [{ id: "d", name: "dish", price: 20 }] }] },
    ],
  };
  assert.equal(dishes(unwrap({ structuredContent: data }))[0].available, false);
  assert.deepEqual(
    unwrap({ content: [{ text: JSON.stringify({ success: true, data }) }] }),
    data,
  );
  assert.throws(() => unwrap({ isError: true, content: [{ text: "failed" }] }));
});
test("Food cart retains sibling fields and rejects conflicting addresses", () => {
  const cart = { items: [], item_count: 0 };
  for (const structuredContent of [
    { success: true, addressId: "123", data: cart },
    { success: true, data: { addressId: "123", data: cart } },
    { data: { address_id: 123, ...cart } },
    { addressId: "123", ...cart },
  ]) {
    const response = unwrap({ structuredContent }, "get_food_cart");
    assert.equal(response.addressId, "123");
    assert.equal(response.data.item_count, 0);
  }
  assert.throws(
    () =>
      unwrap(
        {
          structuredContent: {
            addressId: "123",
            data: { addressId: "321", ...cart },
          },
        },
        "get_food_cart",
      ),
    /conflicting/,
  );
});
