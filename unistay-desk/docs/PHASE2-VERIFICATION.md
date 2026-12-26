> Historical checkpoint. The faculty-demo scope and latest verification status are in STATUS.md and DEMO.md. “Implemented” here means code exists, not end-to-end or production acceptance.

# Phase 2 setup and acceptance tests

Verification date: 15 November 2026 (India). Use fictitious residents and dedicated test staff. Phase 3 has not started. This guide distinguishes tests actually run from tests you still need to run.

## 1. Prepare the local project

Install Node.js 22+, npm, Docker Engine/Desktop and PostgreSQL's `psql` client. On Ubuntu, `sudo apt install postgresql-client` installs the latter. Start Docker and confirm `docker info` works; do not make the Docker socket world-writable.

```bash
cd /home/kavin/Documents/ServiceLearning/unistay-desk
npm ci
npm run db:start
```

The first start downloads containers. Studio is normally http://127.0.0.1:54323. If port 3000 already has your app running, stop that terminal before starting another copy.

**Existing Phase 1 local database:** apply only new migrations, preserving data:

```bash
npx --yes supabase@3.1.0 db push --dry-run
npx --yes supabase@3.1.0 db push
```

**Fresh disposable local database:** use `npm run db:reset` to apply all migrations and seed. It deletes local data. Do not reset an existing database with records you need. These commands target local Supabase under pinned CLI v3. Do not add `--remote`. Never run SQL test fixtures on production.

Confirm exactly 48 rooms and zero beds in a fresh database. Expect seven amenity rows, ₹12,000/₹9,000 sharing rates, due day 5, calendar month, proration off, next-period transfer behavior and full-ID storage off.

## 2. Configure the environment

Copy `.env.example` to `.env.local` only if `.env.local` does not already exist. Edit it in your editor. Run `npx --yes supabase@3.1.0 status` privately to obtain the local project URL and API keys; do not post the output.

- `NEXT_PUBLIC_SUPABASE_URL=http://127.0.0.1:54321`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`: local publishable key, or local legacy anon key.
- `SUPABASE_SERVICE_ROLE_KEY`: local server-only service-role key, needed for staff provisioning/banning. Never use a NEXT_PUBLIC prefix.
- `NEXT_PUBLIC_SITE_URL=http://localhost:3000`: use this exact origin in the browser. Switching between localhost and 127.0.0.1 causes the origin check to reject mutations.
- Leave `ID_ENCRYPTION_KEY` and WhatsApp number blank initially.

The checked-in config disables public signup and anonymous sign-ins, uses a 12-character mixed-case/digit/symbol password policy, refresh-token rotation, 15-minute JWTs and TOTP. For a hosted project these are separate dashboard setup steps: explicitly disable **Allow new users to sign up** and **Anonymous sign-ins**, retain email/password and enable Auth TOTP. Local config does not update hosted settings.

## 3. Bootstrap the first admin

1. In local Studio, open Authentication → Users → Add user.
2. Create a dedicated test owner with a strong password; mark the email confirmed using the administrative flow. Do not temporarily enable public signup.
3. Open `scripts/bootstrap-admin.sql`. Replace `REPLACE_WITH_OWNER_EMAIL` and the display name with this user's details. Run the complete script in Studio SQL Editor. It refuses to create another admin once one exists.
4. Do not put passwords into SQL, source files or chat. If an admin was already bootstrapped in Phase 1, keep that account and skip this step.

```bash
npm run dev
```

Open http://localhost:3000/login. Without keys the page shows setup guidance, not a login form. Restart after environment changes.

## 4. Basic staff workflow

1. Sign in as admin. In Staff, create a dedicated test warden. Share initial credentials privately; change the password from Account.
2. In Rooms, configure room 101 with two beds and room 102 with three beds, each with a unique cupboard within its room. Verify sharing is derived, not independently editable.
3. Add two fictitious residents with guardian contacts and ID type + exactly four final characters. Verify full numbers are rejected from the summary field and there is no resident photo.
4. Allocate the first resident to room 101. The other bed stays vacant. Attempt to allocate another resident to the occupied bed: it must fail.
5. Transfer the first resident to room 102. Verify one current bed, prior allocation retained, occupancy unchanged and next-period ₹9,000 rate shown. Repeat a same-day transfer: history remains; no double occupancy.
6. Try changing an occupied room's bed count: reject. Editing cupboard numbers remains possible. Before allocation to another sharing count, configure that sharing's rate in Settings.
7. Record a future vacate date. Verify `notice_period`; passing that date must not automatically vacate the bed. Cancel notice, record it again, then explicitly confirm physical checkout. Verify vacant bed, moved-out resident and closed history.
8. For an admin override tenancy, transfer it and verify its override survives.
9. Use two browsers to transfer different residents into the same vacant bed concurrently. Exactly one may succeed; neither tenancy may end with overlapping allocations. This multi-connection test is **not yet run**.

## 5. Authorization, disabled accounts and anonymous reads

- In the warden browser, open `/settings` and `/staff` directly: access must be denied/redirected. Admin-only controls must be absent. Tampering with posted override fields must still be denied. The SQL suite exercises direct settings/rate/deposit/staff writes and admin RPC denial.
- Keep a warden browser open. Disable that warden from the admin Staff page. Its next private-data request or mutation must fail without waiting for JWT expiry. Previously downloaded data cannot be recalled. Verify new Auth sign-in is banned; check any Auth synchronization error shown by the UI.
- Test direct HTTP access using the interactive script below. It is fixed to local Supabase; credentials are hidden and tokens/rows are not printed. It calls a nonexistent-target admin operation only to check authorization, so it cannot disable a real account. Choose `warden`, create one fictitious resident first, and disable the dedicated warden in the admin browser when prompted. It reuses the original token without refreshing it.

```bash
python3 scripts/check-local-access.py
```

Expected PASS checks: anonymous cannot read residents/ID ciphertext; aggregate vacancies work; enabled warden can read but cannot invoke admin RPC; old token loses resident access after disable. Re-enable the test warden manually afterward. This real-service script was provided but **not run** in the agent environment.

For private files, upload one harmless dummy JPEG through local Studio's administrator Storage UI into `checklist-photos`. Confirm its bucket is private. A direct object URL without a token must return denial, never image bytes. Repeat with a warden token using an HTTP client: direct object access is intentionally denied in Phase 2. Existing-object testing matters; a nonexistent-file 404 alone proves nothing. Staff upload/signing routes were not implemented at this historical checkpoint; they now exist as retained Phase 3 code, with real Storage tests still pending.

## 6. Admin TOTP

1. Leave global enforcement off. In admin Account, enroll an authenticator, scan its QR privately, and verify the six-digit code. Do not capture/share the QR or secret.
2. Sign out/in: password alone must route to `/mfa`; enter the valid code to reach staff pages. Wrong codes must fail.
3. Run `python3 scripts/check-local-access.py` using `admin-aal1`. It signs in using password only and must receive no resident data and an authorization denial for the admin RPC, even though global enforcement is off. A verified enrolled factor is enough to require AAL2.
4. While verified, enable the required-MFA setting. Re-test sign-in; removal should be refused until enforcement is turned off with an AAL2 session.
5. Turn enforcement off, remove the factor from an AAL2 session, then sign in again to check optional mode. Global enforcement cannot be enabled from an unverified session.

Recovery: keep the Supabase project owner account and authenticator backup under owner control. If the app authenticator is lost, a verified project administrator must recover/remove the affected Auth factor using current Supabase administrative procedures and review the enforcement setting. This is an out-of-band administrator operation, not an anonymous application endpoint. No app recovery-code feature is promised. Verify token/factor revocation on real Supabase before launch.

## 7. Optional full-ID storage

Keep it off unless needed. The default is sufficient for normal Phase 2 testing.

To test optional storage, create a key once in a private, ignored folder; do not overwrite an existing key:

```bash
umask 077
mkdir -p backups/keys
(set -C; openssl rand -base64 32 > backups/keys/id-v1.key)
```

Copy its single base64 line into `ID_ENCRYPTION_KEY` privately in your editor, restart the app, and back up the key separately from database exports. Never commit or paste the key into chat. Do not replace it while any ciphertext exists; key rotation is not implemented.

- With a missing, malformed, 31-byte or 33-byte key, enabling full-ID storage must show a validation error and leave the toggle unchanged. The unit tests cover this decoder path.
- With a valid key, enable storage. Save a fictitious full ID whose last four match the summary. Inspect the table in Studio: ciphertext only.
- Admin reveal must work and hide after 30 seconds. Warden must neither reveal nor read the ciphertext through the API.
- Edit the summary in another browser before submitting an already-open full-ID form: save must reject the stale summary. After ciphertext is saved, summary edits must reject until the admin removes it.
- Remove stored ciphertext explicitly before turning storage off. Hiding a reveal is not a guarantee of erasure from browser memory.

For a real locking test, use two local `psql` connections with a fictitious resident and enabled storage. In connection A, begin a transaction, set role `authenticated` and request claims for your test admin (AAL2 if enrolled), and call `save_resident_identity` with the current summary and dummy ciphertext of at least 40 characters. Leave it uncommitted. In B, begin an authenticated warden transaction and update that resident's last four: it must wait. Commit A; B must fail with SQLSTATE 23514. Roll back B. Reverse the order: hold B's summary update, start A's save with the old summary, commit B; A must reject the stale summary. Use only disposable records and delete the dummy ciphertext as admin afterward. This two-connection test has not been executed here; automated tests cover both stale-data orderings sequentially.

## 8. Errors and headers

While authenticated, request `/residents/not-a-uuid`, a valid UUID absent from the database, and `/rooms/999`. Expect the safe not-found screen with no SQL/stack/record details. Check the HTTP status in DevTools on a full-page request; it should be 404. This authenticated check remains pending. Unknown top-level routes were checked and returned 404. Without configuration, protected routes redirect to setup instead.

Stop the dev server, then `npm run build` and `npm start` for a production-build check. Confirm CSP nonce, no unsafe-eval, frame denial, nosniff, referrer policy, HSTS and no-store HTML. Real authentication testing with production Secure cookies needs HTTPS; do not disable cookie security to make plain-HTTP hosting work.

In-memory login throttling is best effort, not a distributed lockout. It limits 10 attempts per email/IP in 10 minutes per process, resets on restart, and is bypassed by direct Auth API use. Supabase Auth rate limits remain necessary; confirm abuse behavior against the real local service without load-testing a provider.

## 9. Recorded verification and acceptance gate

| Checked (what was run and the result) | Not checked yet |
|---|---|
| `npm test`: 13 passing unit tests | Actual login, refresh, logout, password change and Auth ban |
| `npm run db:test`: 154 passing PostgreSQL assertions, seed twice | Local Docker Supabase, PostgREST JWT and Storage services |
| `npm run typecheck`: passed | Authenticated route 404s and full staff browser workflows |
| `npm run build`: passed, webpack | Real TOTP enrollment/challenge/revocation |
| Browser login/setup at 1365×900 and 390×844; no observed warnings/errors | Authenticated mobile/desktop usability |
| Production HTTP: login/setup 200; protected unconfigured routes 307; unknown route 404; no-store/security headers | Multi-connection allocation/payment/identity races; production HTTPS sessions |
| SQL tests: disabled claims, MFA AAL1 denial, stale ID summary, issued-dues protection | Backup restore drill, hosted advisors, deployment |

```bash
npm test
npm run db:test
npm run typecheck
npm run build
# Only with Docker + psql and disposable local data:
npm run db:test:local
```

Before approving Phase 3: finish the local Auth/role/MFA and resident/bed/vacate checks above, report any mismatch, and retain the default minimal ID policy. Configure beds for every room before eventual launch. Upload sanitization, PDF/payment UI, reports, public landing, PWA and dark mode remain later phases.
