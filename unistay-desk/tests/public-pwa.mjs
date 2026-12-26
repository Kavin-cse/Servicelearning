import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { assertLocalDemo } from "../scripts/demo/guard.mjs";

const site = assertLocalDemo(
  process.env.PUBLIC_TEST_URL ?? "http://localhost:3000",
  "local",
);

test("public vacancy page, install manifest and static-only offline fallback", async () => {
  const browser = await chromium.launch();
  try {
    for (const width of [390, 1280]) {
      const page = await browser.newPage({
        viewport: { width, height: 844 },
        reducedMotion: "reduce",
        javaScriptEnabled: width === 390,
      });
      // Inspect the enquiry intent without opening WhatsApp or sending anything.
      await page.addInitScript(() => {
        window.open = (url) => {
          const link = new URL(url);
          window.enquiry =
            link.origin === "https://wa.me" && link.searchParams.get("text");
          return null;
        };
      });
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("request", (request) => {
        if (new URL(request.url()).origin !== site)
          errors.push("external request");
      });
      await page.goto(site, { waitUntil: "networkidle" });
      assert.equal(await page.locator('a[href="/login"]').count(), 2);
      assert(await page.locator("#availability").isVisible());
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      );
      const mode = await page.evaluate(
        () => document.querySelector(".pg-tour")?.dataset.mode,
      );
      if (mode === "room" || mode === "aggregate") {
        const rows = page.locator("#availability tbody tr");
        assert((await rows.count()) > 0);
        assert.equal(
          (await rows.allTextContents()).some((r) => r.includes("Room ")),
          mode === "room",
        );
        const total = (await rows.allTextContents()).reduce(
          (n, r) => n + Number(r.match(/sharing(\d+) \/ /)[1]),
          0,
        );
        assert(
          (await page.locator(".availability").innerText()).startsWith(
            total + " bed",
          ),
        );
      } else {
        assert(
          !(await page.locator(".availability").innerText()).includes(
            "live availability",
          ),
        );
      }
      assert.deepEqual(errors, []);
      if (width === 1280) continue;
      if (mode === "room" || mode === "aggregate") {
        const row = page.locator("#availability tbody tr").first();
        const selection = await row
          .locator("td")
          .nth(mode === "room" ? 1 : 0)
          .innerText();
        await row.getByRole("button", { name: "Enquire" }).click();
        if (await page.locator('#location a[href^="https://wa.me/"]').count()) {
          assert(
            (await page.evaluate(() => window.enquiry)).includes(
              selection.toLowerCase(),
            ),
          );
        } else {
          assert.equal(
            await page.evaluate(() => document.activeElement.id),
            "location",
          );
        }
      }
      const manifest = await page
        .locator('link[rel="manifest"]')
        .getAttribute("href");
      const config = await (
        await page.request.get(new URL(manifest, site).href)
      ).json();
      assert.equal(config.display, "standalone");
      assert.equal(config.start_url, "/");
      for (const icon of config.icons) {
        const bytes = await (await page.request.get(site + icon.src)).body();
        assert.equal(
          bytes.readUInt32BE(16) + "x" + bytes.readUInt32BE(20),
          icon.sizes,
        );
      }
      await page.waitForFunction(
        () => !!navigator.serviceWorker?.controller,
        null,
        { timeout: 10000 },
      );
      const cdp = await page.context().newCDPSession(page);
      await cdp.send("Page.enable");
      assert.deepEqual(
        (await cdp.send("Page.getInstallabilityErrors")).installabilityErrors,
        [],
      );
      await page.goto(site + "/rent");
      assert.equal(new URL(page.url()).pathname, "/login");
      await page.evaluate(() => fetch("/api/checklist-photos/invalid"));
      await page.context().setOffline(true);
      await page.goto(site + "/rent");
      assert.match(await page.locator("h1").innerText(), /offline/i);
      assert(
        await page.evaluate(async () => {
          const names = await caches.keys();
          const entries = (
            await Promise.all(
              names
                .filter((k) => k.startsWith("unistay-"))
                .map(async (k) => (await caches.open(k)).keys()),
            )
          ).flat();
          return (
            entries
              .map((e) => e.url.slice(location.origin.length))
              .sort()
              .join(",") === "/icon-192.png,/icon-512.png,/offline.html"
          );
        }),
      );
    }
  } finally {
    await browser.close();
  }
});
