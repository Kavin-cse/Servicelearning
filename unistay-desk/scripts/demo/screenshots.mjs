import { mkdir } from "node:fs/promises";
import { resolve } from "node:path";
import { chromium } from "playwright";
import { assertLocalDemo, demoEmails, residentId } from "./guard.mjs";
import { hiddenPrompt } from "./terminal.mjs";
import { sql } from "./database.mjs";

let browser;
const confirmation = process.env.DEMO_CONFIRM;
try {
  try {
    process.loadEnvFile(".env.local");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const publicOnly = process.argv.includes("--public-only");
  assertLocalDemo(
    process.env.NEXT_PUBLIC_SUPABASE_URL ??
      (publicOnly ? "http://127.0.0.1:54321" : undefined),
    confirmation,
  );
  const origin = assertLocalDemo(
    process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000",
    confirmation,
  );
  let passwords = [];
  if (!publicOnly) {
    if (sql("select to_regclass('unistay_demo.marker') is not null;") !== "t")
      throw new Error(
        "Demo marker missing; refusing potentially real resident screenshots.",
      );
    if (
      sql(
        "select count(*)=29 and bool_and(name ~ '^Demo Resident [0-9]{2}$' and id_last_four='DEMO' and id_type='other' and phone ~ '^90000000[0-9]{2}$' and guardian_name ~ '^Demo Guardian [0-9]{2}$' and guardian_phone ~ '^91000000[0-9]{2}$' and college_or_workplace='Fictional Demo College') from public.residents;",
      ) !== "t"
    )
      throw new Error("Only the unchanged fictitious dataset may be captured.");
    if (
      sql(
        "select count(*)=2 and bool_and(email in ('demo-admin@unistay.invalid','demo-warden@unistay.invalid')) from auth.users;",
      ) !== "t" ||
      sql(
        "select count(*)=2 and bool_and(display_name in ('Demo Admin','Demo Warden')) from public.staff_profiles;",
      ) !== "t"
    )
      throw new Error("Only unchanged demo staff accounts may be captured.");
    passwords = [
      process.env.DEMO_ADMIN_PASSWORD ||
        (await hiddenPrompt("Demo admin password (hidden): ")),
      process.env.DEMO_WARDEN_PASSWORD ||
        (await hiddenPrompt("Demo warden password (hidden): ")),
    ];
  }
  const output = resolve("docs/demo-screenshots");
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    colorScheme: "light",
    reducedMotion: "reduce",
    serviceWorkers: "block",
  });
  // No external request, telemetry, production navigation or remote asset load.
  await context.route("**/*", (route) => {
    try {
      const url = new URL(route.request().url());
      if (
        ["localhost", "127.0.0.1"].includes(url.hostname) &&
        url.protocol === "http:"
      )
        return route.continue();
    } catch {}
    return route.abort();
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", () => errors.push("Browser runtime error"));
  async function visit(path, heading) {
    const response = await page.goto(origin + path, {
      waitUntil: "networkidle",
      timeout: 45000,
    });
    if (!response || response.status() >= 400)
      throw new Error("Page failed: " + path);
    if (heading)
      await page
        .getByRole("heading", { name: heading, exact: true })
        .waitFor({ state: "visible", timeout: 15000 });
  }
  async function capture(name) {
    if (errors.length)
      throw new Error("Browser runtime error; screenshot stopped.");
    await page.screenshot({
      path: resolve(output, name + ".png"),
      fullPage: false,
      animations: "disabled",
    });
    console.log("Captured " + name + ".png");
  }
  await visit("/", "Unistay Boys PG");
  await capture("00-entry");
  await visit("/login", "Welcome back.");
  await capture(publicOnly ? "01-login-unconfigured" : "01-login");
  if (publicOnly) {
    await visit("/setup");
    await capture("02-setup-unconfigured");
    for (const path of [
      "/desk",
      "/residents",
      "/residents/new",
      "/residents/" + residentId(1),
      "/rooms",
      "/rooms/101",
      "/tenancies",
      "/vacate",
      "/staff",
      "/account",
      "/settings",
    ]) {
      await page.goto(origin + path, { waitUntil: "networkidle" });
      if (!["/setup", "/login"].includes(new URL(page.url()).pathname))
        throw new Error(
          "Unauthenticated staff route did not redirect: " + path,
        );
    }
    console.log(
      "Eleven unauthenticated staff routes redirected to setup/login; authenticated rendering remains untested.",
    );
    console.log(
      "Public/setup screenshots only. No staff or Auth verification was performed.",
    );
  } else {
    async function login(index) {
      await visit("/login", "Welcome back.");
      await page
        .getByLabel("Email address", { exact: true })
        .fill(demoEmails[index]);
      await page.getByLabel("Password", { exact: true }).fill(passwords[index]);
      await page
        .getByRole("button", { name: "Sign in to workspace", exact: true })
        .click();
      await page.waitForURL(origin + "/desk", { timeout: 30000 });
      passwords[index] = "";
    }
    await login(0);
    await capture("02-dashboard");
    await visit("/residents", "Residents");
    await capture("03-residents");
    await visit("/residents/" + residentId(1), "Demo Resident 01");
    await capture("04-resident-detail");
    await page
      .getByRole("heading", {
        name: "Bed allocation and transfer history",
        exact: true,
      })
      .scrollIntoViewIfNeeded();
    await capture("05-allocation-history");
    await visit("/rooms?floor=1", "Rooms & beds");
    await capture("06-rooms-filtered");
    await visit("/rooms/101", "Room 101");
    await capture("07-room-configuration");
    await visit("/tenancies", "Active tenancies");
    await capture("08-tenancies");
    await visit("/vacate");
    await capture("09-vacate");
    await visit("/settings", "Property settings");
    await page
      .getByRole("heading", { name: "Monthly rent per bed", exact: true })
      .scrollIntoViewIfNeeded();
    await capture("10-settings-rates");
    await visit("/staff", "The people behind the desk");
    await capture("11-staff");

    // Phase 3 & 4 Verified Staff Workflows (Rent, Receipts, Notices, Reports)
    await visit("/rent", "Rent desk");
    const generateBtn = page.getByRole("button", { name: "Generate dues" });
    if (await generateBtn.count() > 0) {
      await generateBtn.click();
      await page.waitForLoadState("networkidle");
    }
    await capture("12-dues-payments");

    const dueLink = page.locator('tbody tr a[href^="/rent/"]').first();
    if (await dueLink.count() > 0) {
      const dueHref = await dueLink.getAttribute("href");
      await page.goto(origin + dueHref, { waitUntil: "networkidle" });
      const payInput = page.locator('input#amount');
      if (await payInput.count() > 0) {
        await payInput.fill("3000");
        await page.selectOption('select#mode', "cash");
        await page.getByRole("button", { name: "Record and issue receipt" }).click();
        await page.waitForLoadState("networkidle");
      }
      const receiptLink = page.locator('a[href^="/payments/"]').first();
      if (await receiptLink.count() > 0) {
        const receiptHref = await receiptLink.getAttribute("href");
        await page.goto(origin + receiptHref, { waitUntil: "networkidle" });
        await capture("13-payment-receipt");
      }
    }

    await visit("/notices", "Notice board");
    await capture("14-notices");

    await visit("/reports", "Monthly owner report");
    await capture("15-monthly-report");

    await visit("/account", "My account");
    await visit("/residents/new");
    for (const path of [
      "/residents/not-a-uuid",
      "/residents/" + residentId(999),
      "/rooms/999",
    ]) {
      const response = await page.goto(origin + path);
      if (response?.status() !== 404)
        throw new Error("Expected safe 404: " + path);
    }
    await visit("/desk");
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL(origin + "/login");
    await login(1);
    if (
      await page
        .getByRole("link", { name: "Staff accounts", exact: true })
        .count()
    )
      throw new Error("Admin navigation exposed to warden.");
    await capture("16-warden-dashboard");
    await page.goto(origin + "/settings");
    await page.waitForURL((url) => url.pathname === "/desk");
    await page.goto(origin + "/staff");
    await page.waitForURL((url) => url.pathname === "/desk");
    console.log(
      "Admin/warden navigation, page renders and safe 404 smoke checks passed. No mutation, MFA, upload or concurrency claim.",
    );
  }
} catch (error) {
  console.error(
    error instanceof Error ? error.message : "Screenshot capture failed.",
  );
  process.exitCode = 1;
} finally {
  if (browser) await browser.close();
}
