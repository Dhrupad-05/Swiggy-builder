import { test } from "node:test";
import assert from "node:assert/strict";
import { allocate, Issue, price, quantities, type State } from "../lib/model";
import {
  dishes,
  parseSse,
  unwrap,
  ProviderError,
  session,
} from "../lib/swiggy";
import {
  addressStatus,
  cartPreview,
  cartState,
  cartStatus,
  selectionsMatch,
} from "../lib/cart";
test("MCP session initializes once per token and maps -32000 busy without retrying", async () => {
  const original = globalThis.fetch;
  const token = "session-test-" + Math.random();
  let calls: string[] = [];
  let busy = false;
  globalThis.fetch = (async (_url: any, init: any) => {
    const body = JSON.parse(init.body);
    calls.push(body.method + (body.params?.name ? ":" + body.params.name : ""));
    if (body.method === "notifications/initialized")
      return new Response(null, { status: 202 });
    if (body.method === "initialize")
      return Response.json({ jsonrpc: "2.0", id: body.id, result: {} });
    if (body.method === "tools/call") {
      if (busy)
        return Response.json({
          jsonrpc: "2.0",
          id: body.id,
          error: { code: -32000, message: "Too many requests, try later" },
        });
      return Response.json({
        jsonrpc: "2.0",
        id: body.id,
        result: { structuredContent: { addresses: [] } },
      });
    }
    throw Error("unexpected method");
  }) as any;
  try {
    await session(token)("get_addresses", { page: 1 });
    assert.deepEqual(calls, [
      "initialize",
      "notifications/initialized",
      "tools/call:get_addresses",
    ]);
    calls = [];
    await session(token)("get_addresses", { page: 1 });
    assert.deepEqual(calls, ["tools/call:get_addresses"]);
    calls = [];
    busy = true;
    await assert.rejects(
      session(token)("get_addresses", { page: 1 }),
      (e: any) =>
        e instanceof ProviderError &&
        e.code === "PROVIDER_RATE_LIMITED" &&
        /busy/i.test(e.message),
    );
    assert.deepEqual(calls, ["tools/call:get_addresses"]);
  } finally {
    globalThis.fetch = original;
  }
});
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
  assert.deepEqual(dishes({}), []);
  assert.deepEqual(dishes({ categories: [{ items: [] }] }), []);
});
test("SSE responses are parsed as JSON-RPC, prose is not data", () => {
  assert.deepEqual(
    parseSse(
      'event: message\ndata: {"jsonrpc":"2.0","id":1,"result":{"ok":true}}\n\n',
    ),
    { jsonrpc: "2.0", id: 1, result: { ok: true } },
  );
  assert.throws(() =>
    unwrap({
      content: [{ text: "Found 2 saved addresses. Use address A." }],
    }),
  );
});
test("Food cart retains sibling fields and rejects conflicting addresses", () => {
  const cart = { items: [], item_count: 0 };
  for (const structuredContent of [
    { success: true, addressId: "123", data: cart },
    { success: true, data: { addressId: "123", data: cart } },
    { data: { address_id: 123, ...cart } },
    { addressId: "123", ...cart },
    // Documented get_food_cart shape: data.data holds the cart, addressId is a sibling.
    {
      success: true,
      data: { data: { cart_id: "c1", ...cart }, addressId: "123" },
    },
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
test("empty messages, numeric strings and ambiguous responses", () => {
  for (const payload of [
    { result: "Your food cart is empty." },
    { result: "Your cart is currently empty. Add items to get started!" },
    { cartItems: [] },
    { itemCount: "0", pricing: { to_pay: "0.00" } },
    { items: [], item_count: "0" },
    { status: "CART_EMPTY" },
    { is_empty: true },
  ])
    assert.equal(cartState(payload), "empty");
  for (const data of [
    {},
    { item_count: 1 },
    { items: [], pricing: { to_pay: 200 } },
    { items: [], cartItems: [{}] },
    { items: [], isEmpty: false },
    { result: "service error" },
  ])
    assert.equal(cartState(data), "unknown");
  const normalized = unwrap(
    { structuredContent: { data: {}, message: "Your cart is empty." } },
    "get_food_cart",
  );
  assert.equal(cartState(normalized.data), "empty");
  assert.equal(
    cartState(
      unwrap({ content: [{ text: "Your cart is empty." }] }, "get_food_cart")
        .data,
    ),
    "empty",
  );
  assert.throws(() =>
    unwrap(
      { isError: true, content: [{ text: "Your cart is empty." }] },
      "get_food_cart",
    ),
  );
});
test("cart parser handles alternate nesting and metadata-only empty responses", () => {
  const nested = unwrap(
    {
      structuredContent: {
        success: true,
        data: {
          addressId: "a9",
          cart: {
            items: [
              { menu_item_id: "i", name: "meal", quantity: 1, subtotal: 20 },
            ],
            pricing: { to_pay: 25, delivery_charge: 5 },
          },
        },
      },
    },
    "get_food_cart",
  );
  assert.equal(nested.addressId, "a9");
  assert.equal(nested.data.items.length, 1);
  assert.equal(cartStatus(nested), "populated");
  const empty = unwrap(
    { structuredContent: { success: true, data: { addressId: "stale" } } },
    "get_food_cart",
  );
  assert.equal(empty.addressId, "stale");
  assert.equal(cartStatus(empty), "unknown");
  const odd = unwrap(
    {
      structuredContent: {
        success: true,
        data: { unexpected: { x: 1 } },
      },
    },
    "get_food_cart",
  );
  assert.equal(cartStatus(odd), "unknown");
});
test("canonical cart comparison ignores display names and customizations differ", () => {
  const expected = [{ menu_item_id: "i", quantity: 2 }];
  assert.equal(
    selectionsMatch(
      {
        items: [
          {
            menu_item_id: "i",
            name: "Renamed meal",
            quantity: 2,
            subtotal: 40,
          },
        ],
      },
      expected,
    ),
    true,
  );
  assert.equal(
    selectionsMatch(
      {
        items: [
          {
            menu_item_id: "i",
            name: "meal",
            quantity: 1,
            subtotal: 20,
          },
        ],
      },
      expected,
    ),
    false,
  );
  assert.equal(
    selectionsMatch(
      {
        items: [
          {
            menu_item_id: "i",
            quantity: 2,
            subtotal: 40,
            variants: [{ id: "large" }],
          },
        ],
      },
      expected,
    ),
    false,
  );
  assert.equal(
    selectionsMatch(
      {
        items: [
          { menu_item_id: "i", quantity: 2, subtotal: 40, in_stock: false },
        ],
      },
      expected,
    ),
    false,
  );
});
test("address checks separate match, different-unmapped and unknown", () => {
  const saved = [{ id: "a", address: "Gate A" }];
  assert.equal(addressStatus({ addressId: "a" }, saved, "a").state, "match");
  const different = addressStatus({ addressId: "stale" }, saved, "a");
  assert.equal(different.state, "different");
  assert.equal(different.unmapped, true);
  assert.equal(addressStatus({}, saved, "a").state, "unknown");
  const preview = cartPreview(
    {
      addressId: "stale",
      data: { items: [{ name: "meal", quantity: 2 }] },
    },
    saved,
  );
  assert.equal(preview.address, undefined);
  assert.equal(preview.addressUnmapped, true);
  assert.equal(preview.addressUnknown, false);
  assert.deepEqual(preview.items, ["2 × meal"]);
});
test("bill uses live cart total and never treats an unavailable COD flag as cash", () => {
  const state: State = {
    label: "wing",
    restaurant: "k",
    kitchen: "kitchen",
    menu: [
      { id: "i", name: "meal", price: 2000, section: "all", available: true },
    ],
    next: null,
    addressId: "a",
    address: "Gate A",
    people: { a: "host" },
    lines: [{ user: "a", id: "i", qty: 1 }],
    phase: "review",
    limit: 0,
  };
  const cart = {
    addressId: "a",
    data: {
      restaurant: { id: "k" },
      items: [{ menu_item_id: "i", name: "meal", quantity: 1, subtotal: 20 }],
      pricing: { to_pay: 25, delivery_charge: 5 },
    },
    availablePaymentMethods: ["Cash"],
    paymentOptions: {
      cod: { available: false, id: "Cash" },
      allMethods: [{ id: "Cash", enabled: true }],
    },
  };
  const bill = price(state, cart);
  assert.equal(bill.total, 2500);
  assert.equal(bill.cash, false);
  assert.equal(bill.paymentMethod, "");
  assert.throws(() => price(state, { ...cart, addressId: undefined }), Issue);
  const cod = price(state, {
    ...cart,
    paymentOptions: { cod: { available: true, id: "Cash" }, allMethods: [] },
  });
  assert.equal(cod.cash, true);
  assert.equal(cod.paymentMethod, "Cash");
  assert.throws(
    () =>
      price(state, {
        ...cart,
        data: {
          ...cart.data,
          pricing: { to_pay: 1000.01, delivery_charge: 5 },
        },
      }),
    /positive total of at most/,
  );
});
test("gateway pauses persist across requests, respect long Retry-After and isolate accounts", async () => {
  const original = globalThis.fetch;
  let n = 0;
  globalThis.fetch = async () => {
    n++;
    return new Response(null, {
      status: 429,
      headers: { "Retry-After": "125" },
    });
  };
  try {
    for (const [index, token] of ["one", "one", "two"].entries()) {
      await assert.rejects(
        session(token)("get_addresses"),
        (e: any) =>
          e.code === "PROVIDER_RATE_LIMITED" &&
          e.retryAfterMs > 120000 &&
          e.estimated === false &&
          e.source === (index === 1 ? "cooldown" : "http") &&
          e.tool === "initialize",
      );
    }
    assert.equal(n, 2);
    for (const payload of [
      { isError: true, content: [{ text: "Swiggy limit reached" }] },
      {
        structuredContent: {
          success: true,
          data: { addressId: "x", data: { result: "Rate limit exceeded" } },
        },
      },
    ]) {
      assert.throws(
        () => unwrap(payload, "get_food_cart"),
        (e: any) => e.code === "PROVIDER_RATE_LIMITED",
      );
    }
  } finally {
    globalThis.fetch = original;
  }
});
test("parallel searches share a handshake and result, fresh carts never use that cache", async () => {
  const original = globalThis.fetch;
  const calls: string[] = [];
  globalThis.fetch = async (_, init) => {
    const b = JSON.parse(String(init?.body));
    calls.push(b.params.name ?? b.method);
    return Response.json({
      result: { structuredContent: { data: { items: [] } } },
    });
  };
  try {
    const call = () =>
      session("fresh")("search_restaurants", { query: "rice" });
    await Promise.all([call(), call()]);
    await call();
    await session("fresh")("get_food_cart");
    await session("fresh")("get_food_cart");
    assert.deepEqual(calls, [
      "initialize",
      "notifications/initialized",
      "search_restaurants",
      "get_food_cart",
      "get_food_cart",
    ]);
  } finally {
    globalThis.fetch = original;
  }
});

test("generic busy errors do not trigger a fabricated quota pause", async () => {
  const original = globalThis.fetch;
  globalThis.fetch = async () =>
    Response.json({
      error: { code: -32000, message: "Service busy. Try later" },
    });
  try {
    await assert.rejects(
      session("test-busy")("get_addresses"),
      (e: any) => e.code === "PROVIDER_UNAVAILABLE" && !e.retryAfterMs,
    );
  } finally {
    globalThis.fetch = original;
  }
});
