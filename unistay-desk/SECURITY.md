# Security — local acceptance, 24 December 2026

Implemented controls below are distinct from real-service verification. The application is not production-ready. Use fictitious records until hosted testing and owner acceptance pass.

## Threat model

| Asset / attacker | Threat | Implemented mitigation |
|---|---|---|
| Resident/guardian details / anonymous visitor | Bulk read, guessed IDs | Explicit grants, RLS, staff checks, UUID validation, safe not-found/error pages |
| Staff accounts / Owner & Warden parity (intentional) | Compromised or departing warden exercises full management powers | Explicit trade-off accepted 24 December 2026: both roles share operational and management access while keeping distinct role labels; AAL2 MFA applies to both roles when enrolled or globally enforced; self-disable and last-enabled lockout guards block accidental total lockout; immediate DB disable blocks live JWTs; payments/voids/dues/rules remain immutable |
| Optional full ID / database or browser compromise | Plaintext disclosure, mismatched identity | Last-four default, AES-256-GCM, server-only key, enabled-staff reveal (when key + toggle enabled), resident-bound authenticated data, atomic summary verification |
| Staff session / stolen password or old JWT | MFA bypass, continued access after disable | Verified factors require AAL2 even in optional mode; enabled profile read on each database request |
| Mutation / external site | CSRF, forged form fields | Exact configured-origin check, Next.js action checks, SameSite cookies, Zod and DB authorization |
| Rendered text / malicious input | XSS | React escaping, no raw HTML rendering, nonce CSP, frame/object restrictions |
| Occupancy / concurrent staff | Double allocation or capacity drift | Room/tenancy locks, exclusion constraints, unique active tenancy |
| Payments / staff mistake or abuse | Edits, duplicates, overpayment | Immutable payments/voids, row locks, retry identifiers, sequential counters and local PDF checks |
| Photos / public or upload bypass | Public files, executable data, metadata leakage | Private buckets; server size/type/pixel limits, EXIF stripping and short-lived authorized signing routes; local authenticated upload and download checked |
| Backup / device loss | Data loss or disclosure | Documented encrypted off-site SQL and separate object backup routine; local restore checked |

One PG intentionally shares residents and full operational/management capabilities among enabled staff (`admin` / Owner and `warden` / Warden). **Security trade-off of Owner/Warden parity:** because both roles share identical database and web/Android permissions, a compromised, negligent, or departing warden can void payments (original receipts stay preserved), generate dues and set rent overrides, manage deposits/deductions/settlements, read monthly financial reports and Excel exports, reveal/save/delete encrypted full IDs (if `store_full_id_numbers` and `ID_ENCRYPTION_KEY` are configured), publish public notices (still gated by privacy confirmation), edit rent rates and settings (including `show_room_availability`), enroll/verify TOTP, and register or disable other staff accounts (never themselves or the last enabled account). To reduce blast radius, enable TOTP MFA for every staff account, turn on `enforce_admin_mfa` (which now enforces AAL2 for both roles), and immediately disable departing staff accounts. Database superusers and service-role credentials are trusted; RLS cannot constrain them. The service role is used for guarded Auth provisioning/banning, validated private uploads/signing and a fixed server-only public-amenity field allowlist. Resident queries use the caller’s RLS-protected session. Demo scripts use privileged local Auth/SQL only after explicit loopback and disposable-data guards; they are not application code.

## Implemented

- [x] RLS on all 24 application tables; explicit grants and transactional RPCs enforcing enabled staff + MFA parity (`20261224235500_owner_warden_parity.sql`).
- [x] Distinct role values (`admin` = Owner, `warden` = Warden) preserved for labeling/audit while sharing identical 12-route permissions; `set_warden_enabled` prevents self-disable and disabling the last enabled staff account.
- [x] Fixed empty search_path and qualified names for definer functions; anonymous vacancy RPCs with configurable room visibility.
- [x] Security-invoker views; restricted public notices omit creator IDs and private rows.
- [x] Server-side identity checks for every action, database role enforcement, Zod input validation.
- [x] HttpOnly cookies; Secure in production; SameSite=Lax; server session refresh; no-store dynamic responses.
- [x] Exact-origin checks; parameterized SDK calls; React output encoding.
- [x] Nonce CSP, HSTS in production, frame denial, nosniff, referrer and permissions headers.
- [x] Password policy; local signup/anonymous sign-in disabled; hosted settings documented.
- [x] Staff TOTP UI (`/account`, `/mfa`); database AAL2 gate for enrolled Owners and Wardens and global `enforce_admin_mfa` enforcement for both roles.
- [x] Disabled staff (Owner or Warden) denied private reads and operations with existing JWT claims. Auth ban is additional defense.
- [x] `GET /api/checklist-photos/[id]` and `GET /api/reports/export` explicitly validate `staff_access_context` (enabled + AAL2 when required) before signing URLs or generating workbooks.
- [x] Best-effort login limit: 10 attempts per email/IP per 10 minutes, bounded in-memory map.
- [x] Minimal ID details; optional AES-256-GCM with random nonce and resident ID as authenticated data.
- [x] Enabling full-ID storage validates a canonical base64 key decoding to exactly 32 bytes.
- [x] Atomic full-ID save locks settings/resident, rechecks expected type/last-four and disallows direct ciphertext insert/update.
- [x] Summary edits blocked while ciphertext exists; ciphertext must be removed before disabling storage.
- [x] Immutable financial foundations, overlap protection, issued-due transfer guards and safe cycle-change refusal.
- [x] Private JPEG/PNG/WebP buckets, 5 MiB limit, no direct staff upload/download policy.
- [x] No committed credentials; environment example; source archive excludes real env and build files.

## Evidence and limits

See [current local evidence](docs/STATUS.md) for the Docker, Chromium, TOTP, RLS, Storage and encrypted recovery checks. The [16 November results](docs/E2E-RESULTS.md) are historical. Run `npm test`, `npm run db:test` and `npm run demo:test` for offline checks. Mutating suites require a separate disposable demo as described in [DEMO.md](docs/DEMO.md). The additional TOTP and photo checks used a temporary harness. Repeat enrollment, account recovery, signed downloads and HTTPS cookie checks on the intended staging host before launch.

Official implementation references: [Supabase MFA](https://supabase.com/docs/guides/auth/auth-mfa), [RLS](https://supabase.com/docs/guides/database/postgres/row-level-security), [server-side auth](https://supabase.com/docs/guides/auth/server-side). Report vulnerabilities privately to the project owner/student maintainer; no public reporting address is configured yet.

## Demo-specific safeguards

The application has no demo login shortcut, fake API, hardcoded staff identity or demo import. `scripts/demo/` and `supabase/demo/` are isolated developer tools. Explicit `DEMO_CONFIRM=local` and a canonical loopback HTTP URL are mandatory; userinfo, alternate IP representations, remote hosts, paths and redirects are rejected. SQL connects only to 127.0.0.1 and does not inherit connection-redirection environment options. Seed requires an empty local database, creates random-password real local Auth users, and sets MFA enforcement false only there. The unexposed `unistay_demo` marker table has RLS enabled and no public/staff privileges.

Credentials print once to an interactive terminal only; do not record or redirect it. Screenshot passwords are hidden prompts and remain in process memory only. Screenshot capture requires the original fake data marker and fixed fake fields, blocks external network destinations, and never writes auth-state files, traces or videos. Cleanup refuses mixed or extended records and does not disable immutable financial triggers. The reset path and its refusals are tested in PGlite, not against real Auth. The prior report covers provisioning/role denial; complete reset and recovery on a fresh disposable stack remain to be checked.

## Public site and offline boundaries

The public page reads availability using a cookie-free anonymous RPC and displays only public notices. It uses a fresh snapshot per request so disabling room visibility takes effect on reload. Staff access remains enforced independently by server role checks and the database. The production service worker caches only `/offline.html` and the two icons. Staff pages, APIs, receipts and live vacancy data require a connection. Files explicitly downloaded by staff remain on their devices and need separate protection.
