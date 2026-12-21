import { chromium } from "playwright-core";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
const server = spawn(process.env.PYTHON || "python", ["server.py"], {
  env: { ...process.env, CAMPUS_DB: ":memory:", PORT: "3196" },
  stdio: ["ignore", "pipe", "inherit"],
});
let browser;
try {
  await once(server.stdout, "data");
  browser = await chromium.launch({
    executablePath: process.env.CHROME || "/usr/bin/chromium",
  });
  const img = await sharp(
    Buffer.from(
      '<svg width="1024" height="200"><rect width="100%" height="100%" fill="white"/><text x="30" y="120" font-size="68" font-family="sans-serif">Rice Dal Paneer</text></svg>',
    ),
  )
    .png()
    .toBuffer();
  for (const width of [1280, 390]) {
    const p = await browser.newPage({ viewport: { width, height: 900 } });
    // Keep repeated automation off the community tile server.
    await p.route("https://tile.openstreetmap.org/**", (r) =>
      r.fulfill({
        contentType: "image/svg+xml",
        body: '<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256"></svg>',
      }),
    );
    p.setDefaultTimeout(45000);
    const errors = [];
    p.on("pageerror", (e) => {
      errors.push(e.message);
      console.error(e.message);
    });
    const click = (v) =>
      p
        .locator('[data-do="' + v + '"]:visible')
        .first()
        .click();
    const check = async (v) => {
      await p.getByText(v, { exact: false }).first().waitFor();
      assert(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
    };
    const name = "student" + width;
    const password = randomUUID();
    await p.goto("http://127.0.0.1:3196");
    await click("page:6");
    await click("register");
    await p.locator("[name=name]").fill(name);
    await p.locator("[name=password]").fill(password);
    await p.locator("#login button").click();
    await check(name);
    await click("page:6");
    await check("Choose a meal");
    await p.locator("summary").filter({ hasText: "Rate a meal" }).click();
    await p.locator("#feedback [name=date]").fill("2025-01-01");
    for (const key of [
      "satisfied",
      "ate",
      "purchase",
      "side",
      "swiggy",
      "visit",
    ])
      await p.locator("#feedback [name=" + key + "]").selectOption("1");
    await p.locator("#feedback [name=quality]").fill("4");
    await p.locator("#feedback button").click();
    await check("Feedback saved");
    if (process.env.SNAP)
      await p.screenshot({
        path: "/tmp/support" + width + ".png",
        fullPage: true,
      });
    await p
      .locator("[name=photo]")
      .setInputFiles({ name: "meal.png", mimeType: "image/png", buffer: img });
    await check("OCR confidence");
    assert.match(await p.locator("textarea").inputValue(), /paneer/i);
    await p.locator("#contribution [name=date]").fill("2025-02-12");
    await p.locator("[name=count]").fill("17");
    await p.locator("input[type=checkbox][required]").check();
    await p.locator("#contribution button").click();
    await check("Collecting observations");
    await click("page:6");
    await check("17 orders");
    await p.evaluate(async () => {
      for (let i = 1; i <= 8; i++) {
        const res = await fetch("/campus/menu", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            hostel: "KP 7",
            meal: "Dinner",
            date: "2025-01-0" + i,
            menu: i % 2 ? "Dal" : "Paneer",
            count: i % 2 ? 30 : 80,
          }),
        });
        if (!res.ok) throw Error("fixture error");
      }
    });
    await click("use:0");
    await check("Held-out error");
    await check("model estimate");
    await click("page:3");
    await click("lock");
    await check("Lock on");
    await click("page:0");
    await click("add:7");
    await check("1 in cart");
    await p.reload();
    await check("1 in cart");
    await click("page:3");
    await check("Lock on · ₹350");
    await click("cart");
    await click("order");
    await check("Demo order placed");
    await click("close");
    await click("page:4");
    await click("reserve:0");
    await check("Quote requested");
    await click("cancel");
    await click("page:5");
    await click("ack:Pending");
    await click("ack:Confirmed");
    await click("outcome:1");
    await check("Visit logged once");
    await click("account");
    await click("logout");
    await check("Sign in");
    await click("account");
    await p.locator("[name=name]").fill(name);
    await p.locator("[name=password]").fill(password);
    await p.locator("#login button").click();
    await check(name);
    await click("cart");
    await check("Preparing");
    await click("close");
    await click("page:6");
    await check("17 orders");
    assert.deepEqual(errors, []);
    await p.close();
    console.log("Student journey passed", width);
  }
} finally {
  await browser?.close();
  server.kill();
}
