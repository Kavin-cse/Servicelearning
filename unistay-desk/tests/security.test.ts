import test from "node:test";
import assert from "node:assert/strict";
import { randomBytes } from "node:crypto";
import { isSameOrigin, contentSecurityPolicy } from "../src/lib/security";
import {
  decodeKey,
  encryptIdentity,
  decryptIdentity,
  validateIdentityStorageKey,
} from "../src/lib/identity-crypto";
import { allowLogin } from "../src/lib/auth/rate-limit";
import {
  residentSchema,
  roomSchema,
  tenancySchema,
  password,
  noticeSchema,
} from "../src/lib/validation/forms";
import { safeSearch, todayIST } from "../src/lib/format";

test("CSRF check accepts only exact configured origin", () => {
  assert.equal(
    isSameOrigin("https://desk.example", "https://desk.example/path"),
    true,
  );
  for (const origin of [
    null,
    "null",
    "https://evil.example",
    "http://desk.example",
    "https://desk.example.evil",
    "https://desk.example:444",
  ])
    assert.equal(isSameOrigin(origin, "https://desk.example"), false);
});
test("production CSP requires a nonce and excludes unsafe-eval", () => {
  const policy = contentSecurityPolicy("test-nonce", false);
  assert.ok(policy.includes("'nonce-test-nonce'"));
  assert.ok(policy.includes("frame-ancestors 'none'"));
  assert.ok(!policy.includes("unsafe-eval"));
  assert.ok(policy.includes("object-src 'none'"));
});
test("full ID encryption uses unique nonces and round trips", () => {
  const key = randomBytes(32);
  const a = encryptIdentity("123456781234", "resident-a", key),
    b = encryptIdentity("123456781234", "resident-a", key);
  assert.notEqual(a, b);
  assert.ok(!a.includes("123456781234"));
  assert.equal(decryptIdentity(a, "resident-a", key), "123456781234");
});
test("ciphertext tampering, wrong keys and swapping residents are rejected", () => {
  const key = randomBytes(32),
    cipher = encryptIdentity("ABC1234567", "resident-a", key);
  assert.throws(() => decryptIdentity(cipher, "resident-b", key));
  assert.throws(() => decryptIdentity(cipher, "resident-a", randomBytes(32)));
  const chunks = cipher.split(".");
  chunks[2] = randomBytes(16).toString("base64");
  assert.throws(() => decryptIdentity(chunks.join("."), "resident-a", key));
});
test("encryption key must have exact length and canonical base64", () => {
  assert.throws(() => decodeKey("secret"));
  assert.throws(() => decodeKey(randomBytes(31).toString("base64")));
  assert.equal(decodeKey(randomBytes(32).toString("base64")).length, 32);
});
test("login limiter bounds attempts within its window", () => {
  const name = "limiter-test@example.invalid";
  for (let i = 0; i < 10; i++)
    assert.equal(allowLogin(name, "test", 1000), true);
  assert.equal(allowLogin(name, "test", 1000), false);
  assert.equal(allowLogin(name, "test", 601001), true);
});
const resident = {
  name: "Test",
  phone: "9000000001",
  guardian_name: "Guardian",
  guardian_phone: "9000000002",
  id_type: "aadhaar",
  id_last_four: "1234",
  college_or_workplace: "",
};
test("resident validator rejects full IDs and invalid phones", () => {
  assert.ok(residentSchema.safeParse(resident).success);
  assert.ok(
    !residentSchema.safeParse({ ...resident, id_last_four: "123456789012" })
      .success,
  );
  assert.ok(
    !residentSchema.safeParse({ ...resident, phone: "not-a-phone" }).success,
  );
});
test("room validation forbids unmodelled floors and duplicate cupboards", () => {
  const beds = [{ label: "A", cupboard_number: "A" }];
  assert.ok(roomSchema.safeParse({ roomId: 101, beds }).success);
  for (const id of [1, 0, 109, 701])
    assert.ok(!roomSchema.safeParse({ roomId: id, beds }).success);
  assert.ok(
    !roomSchema.safeParse({
      roomId: 101,
      beds: [...beds, { label: "B", cupboard_number: "A" }],
    }).success,
  );
  assert.ok(!roomSchema.safeParse({ roomId: 101, beds: [] }).success);
});
test("tenancy validator treats blank override as room rate and rejects fractional paise", () => {
  const data = {
    resident_id: "10000000-0000-4000-8000-000000000001",
    bed_id: "20000000-0000-4000-8000-000000000001",
    move_in_date: todayIST(),
    rent_override: "",
  };
  assert.equal(tenancySchema.parse(data).rent_override, undefined);
  assert.ok(
    !tenancySchema.safeParse({ ...data, rent_override: "100.001" }).success,
  );
  assert.equal(
    tenancySchema.parse({ ...data, rent_override: "9000.50" }).rent_override,
    9000.5,
  );
});
test("staff password policy requires length and all character classes", () => {
  assert.ok(password.safeParse("Longer-Password-1").success);
  for (const v of [
    "short",
    "longpassword123",
    "LongPasswordABC",
    "LONGPASSWORD123!",
  ])
    assert.ok(!password.safeParse(v).success);
});
test("notice dates must be real calendar dates and not in the past", () => {
  const id = "10000000-0000-4000-8000-000000000001";
  assert.ok(
    !noticeSchema.safeParse({ tenancy_id: id, intended_date: "2026-02-30" })
      .success,
  );
  assert.ok(
    !noticeSchema.safeParse({ tenancy_id: id, intended_date: "2000-01-01" })
      .success,
  );
});
test("resident search escapes LIKE wildcards instead of concatenating PostgREST filters", () => {
  assert.equal(safeSearch("a%_\\b"), "a\\%\\_\\\\b");
});

test("enabling full-ID storage rejects absent, malformed, short and long keys", () => {
  for (const key of [
    "",
    "not base64",
    randomBytes(31).toString("base64"),
    randomBytes(33).toString("base64"),
  ])
    assert.throws(() => validateIdentityStorageKey(true, key));
  assert.doesNotThrow(() =>
    validateIdentityStorageKey(true, randomBytes(32).toString("base64")),
  );
  assert.doesNotThrow(() => validateIdentityStorageKey(false, ""));
});

test("sanitizer re-encodes approved images without EXIF metadata", async () => {
  const sharp = (await import("sharp")).default;
  const { sanitizeImage } = await import("../src/lib/images");
  const original = await sharp({
    create: { width: 16, height: 16, channels: 3, background: "#00aa66" },
  })
    .jpeg()
    .withExif({ IFD0: { Artist: "Private test metadata" } })
    .toBuffer();
  assert.ok((await sharp(original).metadata()).exif);
  const clean = await sanitizeImage(original, "image/jpeg");
  const meta = await sharp(clean).metadata();
  assert.equal(meta.format, "jpeg");
  assert.equal(meta.exif, undefined);
  for (const format of ["png", "webp"] as const) {
    const bytes = await sharp(original)[format]().toBuffer();
    assert.ok((await sanitizeImage(bytes, "image/" + format)).length > 0);
  }
});
test("sanitizer rejects MIME spoofing, SVG, invalid content and oversized payloads", async () => {
  const { sanitizeImage } = await import("../src/lib/images");
  await assert.rejects(sanitizeImage(Buffer.from("<svg/>"), "image/svg+xml"));
  await assert.rejects(
    sanitizeImage(Buffer.from("not an image"), "image/jpeg"),
  );
  await assert.rejects(
    sanitizeImage(Buffer.alloc(5 * 1024 * 1024 + 1), "image/jpeg"),
  );
  const sharp = (await import("sharp")).default;
  const png = await sharp({
    create: { width: 1, height: 1, channels: 3, background: "white" },
  })
    .png()
    .toBuffer();
  await assert.rejects(sanitizeImage(png, "image/jpeg"));
});
test("request body reader enforces size even without a content-length header", async () => {
  const { limitedBody } = await import("../src/lib/images");
  const request = new Request("http://localhost", {
    method: "POST",
    body: "123456",
  });
  await assert.rejects(limitedBody(request, 5));
  assert.equal(
    (
      await limitedBody(
        new Request("http://localhost", { method: "POST", body: "123" }),
        5,
      )
    ).length,
    3,
  );
});

test("Excel export preserves numeric money and neutralizes formula-like resident text", async () => {
  const { buildWorkbook } = await import("../src/lib/workbook");
  const { excelText } = await import("../src/lib/reports");
  const ExcelJS = (await import("exceljs")).default;
  assert.equal(excelText(' =HYPERLINK("bad")'), '\' =HYPERLINK("bad")');
  const bytes = await buildWorkbook({
    month: "2026-11",
    as_of: "2026-11-15T00:00:00Z",
    pg_name: "UniStay",
    collected: 500,
    billed: 9000,
    pending: 8500,
    beds: 2,
    occupied: 1,
    vacant: 1,
    occupancy: 50,
    dues: [
      {
        id: "due",
        tenancy_id: "stay",
        resident: "=1+1",
        period_start: "2026-11-01",
        period_end: "2026-12-01",
        due_date: "2026-11-05",
        amount: 9000,
        paid_amount: 500,
        pending_amount: 8500,
        status: "partial",
      },
    ],
    payments: [],
    trend: [{ month: "2026-11", collected: 500 }],
  });
  const book = new ExcelJS.Workbook();
  await book.xlsx.load(bytes);
  assert.equal(book.worksheets.length, 4);
  assert.equal(book.getWorksheet("Dues")!.getCell("C2").value, "'=1+1");
  assert.equal(book.getWorksheet("Dues")!.getCell("G2").value, 9000);
});

test("service worker caches only fixed static assets and never private or API responses", async () => {
  const { readFile } = await import("node:fs/promises");
  const { runInNewContext } = await import("node:vm");
  const handlers: Record<string, (event: any) => void> = {};
  const added: string[] = [];
  const fetched: string[] = [];
  const cache = {
    addAll: async (paths: string[]) => {
      added.push(...paths);
    },
    match: async () => new Response("Offline"),
  };
  let offline = false;
  runInNewContext(await readFile("public/sw.js", "utf8"), {
    self: {
      location: { origin: "https://desk.test" },
      addEventListener: (name: string, fn: (event: any) => void) => {
        handlers[name] = fn;
      },
      skipWaiting() {},
      clients: { claim: async () => {} },
    },
    caches: {
      open: async () => cache,
      keys: async () => [],
      delete: async () => true,
    },
    URL,
    Response,
    fetch: async (request: { url: string }, options: { cache?: string }) => {
      fetched.push(request.url);
      assert.equal(options.cache, "no-store");
      if (offline) throw new Error("offline");
      return new Response("network only");
    },
  });
  let pending: Promise<unknown> | undefined;
  handlers.install({
    waitUntil: (p: Promise<unknown>) => {
      pending = p;
    },
  });
  await pending;
  assert.deepEqual(added, ["/offline.html", "/icon-192.png", "/icon-512.png"]);
  for (const path of [
    "/",
    "/desk",
    "/residents/123",
    "/rent?month=2026-11",
    "/login",
  ]) {
    handlers.fetch({
      request: {
        url: "https://desk.test" + path,
        method: "GET",
        mode: "navigate",
      },
      respondWith: (p: Promise<unknown>) => {
        pending = p;
      },
    });
    assert.equal(await ((await pending) as Response).text(), "network only");
  }
  for (const path of [
    "/api/reports/export",
    "/api/checklist-photos/123",
    "/residents?_rsc=123",
    "/icon-192.png?secret=test",
  ]) {
    handlers.fetch({
      request: { url: "https://desk.test" + path, method: "GET", mode: "cors" },
      respondWith: () => assert.fail("API/RSC/query response must bypass SW"),
    });
  }
  handlers.fetch({
    request: {
      url: "https://desk.test/api/reports/export",
      method: "GET",
      mode: "navigate",
    },
    respondWith: () => assert.fail("API navigation must bypass SW"),
  });
  handlers.fetch({
    request: {
      url: "https://desk.test/desk",
      method: "POST",
      mode: "navigate",
    },
    respondWith: () => assert.fail("mutation must bypass SW"),
  });
  offline = true;
  handlers.fetch({
    request: { url: "https://desk.test/desk", method: "GET", mode: "navigate" },
    respondWith: (p: Promise<unknown>) => {
      pending = p;
    },
  });
  assert.equal(await ((await pending) as Response).text(), "Offline");
  assert.equal(fetched.length, 6);
  assert.equal(added.length, 3);
});

test("payment form validates money, mode, date and retry identity", async () => {
  const { paymentSchema } = await import("../src/lib/finance");
  const base = {
    due_id: "10000000-0000-4000-8000-000000000001",
    request_id: "10000000-0000-4000-8000-000000000002",
    amount: "50.25",
    mode: "cash",
    upi_reference: "",
    payment_date: "2024-02-29",
  };
  assert.equal(paymentSchema.parse(base).upi_reference, null);
  assert.equal(
    paymentSchema.parse({ ...base, mode: "UPI", upi_reference: " abc " })
      .upi_reference,
    "abc",
  );
  for (const change of [
    { amount: 0 },
    { amount: -1 },
    { amount: "1.001" },
    { mode: "card" },
    { upi_reference: "cash-ref" },
    { due_id: "invalid" },
    { request_id: "" },
    { payment_date: "2099-02-01" },
  ])
    assert.equal(
      paymentSchema.safeParse({ ...base, ...change }).success,
      false,
    );
});

test("actual PDF bytes carry billed bed, recording staff and permanent receipt number", async () => {
  const { createReceiptPdf } = await import("../src/lib/receipt-pdf");
  const pdf = await createReceiptPdf({
    pg: "Unistay Boys PG",
    resident: "Demo Resident 01",
    location: "101 / A",
    recordedBy: "Demo Warden",
    number: "UNI-2026-11-0001",
    date: "2026-11-01",
    period: "2026-11",
    amount: 1000,
    mode: "cash",
    reference: null,
    voidReason: null,
  });
  const content = Buffer.from(pdf.output("arraybuffer")).toString("latin1");
  assert.ok(content.startsWith("%PDF-"));
  for (const label of [
    "101 / A",
    "Demo Warden",
    "UNI-2026-11-0001",
    "Unistay Boys PG",
    "Demo Resident 01",
    "INR 1000.00",
    "2026-11-01",
    "cash",
  ])
    assert.ok(content.includes(label), label);
});

test("owner and warden navigation exposes full 12-route parity with exact distinct labels", async () => {
  const {
    STAFF_NAV_ITEMS,
    getNavItemsForRole,
    getNavLabel,
    getRoleLabel,
  } = await import("../src/lib/navigation-config");
  const expected: Array<[string, string, string]> = [
    ["/desk", "Dashboard", "Shift Desk"],
    ["/residents", "Tenant Directory", "Resident List"],
    ["/rooms", "Rooms & Capacity", "Floor & Bed Grid"],
    ["/tenancies", "Occupancy Ledger", "Bed Assignments"],
    ["/vacate", "Vacate Pipeline", "Move-Out Desk"],
    ["/rent", "Billing & Voids", "Collections"],
    ["/notices", "Property Notices", "Announcements"],
    ["/reports", "Financial Reports", "Floor Summary"],
    ["/rules", "House Rules", "PG Guidelines"],
    ["/staff", "Staff Management", "Team Access"],
    ["/settings", "Property Settings", "PG Preferences"],
    ["/account", "Owner Account", "Warden Profile"],
  ];
  assert.equal(STAFF_NAV_ITEMS.length, 12);
  const owner = getNavItemsForRole("admin");
  const warden = getNavItemsForRole("warden");
  assert.deepEqual(
    owner.map((item) => item.href),
    warden.map((item) => item.href),
  );
  assert.deepEqual(
    owner.map((item) => [item.href, item.label]),
    expected.map(([href, adminLabel]) => [href, adminLabel]),
  );
  assert.deepEqual(
    warden.map((item) => [item.href, item.label]),
    expected.map(([href, , wardenLabel]) => [href, wardenLabel]),
  );
  for (const [href, adminLabel, wardenLabel] of expected) {
    assert.notEqual(adminLabel, wardenLabel);
    assert.equal(getNavLabel(href, "admin"), adminLabel);
    assert.equal(getNavLabel(href, "warden"), wardenLabel);
  }
  assert.equal(getRoleLabel("admin"), "Owner");
  assert.equal(getRoleLabel("warden"), "Warden");
});
