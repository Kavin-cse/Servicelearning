import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const BASE_URL = process.env.TOUR_TEST_URL || "http://127.0.0.1:3024";
const SHOT_DIR =
  process.env.TOUR_SHOT_DIR ||
  "/home/kavin/.gemini/antigravity/brain/12dfc813-f7d4-497f-a7b8-6f2d9d9d35fb";

async function launchWebGLBrowser() {
  return chromium.launch({
    headless: true,
    args: [
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-webgl",
      "--ignore-gpu-blocklist",
    ],
  });
}

async function scrollTourTo(page, progress) {
  await page.evaluate((p) => {
    const runway = document.querySelector(".pg-tour__runway");
    if (!runway) throw new Error("Missing .pg-tour__runway");
    const rect = runway.getBoundingClientRect();
    const docTop = window.scrollY + rect.top;
    const span = Math.max(1, runway.scrollHeight - window.innerHeight);
    window.scrollTo({ top: docTop + p * span, behavior: "instant" });
  }, progress);
  await page.waitForTimeout(700);
}

test("Continuous 3D walkthrough chapters, GLB loading, CSP & zero external requests", async () => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const browser = await launchWebGLBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
    });
    const page = await context.newPage();

    const consoleErrors = [];
    const pageErrors = [];
    const externalReqs = [];
    const tourAssets = new Map();
    let documentCsp = "";

    page.on("console", (msg) => {
      if (msg.type() === "error") consoleErrors.push(msg.text());
    });
    page.on("pageerror", (err) => pageErrors.push(String(err)));
    page.on("request", (req) => {
      const u = req.url();
      if (
        !u.startsWith(BASE_URL) &&
        !u.startsWith("data:") &&
        !u.startsWith("blob:")
      ) {
        externalReqs.push(u);
      }
    });
    page.on("response", (res) => {
      const u = res.url();
      if (u === `${BASE_URL}/dev/tour`) {
        documentCsp = res.headers()["content-security-policy"] || "";
      }
      if (u.includes("/tour/")) {
        tourAssets.set(u.replace(BASE_URL, ""), {
          status: res.status(),
          cacheControl: res.headers()["cache-control"] || "",
        });
      }
    });

    await page.goto(`${BASE_URL}/dev/tour`, { waitUntil: "networkidle" });
    await page.waitForSelector(".pg-tour__canvas canvas", { timeout: 25000 });
    await page.waitForFunction(() => !document.querySelector(".pg-tour__loader"), {
      timeout: 25000,
    });
    await page.waitForTimeout(700);

    // Security & self-hosted GLB/HDRI checks
    assert.ok(documentCsp.includes("default-src 'self'"), "CSP default-src missing");
    assert.ok(!documentCsp.includes("unsafe-eval"), "CSP must omit unsafe-eval in prod");
    assert.ok(tourAssets.has("/tour/models/resident-boy.glb"), "GLB must load");
    assert.ok(
      tourAssets.get("/tour/models/resident-boy.glb").cacheControl.includes("immutable"),
      "GLB asset must use immutable Cache-Control",
    );
    assert.ok(
      tourAssets.has("/tour/hdri/kloofendal_daylight_1k.hdr"),
      "Self-hosted HDRI must load",
    );

    const chapterShots = [
      { p: 0.015, expected: "exterior", file: "tour3d-exterior.png" },
      { p: 0.18, expected: "lobby", file: "tour3d-lobby.png" },
      { p: 0.31, expected: "lift", file: "tour3d-lift.png" },
      { p: 0.50, expected: "corridor", file: "tour3d-corridor.png" },
      { p: 0.69, expected: "door", file: "tour3d-door.png" },
      { p: 0.90, expected: "room", file: "tour3d-room-3sh.png" },
    ];

    const shotBuffers = new Map();
    for (const step of chapterShots) {
      await scrollTourTo(page, step.p);
      const ch = await page.locator(".pg-tour").getAttribute("data-chapter");
      assert.equal(
        ch,
        step.expected,
        `At p=${step.p} expected chapter ${step.expected}, got ${ch}`,
      );
      await page.locator(".pg-tour__viewport").screenshot({
        path: path.join(SHOT_DIR, step.file),
      });
      const canvasBuf = await page.locator(".pg-tour__canvas canvas").screenshot();
      assert.ok(canvasBuf.length > 15000, `Canvas blank at p=${step.p}`);
      shotBuffers.set(step.p, canvasBuf);
    }

    // Toggle Look-around inside room
    await page.getByRole("button", { name: "Look around" }).click();
    await page.waitForTimeout(150);
    assert.ok(
      await page.locator(".pg-tour__canvas-wrap.is-orbiting").isVisible(),
      "Look-around orbit mode should activate",
    );
    await page.getByRole("button", { name: /Drag to look/i }).click();

    // Switch to Room 203 (2-sharing lavender room) via Rooms strip
    await page.getByRole("button", { name: "Toggle floor room list" }).click();
    await page.waitForTimeout(200);
    await page.locator('.pg-tour__room-btn[data-room="203"]').click();
    await page.waitForTimeout(300);
    await scrollTourTo(page, 0.90);
    await page.waitForFunction(
      () => document.querySelector(".pg-tour")?.getAttribute("data-chapter") === "room",
      { timeout: 10000 },
    );
    await page.waitForTimeout(450);
    await page.locator(".pg-tour__viewport").screenshot({
      path: path.join(SHOT_DIR, "tour3d-room-2sh.png"),
    });

    // Dark mode check inside room 203
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "dark";
    });
    await page.waitForTimeout(300);
    assert.equal(await page.locator(".pg-tour").getAttribute("data-chapter"), "room");
    await page.locator(".pg-tour__viewport").screenshot({
      path: path.join(SHOT_DIR, "tour3d-room-dark.png"),
    });
    await page.evaluate(() => {
      document.documentElement.dataset.theme = "light";
    });

    // Concept Photo References modal opens and closes cleanly
    await page.getByRole("button", { name: "Photos" }).click();
    await page.waitForSelector(".pg-tour__modal");
    await page.getByRole("button", { name: "Close concept references" }).click();

    // Enquire callback fires for Room 203
    await page.locator(".pg-tour__dock-cta").click();
    const readout = await page.locator("aside").textContent();
    assert.ok(readout.includes("Last onEnquire: Room 203"), `Unexpected readout: ${readout}`);

    // Rewind back to exterior (reversible timeline)
    await scrollTourTo(page, 0.015);
    assert.equal(await page.locator(".pg-tour").getAttribute("data-chapter"), "exterior");

    // Lite mode toggle does not fetch extra network assets
    const beforeLiteCount = tourAssets.size;
    await page.getByRole("button", { name: "Lite" }).click();
    await page.waitForTimeout(200);
    assert.equal(await page.locator(".pg-tour").getAttribute("data-tier"), "lite");
    assert.equal(tourAssets.size, beforeLiteCount);

    assert.deepEqual(consoleErrors, []);
    assert.deepEqual(pageErrors, []);
    assert.deepEqual(externalReqs, []);

    await context.close();
  } finally {
    await browser.close();
  }
});

test("Mobile 390x844 touch targets >= 44px & zero horizontal overflow", async () => {
  fs.mkdirSync(SHOT_DIR, { recursive: true });
  const browser = await launchWebGLBrowser();
  try {
    const context = await browser.newContext({
      viewport: { width: 390, height: 844 },
    });
    const page = await context.newPage();

    await page.goto(`${BASE_URL}/dev/tour`, { waitUntil: "networkidle" });
    await page.waitForFunction(() => !document.querySelector(".pg-tour__loader"), {
      timeout: 25000,
    });
    await scrollTourTo(page, 0.90);
    await page.locator(".pg-tour__viewport").screenshot({
      path: path.join(SHOT_DIR, "tour3d-mobile.png"),
    });

    const hasOverflow = await page.evaluate(
      () => document.documentElement.scrollWidth > window.innerWidth,
    );
    assert.equal(hasOverflow, false, "Mobile 390px layout must not overflow horizontally");

    const smallBtns = await page.evaluate(() =>
      Array.from(document.querySelectorAll(".pg-tour button:not(:disabled)"))
        .filter((el) => {
          const st = getComputedStyle(el);
          return st.visibility !== "hidden" && st.display !== "none" && Number(st.opacity) > 0.05;
        })
        .map((el) => {
          const r = el.getBoundingClientRect();
          return {
            text: (el.textContent || "").trim(),
            w: Math.round(r.width),
            h: Math.round(r.height),
          };
        })
        .filter((b) => b.w > 0 && (b.w < 44 || b.h < 44)),
    );
    assert.deepEqual(smallBtns, []);

    await context.close();
  } finally {
    await browser.close();
  }
});

test("Aggregate, Full, Empty, Zero-JS, Reduced-Motion & Disabled-WebGL fallbacks", async () => {
  const browser = await launchWebGLBrowser();
  try {
    // Zero-JS check
    const noJsCtx = await browser.newContext({
      javaScriptEnabled: false,
      viewport: { width: 1280, height: 800 },
    });
    const noJsPage = await noJsCtx.newPage();
    await noJsPage.goto(`${BASE_URL}/dev/tour`, { waitUntil: "domcontentloaded" });
    assert.equal(await noJsPage.locator(".pg-tour__table").isVisible(), true);
    assert.ok((await noJsPage.evaluate(() => document.documentElement.scrollHeight)) < 2200);
    await noJsCtx.close();

    // Reduced-motion + fixture switching check
    const rmCtx = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      reducedMotion: "reduce",
    });
    const rmPage = await rmCtx.newPage();
    await rmPage.goto(`${BASE_URL}/dev/tour`, { waitUntil: "networkidle" });
    await rmPage.waitForSelector(".pg-tour--fallback");
    assert.equal(await rmPage.locator(".pg-tour__canvas canvas").count(), 0);

    await rmPage.getByRole("button", { name: "Aggregate only (setting OFF)" }).click();
    assert.equal(await rmPage.locator(".pg-tour").getAttribute("data-mode"), "aggregate");
    assert.equal(await rmPage.locator(".pg-tour__room-selector").count(), 0);

    await rmPage.getByRole("button", { name: "All beds full" }).click();
    assert.ok(
      (await rmPage.locator(".pg-tour__availability-full").textContent()).includes("occupied"),
    );

    await rmPage.getByRole("button", { name: "Empty / unconfigured" }).click();
    assert.equal(await rmPage.locator(".pg-tour").getAttribute("data-mode"), "empty");
    await rmCtx.close();
  } finally {
    await browser.close();
  }

  // Disabled WebGL check
  const noGlBrowser = await chromium.launch({
    headless: true,
    args: ["--disable-webgl", "--disable-webgl2"],
  });
  try {
    const noGlPage = await noGlBrowser.newPage({
      viewport: { width: 390, height: 844 },
      colorScheme: "dark",
    });
    await noGlPage.goto(`${BASE_URL}/dev/tour`, { waitUntil: "networkidle" });
    await noGlPage.waitForSelector(".pg-tour--fallback");
    assert.equal(await noGlPage.locator(".pg-tour__canvas canvas").count(), 0);
  } finally {
    await noGlBrowser.close();
  }
});
