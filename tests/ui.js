import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
const child = spawn(process.env.PYTHON || "python", ["server.py"], {
  env: { ...process.env, PORT: "3197", CAMPUS_DB: ":memory:" },
  stdio: ["ignore", "pipe", "inherit"],
});
try {
  await new Promise((ok, fail) => {
    child.stdout.once("data", ok);
    child.once("exit", fail);
  });
  const browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
    args: ["--no-sandbox"],
  });
  try {
    for (let width of [1280, 390]) {
      const p = await browser.newPage({ viewport: { width, height: 900 } });
      // Keep repeated automation off the community tile server.
      await p.route("https://tile.openstreetmap.org/**", (r) =>
        r.fulfill({
          contentType: "image/svg+xml",
          body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"></svg>',
        }),
      );
      p.setDefaultTimeout(30000);
      const errors = [];
      p.on("pageerror", (e) => errors.push(e.message));
      await p.goto("http://127.0.0.1:3197");
      const click = (v) =>
        p
          .locator('[data-do="' + v + '"]:visible')
          .first()
          .click();
      const check = async (s) => {
        await p.getByText(s, { exact: false }).first().waitFor();
        assert(
          await p.evaluate(
            () => document.documentElement.scrollWidth <= innerWidth,
          ),
        );
      };
      assert(
        await p
          .locator("[data-key=sortFood]")
          .evaluate((el) => el.clientWidth >= 120),
      );
      if (process.env.SNAP)
        await p.screenshot({ path: "/tmp/campus" + width + ".png" });
      const palette = () =>
        p.evaluate(
          () => getComputedStyle(document.documentElement).colorScheme,
        );
      assert.equal(await palette(), "dark");
      await p.locator("input[type=search]").fill("pizza");
      await p.getByRole("button", { name: "Switch to light theme" }).click();
      assert.equal(await palette(), "light");
      assert.equal(await p.locator("input[type=search]").inputValue(), "pizza");
      await p.reload();
      await p.getByRole("button", { name: "Switch to dark theme" }).waitFor();
      assert.equal(await palette(), "light");
      if (width === 1280) await click("theme");
      await click("page:8");
      await check("Hostel Group Orders");
      await click("page:0");
      await p.locator("input[type=search]").fill("pizza");
      await click("inspect:4");
      await check("One portion");
      await click("close");
      await click("add:4");
      await p.reload();
      await check("1 in cart");
      await click("add:0");
      await check("Switch kitchen");
      await click("close");
      await click("cart");
      await check("₹365");
      await click("offer");
      await check("₹345");
      await click("order");
      await check("Demo order placed");
      await click("advance:1001");
      await check("At pickup");
      await click("close");
      await click("page:1");
      await check("135 external");
      await p.locator("#mealMap .leaflet-tile-loaded").first().waitFor();
      assert(await p.locator("#streets").isChecked());
      await p.locator("#streets").uncheck();
      assert.equal(
        await p.locator("#mealMap .leaflet-tile-pane img").count(),
        0,
      );
      await click("expandMap");
      assert(!(await p.locator("#streets").isChecked()));
      await p.locator("#streets").check();
      await p.locator("#atlas .leaflet-tile-loaded").first().waitFor();
      await click("page:1");
      await p.locator("summary").click();
      await click("record");
      await check("123 external");
      await click("record");
      await check("forecast 23.0 vs prior week 0.0");
      await click("undoWeek");
      await click("undoWeek");
      await check("135 external");
      await p.locator("summary").click();
      await click("vote:Replace it");
      await check("Chicken & naan");
      await click("vote:Add a side");
      await check("Soya masala");
      await click("liveDish:7");
      await check("Search · Soya masala");
      await click("close");
      await click("page:2");
      await p.locator("[data-key=now]").fill("20:25");
      await check("Too close to curfew");
      await p.locator("[data-key=zone]").selectOption("Hostel hub");
      await check("University pass required");
      await p.locator("summary").click();
      await click("permit");
      await check("Leave at");
      await p.locator("[data-key=zone]").selectOption("Main gate");
      await click("pool");
      await check("5 slots left");
      await click("pool");
      await click("safe");
      await check("Leave at");
      await click("safe");
      await click("page:3");
      await click("offer");
      await click("add:4");
      await click("lock");
      await click("cart");
      await check("₹15 over budget");
      await check("Replace cart with");
      await p.locator('dialog [data-do="offer"]').first().click();
      await check("₹5 remaining");
      await p.locator('dialog [data-do="offer"]').first().click();
      assert(await p.locator("[data-do=order]").isDisabled());
      await click("close");
      await click("lock");
      await click("page:4");
      await check("Capacity exceeded");
      await p.locator("[data-key=quoteSort]").selectOption("Total price");
      await click("reserve:0");
      await click("cancel");
      await click("reserve:0");
      const dl = p.waitForEvent("download");
      await click("exportQuote");
      assert.equal((await dl).suggestedFilename(), "Campus-quote.txt");
      await click("event");
      await click("event");
      await click("review");
      await check("Review saved");
      await click("page:5");
      await click("ack:Pending");
      await click("ack:Confirmed");
      await click("outcome:1");
      await check("100% across");
      await check("Visit logged once");
      await click("newVisit");
      await click("ack:Pending");
      await click("ack:Unavailable");
      await check("Offer declined");
      await p.locator("[data-key=week]").selectOption("Weekend");
      await check("Weekdays only");
      await p.locator("[data-key=week]").selectOption("Weekday");
      await check("Unverified");
      await click("connect");
      await check("Read-only lookups");
      await click("close");
      await click("page:0");
      await click("page:1");
      await click("pool");
      await click("add:7");
      await click("replace:7");
      await click("cart");
      await check("Shared");
      await click("order");
      await check("Demo order placed");
      await click("advance:1002");
      const code = await p.evaluate(
        () => JSON.parse(localStorage.campus).orders[0].code,
      );
      p.once("dialog", (d) => d.accept(code));
      await click("advance:1002");
      await check("Collected");
      await click("close");
      await p.route("**/api/status", (r) =>
        r.fulfill({ json: { channel: "food" } }),
      );
      await p.route("**/api/read", (r) => {
        const op = r.request().postDataJSON().op;
        return r.fulfill({
          json:
            op === "addresses"
              ? { rows: [{ name: "Home · 1", id: "test-id" }] }
              : op === "cart"
                ? { rows: [], to_pay: "₹123" }
                : { rows: [{ name: "Mock bowl", detail: "Sample kitchen" }] },
        });
      });
      await p.goto("http://localhost:3197");
      await p.locator("#livePlace").selectOption("test-id");
      const search = p.waitForRequest(
        (r) => r.url().endsWith("/api/read") && r.postDataJSON().op === "food",
      );
      await click("remote:food");
      assert.equal((await search).postDataJSON().addressId, "test-id");
      await p.locator(".listings article").first().waitFor();
      await click("mode:Demo");
      await p.locator("#browse").waitFor();
      assert.equal(await p.locator(".listings").count(), 0);
      await click("connect");
      await click("lookup:menu");
      await check("Mock bowl");
      await click("lookup:addresses");
      await check("Street addresses are hidden");
      await p.locator("#address").selectOption("test-id");
      await click("lookup:cart");
      await check("Live payable ₹123");
      await click("close");
      assert(
        !(await p.evaluate(() => localStorage.campus.includes("test-id"))),
      );
      await click("page:7");
      await p.locator("#atlas .dot").first().waitFor();
      await p.locator("#resolution").selectOption("10");
      await check("Centre cell");
      await p.locator("#where").fill("kp-7c");
      await check("KP 7C");
      await p
        .locator("#placeList .row")
        .filter({ hasText: "KP 7C" })
        .locator("button")
        .click();
      await check("KP 7C");
      await click("page:7");
      await p.evaluate(() =>
        Object.defineProperty(navigator, "geolocation", {
          value: { getCurrentPosition: (_, deny) => deny() },
        }),
      );
      await click("gps");
      await check("Location unavailable");
      assert.deepEqual(errors, []);
      await p.close();
      console.log("Passed", width);
    }
  } finally {
    await browser.close();
  }
} finally {
  child.kill();
}
