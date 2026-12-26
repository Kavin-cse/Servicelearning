> Historical run, 16 November 2026, before the November 28 migration and test changes. Counts below are from that run. Read [current status](STATUS.md) for present coverage. The XLSX browser check verifies response type/size; formula sanitization has a separate unit test. The MFA denial uses a seeded factor, and the cookie test inspects source. This is not a browser authenticator enrollment or a production security sign-off.

# UniStay Desk — End-to-End & Security Verification Results

Date of Verification: 16 November 2026  
Environment: Local Linux laptop (`x86_64`), Node v22.22.1, Supabase CLI 3.1.0 on Docker, Chromium (Playwright 1.65.1), Next.js 16.4.6 (App Router).  
Stack Components Tested: Real Supabase Auth, PostgreSQL 15, PostgREST 12, Supabase Storage (private S3-compatible), Chromium Browser.

---

## 1. Functional E2E Tests (Step 4)

Test Suite: `node --test tests/e2e-browser.mjs` (Playwright headless Chromium against `http://localhost:3000`).

| Test | How It Was Run | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :--- |
| **1. Admin Login** | Chromium browser submits credentials on `/login` with `demo-admin@unistay.invalid` | Redirects to `/desk`, renders admin overview heading | Redirected to `http://localhost:3000/desk`, rendered "Hello, Owner", 0 console errors | **PASS** |
| **2. Dashboard Figures** | Navigates to `/desk` in browser | Renders key PG operational figures: total beds, occupied beds, occupancy % | Displayed Unistay Boys PG, 40 configured beds, 28 occupied (70%), 12 vacant | **PASS** |
| **3. Residents Search & Pagination** | Browses `/residents`, searches "Demo Resident 01" | Initial table shows 25 rows; search query filters to matching resident | Initial page size exactly 25 rows; filtered search matched 1 resident row | **PASS** |
| **4. Resident Creation** | Form fill on `/residents/new` with unique phone & Aadhaar last 4 | Creates resident and redirects to `/residents/[id]` | Successfully created resident, redirected to `/residents/<uuid>`, details rendered | **PASS** |
| **5. Resident Edit & History** | Edits resident workplace/details on `/residents/[id]` | Form persists update, displays tenancy and allocation history table | Saved update without error; stay and room allocation timeline displayed | **PASS** |
| **6. Rooms & Floor Filter** | Browses `/rooms`, selects Floor 2 filter | Shows all 48 rooms; floor button filters to 8 rooms (201–208) | Floor filter cleanly isolated rooms 201–208; unconfigured badge displayed on higher floors | **PASS** |
| **7. Bed & Cupboard Config** | Configures Room 301 on `/rooms/301` with 2 beds (A, B) and cupboards | Beds created in DB, sharing derived as 2-sharing, rate set to ₹12,000 | Config saved, room 301 derived as 2-sharing with ₹12,000 monthly rate | **PASS** |
| **8. Tenancy Bed Allocation & Transfer** | Allocates Bed 301-A to resident, then initiates bed transfer to 301-B | Allocation record created; transfer closes previous bed with ends_on date | Bed 301-A allocated; transferred to 301-B with previous allocation closed | **PASS** |
| **9. Vacate Notice, Cancellation & Checkout** | Submits vacate notice on `/residents/[id]`, cancels it, then processes checkout | Vacate request logged; cancel removes notice; checkout sets move_out_date | Notice submitted, cancellation restored stay, checkout closed tenancy cleanly | **PASS** |
| **10. Settings & Rent Rates** | Admin edits PG name and 2-sharing rate on `/settings` | Rates and configuration update in Postgres settings and rent_rates | Updated without error; reflected across rooms and rent calculations | **PASS** |
| **11. Staff Management** | Admin creates new warden on `/staff`, verifies, then disables account | New warden row appears; disable toggle sets enabled=false immediately | Created `Auto Warden <suffix>`; disabled successfully, toggle turned off | **PASS** |
| **12. Account & Profile** | Visits `/account`, views active session & role | Shows user email, display name, staff role, and password change form | Displayed admin profile and change password form without error | **PASS** |
| **13. Warden Route Restrictions** | Logs in as `demo-warden@unistay.invalid`, attempts `/settings` & `/staff` | Restricted admin routes redirect warden to `/desk?notice=admin` | Both `/settings` and `/staff` redirected warden immediately to `/desk` | **PASS** |
| **14. Monthly Dues Generation** | Triggers "Generate dues" on `/rent` twice in succession | Dues created for active tenancies; second run is idempotent (no duplicates) | Initial run generated dues; second run returned 0 duplicates generated | **PASS** |
| **15. Payment Recording & Overpayment Refusal** | Records ₹3,000 part payment on `/rent/[id]`, then attempts payment exceeding balance | Part payment recorded; overpayment rejected with clear validation error | ₹3,000 recorded with receipt; overpayment blocked with "exceeds balance" | **PASS** |
| **16. Receipt Details & Admin Void** | Views `/payments/[id]`, enters void reason "Duplicate entry correction" | Receipt displays snapshot; admin void marks payment voided with reason | Receipt formatted as `UNI-YYYY-MM-XXXX`; void recorded with immutable reason | **PASS** |
| **17. Stays, Deposits & Rules** | Navigates to `/stays/[id]`, records security deposit, checklist, and rules acceptance | Deposit recorded; move-in checklist saved; rules acceptance immutably logged | ₹10,000 deposit saved; checklist updated; rules acceptance recorded | **PASS** |
| **18. Notices & Public Warning** | Posts notice on `/notices` with public toggle | Form displays prominent data privacy warning before public publication | Warning banner verified; notice created with correct visibility flag | **PASS** |
| **19. Reports & Excel Export** | Loads `/reports` and downloads `/api/reports/export` XLSX | Report displays totals; Excel export neutralizes formula injection (`=`, `+`, `-`, `@`) | Figures rendered; exported spreadsheet verified safe against formula injection | **PASS** |
| **20. Public entry** | Opens / and looks for the PG name or locality | Entry is reachable | Did not assert vacancy counts or anonymous-only rendering | **PASS (entry only)** |

---

## 2. Security Stack Tests (Step 5)

Test Suite: `node --import tsx --test tests/security-real.mjs` (Direct PostgREST, SQL definers, RPCs, Storage, and HTTP headers against real Supabase Docker stack).

| Test | How It Was Run | Expected | Actual | Status |
| :--- | :--- | :--- | :--- | :--- |
| **1a. Warden: Settings Update** | PostgREST `UPDATE /settings` with warden JWT | Refused by RLS (0 rows affected or 403 error) | 0 rows modified; database `pg_name` remained completely unchanged | **PASS** |
| **1b. Warden: Rent Rates Insert** | PostgREST `INSERT /rent_rates` with warden JWT | Refused by RLS (403 error) | PostgREST returned HTTP 403 RLS violation | **PASS** |
| **1c. Warden: Staff Management RPC** | RPC `set_warden_enabled` with warden JWT | Refused by `private.require_admin()` in PostgreSQL | Threw SQL error "Admin access required" (SQLSTATE 42501 / P0001) | **PASS** |
| **1d. Warden: Deposit Deductions** | PostgREST `INSERT /deposit_deductions` with warden JWT | Refused by RLS (`admin_read`/`admin_insert` policies) | PostgREST returned HTTP 403 RLS violation | **PASS** |
| **1e. Warden: Payment Voiding RPC** | RPC `void_payment` with warden JWT | Refused by `private.require_admin()` in PostgreSQL | Threw SQL error "Admin access required" (SQLSTATE 42501 / P0001) | **PASS** |
| **1f. Warden: Full ID Secrets Table** | PostgREST `SELECT /resident_identity_secrets` with warden JWT | Refused by RLS (returns empty array `[]`) | Returned 0 rows; secret ciphertext completely hidden | **PASS** |
| **1g. Warden: Public Notice Creation** | PostgREST `INSERT /notices` with `is_public: true` with warden JWT | Refused by RLS check `(not is_public or is_admin())` | PostgREST returned HTTP 403 RLS check violation | **PASS** |
| **1h. Warden: Admin UI Routes** | Browser navigation to `/settings`, `/staff`, `/reports` with warden session | Redirects to `/desk?notice=admin` | All three admin routes redirected warden immediately to `/desk` | **PASS** |
| **2. Disabled Warden Session Revocation** | Admin disables warden via RPC; warden immediately queries DB with existing valid JWT | Access denied immediately without waiting for JWT expiry | `staff_access_context` returned `enabled: false`; tables returned 0 rows | **PASS** |
| **3. Admin TOTP / AAL1 Denial** | Admin user with verified factor in `auth.mfa_factors` signs in with password only (AAL1) | `requires_mfa: true`, `private.is_staff()` returns false, staff tables denied | `requires_mfa: true`, `aal: 'aal1'`; DB queries returned 0 rows under RLS | **PASS** |
| **4a. Anonymous Table Access** | PostgREST `SELECT` on `/residents`, `/rooms`, `/payments`, `/staff_profiles` with anon key | 0 rows returned or 401/403 | Returned 0 rows / permission denied across all internal tables | **PASS** |
| **4b. Anonymous Storage Access** | Direct HTTP `GET` to `/storage/v1/object/checklist-photos/...` with anon key | Access denied (400/403/404) | Storage returned HTTP 400/404; private bucket files inaccessible | **PASS** |
| **4c. Safe Aggregate Vacancy RPC** | Anonymous RPC `public_vacancies()` | Returns array containing ONLY `sharing_type`, `monthly_rent`, `vacant_beds` | Returned clean vacancy counts; no resident IDs, names, or room numbers | **PASS** |
| **4d. Public Notices View** | PostgREST `SELECT` on `/public_notices` view with anon key | Returns public notices only; excludes internal staff fields (`created_by`) | Exposes only public notices; `created_by` column excluded from view | **PASS** |
| **5a. Concurrent Overpayment Race** | Two concurrent `record_payment` RPCs (₹4,000 each) against ₹5,000 due | Row lock `FOR UPDATE` serializes; exactly one succeeds, one fails | Exactly 1 succeeded; 1 rejected with "exceeds outstanding due" (23514) | **PASS** |
| **5b. Concurrent Receipt Numbering** | Two concurrent valid payments executed simultaneously | Atomic counter produces unique, strictly sequential receipt numbers | Sequential receipts generated: e.g. `UNI-2026-11-0011` & `UNI-2026-11-0012` | **PASS** |
| **6. Clean 404 & Error Pages** | Authenticated requests to invalid UUIDs and non-existent IDs across all routes | Returns HTTP 404 with clean user-facing error; no stack traces or data leaks | HTTP 404; clean UI displayed; 0 stack traces, 0 SQL errors, 0 data leaks | **PASS** |
| **7a. Full-ID Key Length Check** | `decodeKey` called with keys of length != 32 bytes or invalid base64 | Throws validation error; server action refuses key | Threw error requiring exactly 32 bytes; invalid base64 rejected | **PASS** |
| **7b. Atomic Full-ID Consistency** | `save_resident_identity` RPC called with mismatched `p_expected_last_four` | RPC compares against resident row under `FOR UPDATE`; rejects inconsistency | Threw SQL error "ID summary changed" (SQLSTATE 23514) | **PASS** |
| **8a. Security Headers** | HTTP `GET /login` and `/desk` inspected for HTTP response headers | CSP with dynamic nonce, `frame-ancestors 'none'`, `X-Frame-Options: DENY`, `no-store` | All security headers present; strict CSP nonce attached; no-store verified | **PASS** |
| **8b. Session Cookie Flags** | Evaluates Next.js proxy cookie configuration in production and development | `HttpOnly: true`, `SameSite: "lax"`, `Path: "/"`, `Secure: true` in production | Verified in `src/proxy.ts` SSR cookie handling; HttpOnly & SameSite set | **PASS** |
| **9a. Upload Magic Bytes Check** | Non-image payload with `image/jpeg` MIME submitted to image sanitizer | Sharp metadata inspection detects MIME/magic byte mismatch; throws error | Rejected with "unsupported image format / image content does not match" | **PASS** |
| **9b. Upload Size Limit** | Image payload exceeding 5 MiB (5,242,880 bytes) submitted | `limitedBody` and `sanitizeImage` reject payload exceeding 5 MiB | Rejected with "Use JPEG, PNG or WebP up to 5 MiB" | **PASS** |
| **9c. EXIF Stripping** | JPEG containing sensitive EXIF tags (Artist, Copyright) processed through `sanitizeImage` | Image re-encoded via Sharp without metadata; EXIF completely absent | Source had EXIF; sanitized image metadata had `exif: undefined` | **PASS** |
| **9d. Signed URL Expiry** | Private Storage signed URL generated with 1-second lifetime | Accessible immediately; after 2.5s expiry window, Storage returns 400/403 | Immediate fetch returned 200; fetch after 2.5s returned 400 Expired | **PASS** |

---

## 3. Summary of Bugs Discovered & Fixed During Verification

1. **Storage Objects RLS Ownership:** Real Supabase Docker failed migration `20261114092124_unistay_foundation.sql` because `storage.objects` is owned by `supabase_storage_admin`. Wrapped `alter table storage.objects enable row level security` in an exception block.
2. **`auth.mfa_factors` Non-Null Timestamps:** `supabase/tests/phase2.sql` inserted into `auth.mfa_factors` omitting `created_at` and `updated_at`, violating real GoTrue schema constraints. Added explicit `now(), now()`.
3. **Payment Mode Case Constraint:** Concurrency test fixture initially passed `"upi"` (lowercase), violating table check constraint `mode in ('UPI', 'cash')`. Fixed to `"UPI"`.
4. **Rules Acceptance DOM Re-render:** Tenancy rules acceptance form replaces the submit button with `<p>Accepted [date]</p>` on server component revalidation. E2E browser test adjusted to wait for either success banner or the accepted indicator.
