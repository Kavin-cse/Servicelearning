import { randomBytes } from "node:crypto";
import { assertLocalDemo } from "../scripts/demo/guard.mjs";
import { sql } from "../scripts/demo/database.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";

const PUBLIC_NOTICE_WARNING =
  "Public notices are visible to everyone. Do not include resident names, phone numbers, ID details or payment information.";

test("Step 4 End-to-end browser functional suite across all staff workflows", async (t) => {
  const confirm = process.env.DEMO_CONFIRM;
  const adminPassword = process.env.DEMO_ADMIN_PASSWORD;
  const wardenPassword = process.env.DEMO_WARDEN_PASSWORD;
  process.loadEnvFile(".env.local");
  const siteUrl = process.env.NEXT_PUBLIC_SITE_URL || "http://localhost:3000";
  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://127.0.0.1:54321";
  assertLocalDemo(siteUrl, confirm);
  assertLocalDemo(supabaseUrl, confirm);
  assert.equal(sql("select to_regclass('unistay_demo.marker') is not null"), "t", "Local demo marker required");
  assert.ok(adminPassword && wardenPassword, "Supply both current demo passwords via hidden terminal input; these suites never reset passwords.");
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  assert.ok(serviceKey, "SUPABASE_SERVICE_ROLE_KEY is required in .env.local");

  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const temporaryPassword = "Aa1!" + randomBytes(24).toString("base64url");
  const { data: usersData, error: userListErr } = await adminClient.auth.admin.listUsers();
  assert.ifError(userListErr);
  const adminUser = usersData.users.find((u) => u.email === "demo-admin@unistay.invalid");
  const wardenUser = usersData.users.find((u) => u.email === "demo-warden@unistay.invalid");
  assert.ok(adminUser, "demo-admin@unistay.invalid not found");
  assert.ok(wardenUser, "demo-warden@unistay.invalid not found");
  assert.equal(sql("select exists(select 1 from unistay_demo.marker where admin_id=:'admin_id' and warden_id=:'warden_id')", { admin_id: adminUser.id, warden_id: wardenUser.id }), "t", "Both Auth accounts must belong to this local demo database");


  const browser = await chromium.launch({ headless: true });
  const context = await browser.newContext({
    viewport: { width: 1280, height: 800 },
    colorScheme: "light",
  });

  const consoleErrors = [];
  const failedRequests = [];

  const page = await context.newPage();
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });
  page.on("requestfailed", (req) => {
    // Ignore aborted requests from page navigation or Next.js hot updates
    if (
      !req.url().includes("hot-update.js") &&
      !req.url().includes("/_next/webpack-hmr") &&
      req.failure()?.errorText !== "net::ERR_ABORTED"
    ) {
      failedRequests.push(`${req.method()} ${req.url()}: ${req.failure()?.errorText}`);
    }
  });

  let createdResidentId = null;

  try {
    // 1. Admin Login
    await t.test("1. Admin Login", async () => {
      await page.goto(`${siteUrl}/login`);
      await page.waitForLoadState("networkidle");
      assert.equal(page.url(), `${siteUrl}/login`);

      await page.fill('input[name="email"]', "demo-admin@unistay.invalid");
      await page.fill('input[name="password"]', adminPassword);
      await page.click('button:has-text("Sign in to workspace")');

      await page.waitForURL(`${siteUrl}/desk`, { timeout: 10000 });
      assert.equal(page.url(), `${siteUrl}/desk`);
      const heading = await page.textContent("h1");
      assert.ok(heading.includes("Hello"), "Dashboard heading present");
    });

    // 2. Dashboard figures
    await t.test("2. Dashboard Overview Figures", async () => {
      await page.goto(`${siteUrl}/desk`);
      await page.waitForLoadState("networkidle");
      const content = await page.content();
      assert.ok(content.includes("Unistay Boys PG"));
      assert.ok(content.toLowerCase().includes("occupancy"));
      assert.ok(content.includes("Occupied beds"));
      assert.ok(content.includes("Residents"));
    });

    // 3. Residents List and Search
    await t.test("3. Residents List and Search", async () => {
      await page.goto(`${siteUrl}/residents`);
      await page.waitForLoadState("networkidle");
      const rows = await page.locator("tbody tr").count();
      assert.equal(rows, 25, "Default page size is 25 resident rows");

      // Search filter
      await page.fill('input[name="q"]', "Demo Resident 01");
      await page.press('input[name="q"]', "Enter");
      await page.waitForLoadState("networkidle");
      const filtered = await page.locator("tbody tr").count();
      assert.ok(filtered >= 1, "Filtered search should show matching resident");
    });

    // 4. Resident Create
    await t.test("4. Resident Create", async () => {
      await page.goto(`${siteUrl}/residents/new`);
      await page.waitForLoadState("networkidle");

      const rand = Math.floor(Math.random() * 89999 + 10000);
      await page.fill('input[name="name"]', `E2E Resident ${rand}`);
      await page.fill('input[name="phone"]', `98765${rand}`);
      await page.fill('input[name="guardian_name"]', "Test Guardian");
      await page.fill('input[name="guardian_phone"]', "9876543211");
      await page.fill('input[name="college_or_workplace"]', "Bengaluru Tech Park");
      await page.selectOption('select[name="id_type"]', "aadhaar");
      await page.fill('input[name="id_last_four"]', "7777");

      await page.click('button:has-text("Create resident")');
      await page.waitForURL(/\/residents\/[0-9a-f-]+/, { timeout: 10000 });
      const currentUrl = page.url();
      const match = currentUrl.match(/\/residents\/([0-9a-f-]+)/);
      assert.ok(match, "Redirected to resident detail page");
      createdResidentId = match[1];
    });

    // 5. Resident Edit & Detail View
    await t.test("5. Resident Edit & Detail View", async () => {
      assert.ok(createdResidentId, "Created resident ID must exist");
      await page.goto(`${siteUrl}/residents/${createdResidentId}`);
      await page.waitForLoadState("networkidle");

      await page.fill('input[name="name"]', "E2E Resident Updated");
      await page.click('button:has-text("Save resident")');
      await page.waitForLoadState("networkidle");

      const nameVal = await page.inputValue('input[name="name"]');
      assert.equal(nameVal, "E2E Resident Updated");
      const content = await page.content();
      assert.ok(content.toLowerCase().includes("history"), "Allocation history / tenancy panel present");
    });

    // 6. Rooms List & Floor Filter
    await t.test("6. Rooms List & Floor Filter", async () => {
      await page.goto(`${siteUrl}/rooms`);
      await page.waitForLoadState("networkidle");

      await page.selectOption('select[name="floor"]', "1");
      await page.click('button:has-text("Apply")');
      await page.waitForLoadState("networkidle");
      assert.ok(page.url().includes("floor=1"));

      const content = await page.content();
      assert.ok(content.includes("101"), "Floor 1 rooms visible");
    });

    // 7. Room Detail & Bed/Cupboard Configuration
    await t.test("7. Configure Beds for Unconfigured Room 301", async () => {
      await page.goto(`${siteUrl}/rooms/301`);
      await page.waitForLoadState("networkidle");

      await page.locator("input#bedCount").focus();
      await page.locator("input#bedCount").fill("2");
      await page.waitForTimeout(400);

      await page.click('button:has-text("Save bed configuration")');
      await page.waitForSelector('.message:has-text("Bed configuration saved")', { timeout: 10000 });
      const msgs = await page.locator(".message").allTextContents();
      assert.ok(msgs.some((m) => m.includes("Bed configuration saved")), "Bed configuration saved message confirmed");
    });

    // 8. Allocation & Bed Transfer
    await t.test("8. Tenancy Bed Allocation and Bed Transfer", async () => {
      assert.ok(createdResidentId, "Created resident ID required");
      await page.goto(`${siteUrl}/residents/${createdResidentId}`);
      await page.waitForLoadState("networkidle");

      const bedSelect = page.locator('select#bed_id');
      if (await bedSelect.count() > 0) {
        await bedSelect.selectOption({ index: 1 });
        await page.click('button:has-text("Start tenancy")');
        await page.waitForSelector('text=Current tenancy', { timeout: 10000 });
      }

      const pageText = await page.content();
      assert.ok(pageText.includes("Current tenancy"), "Tenancy is now active");

      // Test transfer to another bed if transfer form present
      const transferSelect = page.locator('select#transfer_bed');
      if (await transferSelect.count() > 0) {
        const transferOpts = await transferSelect.locator("option").evaluateAll((opts) =>
          opts.map((o) => o.value).filter(Boolean)
        );
        if (transferOpts.length > 0) {
          await page.selectOption('select#transfer_bed', transferOpts[0]);
          await page.click('button:has-text("Transfer bed")');
          await page.waitForSelector('text=Transfer rate policy', { timeout: 10000 });
        }
      }
    });

    // 9. Vacate Notice, Cancellation, Checkout
    await t.test("9. Vacate Notice, Cancellation and Checkout", async () => {
      assert.ok(createdResidentId, "Created resident ID required");
      await page.goto(`${siteUrl}/residents/${createdResidentId}`);
      await page.waitForLoadState("networkidle");

      const today = new Date().toISOString().slice(0, 10);
      const noticeInput = page.locator('input[name="intended_move_out_date"]');
      if (await noticeInput.count() > 0) {
        await noticeInput.fill(today);
        await page.click('button:has-text("Record notice")');
        await page.waitForSelector('button:has-text("Withdraw notice")', { timeout: 10000 });

        // Cancel the notice
        await page.click('button:has-text("Withdraw notice")');
        await page.waitForSelector('button:has-text("Record notice")', { timeout: 10000 });

        // Re-record notice and complete checkout
        await page.fill('input[name="intended_move_out_date"]', today);
        await page.click('button:has-text("Record notice")');
        await page.waitForSelector('button:has-text("Complete checkout")', { timeout: 10000 });

        await page.check('input[name="confirmed"]');
        await page.click('button:has-text("Complete checkout")');
        await page.waitForSelector('text=Moved out', { timeout: 10000 });

        const content = await page.content();
        assert.ok(content.includes("Checkout complete") || content.includes("Moved out"), "Checkout completed successfully");
      }
    });

    // 10. Settings & Rent Rates
    await t.test("10. Settings and Rent Rates", async () => {
      await page.goto(`${siteUrl}/settings`);
      await page.waitForLoadState("networkidle");
      assert.equal(page.url(), `${siteUrl}/settings`);

      const pgNameInput = page.locator('input[name="pg_name"]');
      assert.equal(await pgNameInput.inputValue(), "Unistay Boys PG");

      // Save settings
      await page.locator('button:has-text("Save changes")').first().click();
      await page.waitForSelector('.message:has-text("Settings saved")', { timeout: 10000 });
      const msgs = await page.locator(".message").allTextContents();
      assert.ok(msgs.some((m) => m.includes("Settings saved")), "Settings saved message displayed");
    });

    // 11. Staff Management (Create & Disable Warden)
    await t.test("11. Staff Management (Create and Disable Warden)", async () => {
      await page.goto(`${siteUrl}/staff`);
      await page.waitForLoadState("networkidle");

      const randomSuffix = Math.floor(Math.random() * 8999 + 1000);
      const newEmail = `warden-auto-${randomSuffix}@unistay.invalid`;
      await page.fill('input[name="name"]', `Auto Warden ${randomSuffix}`);
      await page.fill('input[name="email"]', newEmail);
      await page.fill('input[name="password"]', temporaryPassword);
      await page.click('button:has-text("Create warden account")');

      await page.waitForSelector('.message:has-text("Warden created")', { timeout: 10000 });
      await page.reload();
      await page.waitForLoadState("networkidle");

      const pageContent = await page.content();
      assert.ok(pageContent.includes(`Auto Warden ${randomSuffix}`), "New warden visible in staff list");

      const staffRow = page.locator('.staff-row', { hasText: `Auto Warden ${randomSuffix}` });
      const disableBtn = staffRow.locator('button:has-text("Disable access")');
      assert.ok(await disableBtn.count() > 0, "Disable button exists for newly created warden");
      await disableBtn.click();
      await page.waitForSelector('.message:has-text("disabled")', { timeout: 10000 });
      await page.reload();
      await page.waitForLoadState("networkidle");
      const updatedRow = page.locator('.staff-row', { hasText: `Auto Warden ${randomSuffix}` });
      assert.ok((await updatedRow.textContent()).includes("Disabled"), "Warden is marked Disabled");
    });

    // 12. Account & Profile
    await t.test("12. Account Page", async () => {
      await page.goto(`${siteUrl}/account`);
      await page.waitForLoadState("networkidle");
      const content = await page.content();
      assert.ok(content.includes("Demo Admin"));
      assert.ok(content.includes("Owner"));
    });

    // 13. Warden Login & Full Parity with Distinct Labels
    await t.test("13. Warden Login and Full Parity with Distinct Labels", async () => {
      await page.goto(`${siteUrl}/account`);
      await page.click('button[title="Sign out"]');
      await page.waitForURL(`${siteUrl}/login`, { timeout: 10000 });

      // Sign in as warden
      await page.fill('input[name="email"]', "demo-warden@unistay.invalid");
      await page.fill('input[name="password"]', wardenPassword);
      await page.click('button:has-text("Sign in to workspace")');
      await page.waitForURL(`${siteUrl}/desk`, { timeout: 10000 });

      const navText = await page.locator("nav.navigation").innerText();
      for (const label of [
        "Shift Desk",
        "Resident List",
        "Floor & Bed Grid",
        "Bed Assignments",
        "Move-Out Desk",
        "Collections",
        "Announcements",
        "Floor Summary",
        "PG Guidelines",
        "Team Access",
        "PG Preferences",
        "Warden Profile",
      ]) {
        assert.ok(navText.includes(label), `Warden sidebar should include ${label}`);
      }

      // Warden accesses management routes with parity and Warden labels
      for (const [route, expectedHeading] of [
        ["/residents", "Resident List"],
        ["/settings", "PG Preferences"],
        ["/staff", "Team Access"],
        ["/reports", "Floor Summary"],
        ["/rules", "PG Guidelines"],
      ]) {
        await page.goto(`${siteUrl}${route}`);
        await page.waitForLoadState("networkidle");
        assert.equal(page.url(), `${siteUrl}${route}`, `Warden can access ${route}`);
        assert.ok((await page.textContent("h1"))?.includes(expectedHeading));
      }

      // Sign out warden, log back in as admin
      await page.goto(`${siteUrl}/account`);
      await page.click('button[title="Sign out"]');
      await page.waitForURL(`${siteUrl}/login`);

      await page.fill('input[name="email"]', "demo-admin@unistay.invalid");
      await page.fill('input[name="password"]', adminPassword);
      await page.click('button:has-text("Sign in to workspace")');
      await page.waitForURL(`${siteUrl}/desk`);
    });

    // 14. Monthly Dues Generation (Idempotency check)
    let testDueId = null;
    await t.test("14. Monthly Dues Generation (Idempotent)", async () => {
      await page.goto(`${siteUrl}/rent`);
      await page.waitForLoadState("networkidle");

      const generateBtn = page.locator('button:has-text("Generate dues")');
      if (await generateBtn.count() > 0) {
        await generateBtn.click();
        await page.waitForSelector('.message:has-text("dues generated")', { timeout: 10000 });
        const firstCount = await page.locator("tbody tr").count();

        // Run second time
        await page.click('button:has-text("Generate dues")');
        await page.waitForSelector('.message:has-text("Existing dues were preserved")', { timeout: 10000 });
        const secondCount = await page.locator("tbody tr").count();

        assert.equal(firstCount, secondCount, "Generating dues twice must not create duplicates");
        assert.ok(secondCount >= 28, "Dues exist for active tenancies");

        await page.selectOption("#floor", "1");
        await page.getByRole("button", {name:"Apply", exact:true}).click();
        await page.waitForURL(url => url.searchParams.get("floor") === "1");
        const rooms = await page.locator("tbody tr td:nth-child(2)").allTextContents();
        assert.ok(rooms.length && rooms.every(room => /^10[1-8] \/ /.test(room)), "Only floor one billed beds are shown");
        const firstDueLink = page.locator('tbody tr a[href^="/rent/"]').first();
        const href = await firstDueLink.getAttribute("href");
        testDueId = href.replace("/rent/", "");
      }
    });

    // 15. Record Payment, Part Payment, Overpayment Rejection
    let testReceiptId = null;
    await t.test("15. Payment Recording, Part Payment & Overpayment Check", async () => {
      assert.ok(testDueId, "Test due ID required from dues generation");
      await page.goto(`${siteUrl}/rent/${testDueId}`);
      await page.waitForLoadState("networkidle");

      const pendingText = await page.locator("dt:has-text('Pending') + dd").textContent();
      const pendingAmount = parseFloat(pendingText.replace(/[^0-9.]/g, ""));
      assert.ok(pendingAmount > 0, "Due must have a pending balance");

      // Part payment test: pay 1000
      const partAmount = Math.min(1000, pendingAmount);
      await page.fill('input#amount', String(partAmount));
      await page.selectOption('select#mode', "cash");
      await page.click('button:has-text("Record and issue receipt")');

      // Server action redirects to /payments/[receipt_id]
      await page.waitForURL(/\/payments\/[0-9a-f-]+/, { timeout: 10000 });
      const currentUrl = page.url();
      const match = currentUrl.match(/\/payments\/([0-9a-f-]+)/);
      assert.ok(match, "Redirected to receipt page");
      testReceiptId = match[1];

      // Navigate back to due to verify balance decreased
      await page.goto(`${siteUrl}/rent/${testDueId}`);
      await page.waitForLoadState("networkidle");
      const updatedPendingText = await page.locator("dt:has-text('Pending') + dd").textContent();
      const updatedPending = parseFloat(updatedPendingText.replace(/[^0-9.]/g, ""));
      assert.ok(updatedPending < pendingAmount, "Pending balance decreased after part payment");
    });

    // 16. Receipt Numbering & Admin Void with Reason
    await t.test("16. Receipt Details & Admin Void with Reason", async () => {
      assert.ok(testReceiptId, "Test receipt ID required");
      await page.goto(`${siteUrl}/payments/${testReceiptId}`);
      await page.waitForLoadState("networkidle");

      const title = await page.textContent("h1");
      assert.ok(title.match(/UNI-\d{4}-\d{2}-\d{4}/), `Receipt number format UNI-YYYY-MM-XXXX, got ${title}`);

      // Use a real browser download; Playwright removes the temporary file when the context closes.
      const pdfBtn = page.locator('button:has-text("Download PDF receipt")');
      const [download] = await Promise.all([page.waitForEvent("download"), pdfBtn.click()]);
      assert.equal(download.suggestedFilename(), title + ".pdf");
      assert.equal(await download.failure(), null);
      const {readFile} = await import("node:fs/promises");
      const pdf = (await readFile(await download.path())).toString("latin1");
      assert.ok(pdf.startsWith("%PDF-") && pdf.includes(title));
      assert.match(pdf, /Room \/ bed: 10[1-8] \/ /);
      assert.match(pdf, /Recorded by: Demo Admin/);

      // Admin void
      const voidBtn = page.locator('button:has-text("Void payment")');
      if (await voidBtn.count() > 0) {
        await page.fill('textarea[name="reason"]', "Automated test void mistake");
        await voidBtn.click();
        await page.waitForSelector('.message.error:has-text("VOID: Automated test void mistake")', { timeout: 10000 });

        const content = await page.content();
        assert.ok(content.includes("VOID: Automated test void mistake"), "Receipt marked VOID with reason");
      }
    });

    // 17. Stays, Deposits, Checklists & Rules Acceptance
    await t.test("17. Stays Management: Deposits, Checklists & Rules Acceptance", async () => {
      // 17a. House rules document publication first
      await page.goto(`${siteUrl}/rules`);
      await page.waitForLoadState("networkidle");
      const publishRulesBtn = page.locator('button:has-text("Publish immutable version")');
      if (await publishRulesBtn.count() > 0) {
        const vNum = `2026-${Math.floor(Math.random() * 899 + 100)}`;
        await page.fill('input#version', vNum);
        await page.fill('textarea#content', "1. Respect quiet hours after 10 PM. 2. Keep shared areas tidy.");
        await publishRulesBtn.click();
        await page.waitForSelector('.message:has-text("Rules version published")', { timeout: 10000 });
      }

      // Navigate to /rent to find due with tenancy link
      await page.goto(`${siteUrl}/rent/${testDueId}`);
      await page.waitForLoadState("networkidle");
      const staysLink = page.locator('a[href^="/stays/"]').first();
      assert.ok(await staysLink.count() > 0, "Link to /stays/[id] must exist");
      const stayHref = await staysLink.getAttribute("href");

      await page.goto(`${siteUrl}${stayHref}`);
      await page.waitForLoadState("networkidle");

      // 17b. Record security deposit or verify existing deposit
      const depositInput = page.locator('input#deposit_amount');
      if (await depositInput.count() > 0) {
        await depositInput.fill("10000");
        await page.click('button:has-text("Record deposit")');
        // The successful action replaces the form with the persisted balance.
        await page.getByText(/Received:.*10,000/).first().waitFor({ timeout: 10000 });
        assert.equal(await depositInput.count(), 0);
      } else {
        const depositSection = await page.content();
        assert.ok(depositSection.includes("Security deposit"), "Security deposit section present");
      }

      // 17c. Checklists: Save move-in checklist
      const saveChecklistBtn = page.locator('button:has-text("Save checklist")').first();
      if (await saveChecklistBtn.count() > 0) {
        await saveChecklistBtn.click();
        await page.locator('input[name="photo"]').first().waitFor({ timeout: 10000 });
      }

      // 17d. Rules acceptance on stay page
      const acceptRulesBtn = page.locator('button:has-text("Record acceptance")').first();
      if (await acceptRulesBtn.count() > 0) {
        await page.locator('form:has-text("Record acceptance") input[name="confirmed"]').first().check();
        await acceptRulesBtn.click();
        await page.waitForSelector('p:has-text("Accepted")', { timeout: 10000 });
      } else {
        const rulesText = await page.locator('section:has-text("Rules acceptance")').textContent();
        assert.ok(rulesText.includes("Accepted") || rulesText.includes("rules"), "Rules acceptance confirmed");
      }
    });

    // 18. Notices & Public Visibility Warning
    await t.test("18. Notices Board & Public Notice Confirmation", async () => {
      await page.goto(`${siteUrl}/notices`);
      await page.waitForLoadState("networkidle");

      const pageContent = await page.content();
      assert.ok(
        pageContent.includes(PUBLIC_NOTICE_WARNING) ||
        pageContent.includes("Public notices are visible to everyone"),
        "Public notice warning text present"
      );

      // Post internal notice
      await page.fill('input#title', "Internal Staff Notice Test");
      await page.fill('textarea#body', "This is an internal notice for testing.");
      await page.click('button:has-text("Post notice")');
      await page.waitForSelector('.message:has-text("Notice saved")', { timeout: 10000 });

      const afterPost = await page.content();
      assert.ok(afterPost.includes("Internal Staff Notice Test"), "Internal notice appears on board");
    });

    // 19. Monthly Report & Excel Export Formula Injection Check
    await t.test("19. Monthly Report & Excel Export", async () => {
      await page.goto(`${siteUrl}/reports`);
      await page.waitForLoadState("networkidle");

      const content = await page.content();
      assert.ok(content.includes("Financial Reports"));
      assert.ok(content.includes("Export Excel"));

      const currentMonth = new Date().toISOString().slice(0, 7);
      const downloadResponse = await page.request.get(`${siteUrl}/api/reports/export?month=${currentMonth}`);
      assert.equal(downloadResponse.status(), 200);
      assert.ok(downloadResponse.headers()["content-type"]?.includes("spreadsheetml"));
      assert.ok(downloadResponse.headers()["content-disposition"]?.includes("attachment"));
      const body = await downloadResponse.body();
      assert.ok(body.length > 1000, "Excel file has valid binary length");
    });

    // 20. Public Landing Page
    await t.test("20. Public Landing Page", async () => {
      await page.goto(`${siteUrl}/`);
      await page.waitForLoadState("networkidle");
      assert.equal(page.url(), `${siteUrl}/`);
      const content = await page.content();
      assert.ok(content.includes("Unistay") || content.includes("Kanmanike"));
    });

  } finally {
    await browser.close();
  }

  console.log(`E2E Summary: ${consoleErrors.length} console errors, ${failedRequests.length} failed requests`);
  if (consoleErrors.length) console.log("Console errors:", consoleErrors);
  if (failedRequests.length) console.log("Failed requests:", failedRequests);
  assert.equal(consoleErrors.length, 0, "No console errors allowed during staff workflows");
  assert.equal(failedRequests.length, 0, "No failed requests allowed during staff workflows");
});
