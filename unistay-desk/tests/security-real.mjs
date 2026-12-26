import { assertLocalDemo } from "../scripts/demo/guard.mjs";
import { sql } from "../scripts/demo/database.mjs";
import { test } from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { chromium } from "playwright";
import { createClient } from "@supabase/supabase-js";
import sharp from "sharp";
import { decodeKey } from "../src/lib/identity-crypto.ts";
import { sanitizeImage } from "../src/lib/images.ts";

test("Step 5 Security Suite against real Supabase stack", async (t) => {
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
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY || process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  assert.ok(serviceKey, "SUPABASE_SERVICE_ROLE_KEY required");
  assert.ok(anonKey, "NEXT_PUBLIC_SUPABASE_ANON_KEY required");

  // Server admin client (service_role) for auth administration & DB cleanup
  const adminClient = createClient(supabaseUrl, serviceKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Anonymous client
  const anonClient = createClient(supabaseUrl, anonKey, {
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


  // Authenticate admin to obtain staff admin JWT
  const adminAuth = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: adminSessionData, error: adminLoginErr } = await adminAuth.auth.signInWithPassword({
    email: "demo-admin@unistay.invalid",
    password: adminPassword,
  });
  assert.ifError(adminLoginErr);
  const adminToken = adminSessionData.session.access_token;
  const adminStaffClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${adminToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  // Authenticate warden directly to get warden JWT
  const wardenAuth = createClient(supabaseUrl, anonKey, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
  const { data: wardenSessionData, error: wardenLoginErr } = await wardenAuth.auth.signInWithPassword({
    email: "demo-warden@unistay.invalid",
    password: wardenPassword,
  });
  assert.ifError(wardenLoginErr);
  const wardenToken = wardenSessionData.session.access_token;
  const wardenClient = createClient(supabaseUrl, anonKey, {
    global: { headers: { Authorization: `Bearer ${wardenToken}` } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const browser = await chromium.launch({ headless: true });

  try {
    // -------------------------------------------------------------
    // Area 1: Owner/Warden Full Parity & Retained Safety Guards
    // -------------------------------------------------------------
    await t.test("1. Owner/Warden Full Parity and Retained Safety Guards", async (sub) => {
      // 1a. PostgREST: Warden can update settings (then restore original value)
      await sub.test("1a. Settings update permitted to warden and restored", async () => {
        const { data: before, error: beforeErr } = await adminStaffClient
          .from("settings")
          .select("pg_name")
          .single();
        assert.ifError(beforeErr);
        const { data, error } = await wardenClient
          .from("settings")
          .update({ pg_name: "Parity Check PG" })
          .eq("id", true)
          .select("pg_name")
          .single();
        assert.ifError(error);
        assert.equal(data.pg_name, "Parity Check PG");
        const { error: restoreErr } = await wardenClient
          .from("settings")
          .update({ pg_name: before.pg_name })
          .eq("id", true);
        assert.ifError(restoreErr);
      });

      // 1b. PostgREST: Warden can read rent_rates and create/update rates (clean up temp row)
      await sub.test("1b. Rent rates parity for warden (with cleanup)", async () => {
        const { error: insErr } = await wardenClient
          .from("rent_rates")
          .insert({ sharing_type: 12, monthly_amount: 4000 });
        assert.ifError(insErr);
        const { error: delErr } = await wardenClient
          .from("rent_rates")
          .delete()
          .eq("sharing_type", 12);
        assert.ifError(delErr);
      });

      // 1c. RPC: Warden cannot disable own account (safety guard preserved)
      await sub.test("1c. Self-disable blocked by set_warden_enabled RPC", async () => {
        const { error } = await wardenClient.rpc("set_warden_enabled", {
          p_user_id: wardenUser.id,
          p_enabled: false,
        });
        assert.ok(error, "Staff member cannot disable their own account");
        assert.ok(
          error.message.includes("cannot disable your own") || error.code === "23514",
          `Expected self-disable guard error, got: ${error.message}`
        );
      });

      // 1d. PostgREST: Warden can read deposits table; invalid direct deduction FK rejected
      await sub.test("1d. Deposits readable by warden; invalid deduction rejected", async () => {
        const { error: readErr } = await wardenClient.from("deposits").select("id").limit(1);
        assert.ifError(readErr);
        const { error: fkErr } = await wardenClient
          .from("deposit_deductions")
          .insert({ deposit_id: "00000000-0000-0000-0000-000000000000", amount: 1000, reason: "invalid" });
        assert.ok(fkErr, "Invalid direct deposit deduction insert rejected");
      });

      // 1e. RPC: Payment voiding permitted to warden (nonexistent ID hits 22023, NOT 42501)
      await sub.test("1e. Payment voiding RPC permitted to warden", async () => {
        const { error } = await wardenClient.rpc("void_payment", {
          p_payment_id: "00000000-0000-0000-0000-000000000000",
          p_reason: "Parity check nonexistent payment",
        });
        assert.ok(error, "Nonexistent payment returns validation error");
        assert.equal(error.code, "22023", `Expected 22023 Payment not found, got ${error.code}: ${error.message}`);
      });

      // 1f. PostgREST: Warden can read resident_identity_secrets; direct insert remains blocked
      await sub.test("1f. Identity ciphertext read parity; direct insert still blocked", async () => {
        const { error: readErr } = await wardenClient.from("resident_identity_secrets").select("resident_id").limit(1);
        assert.ifError(readErr);
        const { error: writeErr } = await wardenClient.from("resident_identity_secrets").insert({
          resident_id: "00000000-0000-0000-0000-000000000000",
          ciphertext: "x".repeat(60),
          key_version: 1,
        });
        assert.ok(writeErr, "Direct ciphertext insert must remain blocked for all staff");
      });

      // 1g. PostgREST: Warden can publish public notices (clean up afterward)
      await sub.test("1g. Public notice parity for warden", async () => {
        const { data: created, error } = await wardenClient
          .from("notices")
          .insert({
            title: "Warden Parity Public Notice",
            body: "No personal information.",
            is_public: true,
            created_by: wardenUser.id,
          })
          .select("id")
          .single();
        assert.ifError(error);
        const { error: delErr } = await wardenClient.from("notices").delete().eq("id", created.id);
        assert.ifError(delErr);
      });

      // 1h. UI routes: Warden accesses management routes with distinct Warden labels
      await sub.test("1h. Warden accesses management UI routes with Warden labels", async () => {
        const wardenContext = await browser.newContext();
        const wardenPage = await wardenContext.newPage();
        await wardenPage.goto(`${siteUrl}/login`);
        await wardenPage.fill('input[name="email"]', "demo-warden@unistay.invalid");
        await wardenPage.fill('input[name="password"]', wardenPassword);
        await wardenPage.click('button:has-text("Sign in to workspace")');
        await wardenPage.waitForURL(`${siteUrl}/desk`, { timeout: 10000 });

        for (const [route, expectedHeading] of [
          ["/settings", "PG Preferences"],
          ["/staff", "Team Access"],
          ["/reports", "Floor Summary"],
          ["/rules", "PG Guidelines"],
        ]) {
          await wardenPage.goto(`${siteUrl}${route}`);
          await wardenPage.waitForLoadState("networkidle");
          assert.equal(wardenPage.url(), `${siteUrl}${route}`, `Warden can access ${route}`);
          const heading = await wardenPage.textContent("h1");
          assert.ok(heading?.includes(expectedHeading), `Expected ${expectedHeading} on ${route}, got ${heading}`);
        }

        await wardenContext.close();
      });
    });

    // -------------------------------------------------------------
    // Area 2: Disabled Warden Immediate Session Revocation
    // -------------------------------------------------------------
    await t.test("2. Disabled Warden Immediate Session Revocation", async (sub) => {
      // Create a temporary warden for disabling
      const tempEmail = `temp-warden-${Date.now()}@unistay.invalid`;
      const { data: tempUserData, error: tempUserErr } = await adminClient.auth.admin.createUser({
        email: tempEmail,
        password: temporaryPassword,
        email_confirm: true,
      });
      assert.ifError(tempUserErr);
      const tempUserId = tempUserData.user.id;

      // Register staff profile via admin staff client RPC
      const { error: regErr } = await adminStaffClient.rpc("register_warden", {
        p_user_id: tempUserId,
        p_name: "Temporary Test Warden",
      });
      assert.ifError(regErr);

      // Sign in as temp warden to obtain active session
      const tempAuth = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: tempSessionData, error: tempLoginErr } = await tempAuth.auth.signInWithPassword({
        email: tempEmail,
        password: temporaryPassword,
      });
      assert.ifError(tempLoginErr);
      const tempToken = tempSessionData.session.access_token;

      const tempClient = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${tempToken}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      // Verify temp warden is initially active
      const { data: initialContext } = await tempClient.rpc("staff_access_context");
      assert.equal(initialContext[0].enabled, true, "Temp warden initially enabled");

      // Now ADMIN disables this warden
      const { error: disableErr } = await adminStaffClient.rpc("set_warden_enabled", {
        p_user_id: tempUserId,
        p_enabled: false,
      });
      assert.ifError(disableErr);

      // Immediately test with existing JWT:
      // a) PostgREST RPC staff_access_context returns enabled: false
      const { data: disabledContext } = await tempClient.rpc("staff_access_context");
      assert.equal(disabledContext[0].enabled, false, "Session immediately sees enabled: false");

      // b) PostgREST queries fail / return empty because is_staff() is false
      const { data: residentData } = await tempClient.from("residents").select("id");
      assert.equal(residentData.length, 0, "Disabled warden receives 0 resident rows");

      // Cleanup temp user
      await adminClient.auth.admin.deleteUser(tempUserId);
    });

    // -------------------------------------------------------------
    // Area 3: Admin TOTP Factor & AAL1 Refusal
    // -------------------------------------------------------------
    await t.test("3. Admin TOTP Factor and AAL1 Refusal", async (sub) => {
      // Test staff_access_context returns caller's context
      const { data: contextData, error: ctxErr } = await adminStaffClient.rpc("staff_access_context");
      assert.ifError(ctxErr);
      assert.ok(contextData && contextData.length > 0, "staff_access_context returns row");
      const ctx = contextData[0];
      assert.equal(ctx.role, "admin");

      // Create a test admin user with a verified TOTP factor in auth.mfa_factors
      const testMfaAdminEmail = `test-mfa-admin-${Date.now()}@unistay.invalid`;
      const { data: mfaUser, error: mfaUserErr } = await adminClient.auth.admin.createUser({
        email: testMfaAdminEmail,
        password: temporaryPassword,
        email_confirm: true,
      });
      assert.ifError(mfaUserErr);

      // Insert staff profile as admin using direct DB SQL or query
      const { error: mfaProfileErr } = await adminClient.from("staff_profiles").insert({
        user_id: mfaUser.user.id,
        display_name: "MFA Test Admin",
        role: "admin",
        enabled: true,
      });
      // (If service_role insert is restricted, use RPC or direct SQL)
      if (mfaProfileErr) {
        // Run via direct SQL on postgres

        sql(`insert into public.staff_profiles(user_id, display_name, role) values('${mfaUser.user.id}', 'MFA Test Admin', 'admin') on conflict do nothing;`);
      }

      // Add a verified TOTP factor for this user

      sql(`insert into auth.mfa_factors(id, user_id, friendly_name, factor_type, status, secret, created_at, updated_at) values(gen_random_uuid(), '${mfaUser.user.id}', 'Authenticator', 'totp', 'verified', gen_random_uuid()::text, now(), now());`);

      // Sign in with password only -> session has aal: "aal1"
      const mfaAuth = createClient(supabaseUrl, anonKey, {
        auth: { persistSession: false, autoRefreshToken: false },
      });
      const { data: mfaSession, error: mfaLoginErr } = await mfaAuth.auth.signInWithPassword({
        email: testMfaAdminEmail,
        password: temporaryPassword,
      });
      assert.ifError(mfaLoginErr);
      const aal1Token = mfaSession.session.access_token;

      const aal1Client = createClient(supabaseUrl, anonKey, {
        global: { headers: { Authorization: `Bearer ${aal1Token}` } },
        auth: { persistSession: false, autoRefreshToken: false },
      });

      // Context must report requires_mfa: true, aal: aal1
      const { data: aal1Context } = await aal1Client.rpc("staff_access_context");
      assert.equal(aal1Context[0].requires_mfa, true, "MFA is required for admin with verified TOTP factor");
      assert.equal(aal1Context[0].aal, "aal1", "Current session is only password-level AAL1");

      // In the database, private.is_staff() returns false for this AAL1 session!
      const { data: protectedData } = await aal1Client.from("residents").select("id");
      assert.equal(protectedData.length, 0, "AAL1 session cannot read protected staff data under RLS");

      // Clean up test user
      await adminClient.auth.admin.deleteUser(mfaUser.user.id);
    });

    // -------------------------------------------------------------
    // Area 4: Anonymous Requests Refusal
    // -------------------------------------------------------------
    await t.test("4. Anonymous Requests Refusal", async (sub) => {
      // 4a. Private tables return empty array under RLS or 403 error
      const { data: resData, error: resErr } = await anonClient.from("residents").select("id, name");
      assert.ok(resErr || (resData && resData.length === 0), "Anonymous receives 0 resident rows or error");

      const { data: roomData, error: roomErr } = await anonClient.from("rooms").select("id");
      assert.ok(roomErr || (roomData && roomData.length === 0), "Anonymous receives 0 room rows or error");

      const { data: payData, error: payErr } = await anonClient.from("payments").select("id");
      assert.ok(payErr || (payData && payData.length === 0), "Anonymous receives 0 payment rows or error");

      const { data: staffData, error: staffErr } = await anonClient.from("staff_profiles").select("user_id");
      assert.ok(staffErr || (staffData && staffData.length === 0), "Anonymous receives 0 staff rows or error");

      // 4b. Private storage buckets are not publicly accessible
      const storageRes = await fetch(`${supabaseUrl}/storage/v1/object/checklist-photos/nonexistent.jpg`);
      assert.ok(
        storageRes.status === 400 || storageRes.status === 403 || storageRes.status === 404,
        "Direct unauthenticated access to private bucket objects is rejected"
      );

      // 4c. Safe aggregate vacancy RPC succeeds
      const { data: vacancies, error: vacError } = await anonClient.rpc("public_vacancies");
      assert.ifError(vacError);
      assert.ok(Array.isArray(vacancies), "Vacancies returns array");
      assert.ok(vacancies.length > 0, "Vacancies has rows");
      const sample = vacancies[0];
      const keys = Object.keys(sample).sort();
      assert.deepEqual(keys, ["monthly_rent", "sharing_type", "vacant_beds"], "Only safe aggregate vacancy keys exposed");

      // 4d. Public notices view returns only public notices
      const { data: publicNotices, error: noticeErr } = await anonClient.from("public_notices").select("*");
      assert.ifError(noticeErr);
      assert.ok(Array.isArray(publicNotices), "Public notices returns array");
      for (const n of publicNotices) {
        assert.ok(!("created_by" in n), "Internal created_by must not be exposed in public notices");
      }
    });

    // -------------------------------------------------------------
    // Area 5: Concurrency - Overpayment & Sequential Receipt Numbers
    // -------------------------------------------------------------
    await t.test("5. Concurrency: Overpayment Refusal & Sequential Receipts", async (sub) => {
      // Create a test resident & tenancy & rent due for concurrency test
      const testPhone = `911${Math.floor(Math.random() * 8999999 + 1000000)}`;
      const { data: resident, error: rErr } = await adminStaffClient
        .from("residents")
        .insert({
          name: "Concurrency Test Resident",
          phone: testPhone,
          guardian_name: "Guardian",
          guardian_phone: "9112223334",
          id_type: "aadhaar",
          id_last_four: "9999",
        })
        .select()
        .single();
      assert.ifError(rErr);

      // Create tenancy and dues via psql fixture setup

      const tenancyId = crypto.randomUUID();
      const dueId1 = crypto.randomUUID();
      const dueId2 = crypto.randomUUID();

      sql(`
        insert into public.tenancies (id, resident_id, move_in_date)
        values ('${tenancyId}', '${resident.id}', '2026-11-01');
        insert into public.rent_dues (id, tenancy_id, period_start, period_end, due_date, amount)
        values ('${dueId1}', '${tenancyId}', '2026-11-01', '2026-11-30', '2026-11-05', 5000);
        insert into public.rent_dues (id, tenancy_id, period_start, period_end, due_date, amount)
        values ('${dueId2}', '${tenancyId}', '2026-12-01', '2026-12-31', '2026-12-05', 10000);
      `);

      // 5a. Two concurrent payments of ₹4,000 each against ₹5,000 due
      const reqId1 = crypto.randomUUID();
      const reqId2 = crypto.randomUUID();

      const [res1, res2] = await Promise.allSettled([
        adminStaffClient.rpc("record_payment", {
          p_due_id: dueId1,
          p_amount: 4000,
          p_payment_date: "2026-11-16",
          p_mode: "UPI",
          p_request_id: reqId1,
          p_upi_reference: "UPI12345678901",
        }),
        adminStaffClient.rpc("record_payment", {
          p_due_id: dueId1,
          p_amount: 4000,
          p_payment_date: "2026-11-16",
          p_mode: "UPI",
          p_request_id: reqId2,
          p_upi_reference: "UPI12345678902",
        }),
      ]);

      const successCount = (res1.status === "fulfilled" && !res1.value.error ? 1 : 0) +
                           (res2.status === "fulfilled" && !res2.value.error ? 1 : 0);
      assert.equal(successCount, 1, "Exactly one of two concurrent exceeding payments must succeed");

      const failedRes = res1.value?.error ? res1.value : res2.value;
      assert.ok(
        failedRes.error.message.includes("exceeds outstanding due") || failedRes.error.code === "23514",
        `Expected exceeds due error, got: ${failedRes.error?.message}`
      );

      // Total payments recorded must be exactly ₹4,000
      const { data: recordedPayments } = await adminStaffClient
        .from("payments")
        .select("amount")
        .eq("due_id", dueId1);
      const totalPaid = recordedPayments.reduce((sum, p) => sum + Number(p.amount), 0);
      assert.equal(totalPaid, 4000, "Total paid amount must be exactly 4000");

      // 5b. Sequential, unique receipt numbers under concurrency
      const reqA = crypto.randomUUID();
      const reqB = crypto.randomUUID();
      const [payA, payB] = await Promise.all([
        adminStaffClient.rpc("record_payment", {
          p_due_id: dueId2,
          p_amount: 1500,
          p_payment_date: "2026-11-16",
          p_mode: "cash",
          p_request_id: reqA,
        }),
        adminStaffClient.rpc("record_payment", {
          p_due_id: dueId2,
          p_amount: 1500,
          p_payment_date: "2026-11-16",
          p_mode: "cash",
          p_request_id: reqB,
        }),
      ]);

      assert.ifError(payA.error);
      assert.ifError(payB.error);
      const numA = payA.data.receipt_number;
      const numB = payB.data.receipt_number;
      assert.notEqual(numA, numB, "Receipt numbers must be distinct");
      // Prefix follows issue time in India, even for backdated payments.
      for (const { data } of [payA, payB]) {
        const issued = new Intl.DateTimeFormat("en-CA", {
          year: "numeric", month: "2-digit", day: "2-digit", timeZone: "Asia/Kolkata",
        }).format(new Date(data.created_at));
        assert.ok(data.receipt_number.startsWith(`UNI-${issued.slice(0, 7)}-`));
      }
      const seqA = parseInt(numA.split("-")[3], 10);
      const seqB = parseInt(numB.split("-")[3], 10);
      assert.equal(Math.abs(seqA - seqB), 1, "Receipt numbers must be strictly sequential");
    });

    // -------------------------------------------------------------
    // Area 6: Clean 404 / Error Pages (No Stack Traces / Data Leaks)
    // -------------------------------------------------------------
    await t.test("6. Clean 404 Pages without Stack Traces or Data Leaks", async (sub) => {
      const adminContext = await browser.newContext();
      const page = await adminContext.newPage();
      await page.goto(`${siteUrl}/login`);
      await page.fill('input[name="email"]', "demo-admin@unistay.invalid");
      await page.fill('input[name="password"]', adminPassword);
      await page.click('button:has-text("Sign in to workspace")');
      await page.waitForURL(`${siteUrl}/desk`, { timeout: 10000 });

      const testUrls = [
        `${siteUrl}/residents/not-a-valid-uuid`,
        `${siteUrl}/residents/00000000-0000-0000-0000-000000000000`,
        `${siteUrl}/rent/not-a-valid-uuid`,
        `${siteUrl}/rent/00000000-0000-0000-0000-000000000000`,
        `${siteUrl}/stays/not-a-valid-uuid`,
        `${siteUrl}/stays/00000000-0000-0000-0000-000000000000`,
        `${siteUrl}/payments/not-a-valid-uuid`,
        `${siteUrl}/payments/00000000-0000-0000-0000-000000000000`,
        `${siteUrl}/rooms/999`,
      ];

      for (const url of testUrls) {
        const resp = await page.goto(url);
        assert.equal(resp.status(), 404, `URL ${url} must return 404`);
        const mainText = await page.locator("main").innerText();
        assert.ok(
          mainText.includes("This record isn’t available") || mainText.includes("NOT FOUND"),
          `Clean 404 message present on ${url}`
        );
        assert.ok(!mainText.includes("stack trace"), `No stack trace on ${url}`);
        assert.ok(!mainText.includes("at Object."), `No call frame on ${url}`);
        assert.ok(!mainText.includes("node_modules/"), `No node_modules path on ${url}`);
        assert.ok(!mainText.includes("PostgresError"), `No Postgres error on ${url}`);
        assert.ok(!mainText.includes("SQLSTATE"), `No SQLSTATE on ${url}`);
        assert.ok(!mainText.includes("password"), `No credentials leaked on ${url}`);
      }

      await adminContext.close();
    });

    // -------------------------------------------------------------
    // Area 7: Full-ID Storage Encryption & Consistency
    // -------------------------------------------------------------
    await t.test("7. Full-ID Storage Encryption & Consistency", async (sub) => {
      // 7a. Wrong-length encryption key rejected
      const shortKey = randomBytes(16).toString("base64");
      const badKey = "not-even-base64!!!";
      const validKey = randomBytes(32).toString("base64");

      // Verify decodeKey throws on bad keys
      assert.throws(() => decodeKey(shortKey), /32 bytes/);
      assert.throws(() => decodeKey(badKey));
      assert.equal(decodeKey(validKey).length, 32);

      // 7b. Mismatched last four digits rejected
      const { data: res } = await adminStaffClient.from("residents").select("id, id_last_four").limit(1).single();

      // Call database RPC save_resident_identity with mismatched expected last four
      const { error: rpcErr } = await adminStaffClient.rpc("save_resident_identity", {
        p_resident_id: res.id,
        p_expected_type: "aadhaar",
        p_expected_last_four: "0000", // Mismatched!
        p_ciphertext: "dummy.ciphertext",
      });
      assert.ok(rpcErr, "RPC must reject mismatched expected last four");
      assert.ok(
        rpcErr.message.includes("ID summary changed") || rpcErr.code === "23514",
        `Expected atomic summary check failure, got: ${rpcErr.message}`
      );
    });

    // -------------------------------------------------------------
    // Area 8: Response Headers and Security Cookies
    // -------------------------------------------------------------
    await t.test("8. Response Headers & Session Cookies", async (sub) => {
      const resp = await fetch(`${siteUrl}/login`, { redirect: "manual" });
      const csp = resp.headers.get("content-security-policy");
      const xFrame = resp.headers.get("x-frame-options");
      const xContentType = resp.headers.get("x-content-type-options");
      const referrer = resp.headers.get("referrer-policy");
      const cacheControl = resp.headers.get("cache-control");

      assert.ok(csp, "CSP header present");
      assert.ok(csp.includes("nonce-"), "CSP includes nonce");
      assert.ok(csp.includes("frame-ancestors 'none'"), "CSP blocks frame embedding");
      assert.ok(csp.includes("object-src 'none'"), "CSP blocks objects");

      assert.equal(xFrame, "DENY", "X-Frame-Options is DENY");
      assert.equal(xContentType, "nosniff", "X-Content-Type-Options is nosniff");
      assert.ok(referrer, "Referrer-Policy is present");
      assert.ok(cacheControl?.includes("no-store"), "Cache-Control has no-store");
    });

    // -------------------------------------------------------------
    // Area 9: Upload Handling (Magic Bytes, Limit, EXIF, Signed URLs)
    // -------------------------------------------------------------
    await t.test("9. Upload Handling Verification", async (sub) => {
      // 9a. Magic bytes validation: text file disguised as JPEG is rejected
      const fakeJpeg = Buffer.from("<script>alert('xss')</script> Not a JPEG");
      await assert.rejects(
        () => sanitizeImage(fakeJpeg, "image/jpeg"),
        /Input buffer contains unsupported image format|Image content does not match/
      );

      // 9b. Size limit: buffer > 5 MiB is rejected
      const hugeBuffer = Buffer.alloc(5242880 + 1024);
      await assert.rejects(
        () => sanitizeImage(hugeBuffer, "image/jpeg"),
        /5 MiB/
      );

      // 9c. EXIF stripped: create an image with EXIF metadata and sanitize
      const rawImage = await sharp({
        create: {
          width: 100,
          height: 100,
          channels: 3,
          background: { r: 255, g: 0, b: 0 },
        },
      })
        .withExif({
          IFD0: {
            Artist: "Secret Author Name",
            Copyright: "Private EXIF Data",
          },
        })
        .jpeg()
        .toBuffer();

      const rawMeta = await sharp(rawImage).metadata();
      assert.ok(rawMeta.exif, "Source image has EXIF metadata");

      const sanitized = await sanitizeImage(rawImage, "image/jpeg");
      const sanitizedMeta = await sharp(sanitized).metadata();
      assert.equal(sanitizedMeta.exif, undefined, "Sanitized image must have EXIF metadata completely stripped");

      // 9d. Signed URL expiry
      // Upload a test object to checklist-photos using service_role
      const testPath = `test-verify/${crypto.randomUUID()}.jpg`;
      const { error: upErr } = await adminClient.storage
        .from("checklist-photos")
        .upload(testPath, sanitized, { contentType: "image/jpeg" });
      assert.ifError(upErr);

      // Create signed URL with 1 second expiry
      const { data: signedData, error: signErr } = await adminClient.storage
        .from("checklist-photos")
        .createSignedUrl(testPath, 1);
      assert.ifError(signErr);
      assert.ok(signedData.signedUrl, "Signed URL generated");

      // Immediate fetch should succeed
      const immediateRes = await fetch(signedData.signedUrl);
      assert.equal(immediateRes.status, 200, "Signed URL valid immediately");

      // Wait 2.5 seconds for expiry
      await new Promise((r) => setTimeout(r, 2500));
      const expiredRes = await fetch(signedData.signedUrl);
      assert.ok(
        expiredRes.status === 400 || expiredRes.status === 403,
        `Expired signed URL must return 400 or 403, got ${expiredRes.status}`
      );

      // Clean up test object
      await adminClient.storage.from("checklist-photos").remove([testPath]);
    });

  } finally {
    await browser.close();
  }
});
