# Deployment and backups — owner launch guide

Use [the owner guide](docs/OWNER-HANDOVER.md) for sign-off and [the demo guide](docs/DEMO.md) for the fictional rehearsal. Local checks passed. Hosting, deployment approval and hosted acceptance remain open. Never load demo SQL into an owner project.

## Hosting eligibility comes first

Vercel Hobby is restricted to personal/non-commercial use. An accommodation business website that advertises rent and operates the PG is not assured eligible merely because the student developer is unpaid. Keep development local; resolve a compliant zero-cost hosting option or obtain explicit eligibility confirmation before production. No paid plan, upgrade, domain, SMTP service, or API has been enabled.

[Render Free](https://render.com/docs/free) also advises against production use. A practical option to evaluate is an owner-managed Node.js 22 server with HTTPS if the owner already has suitable infrastructure and support. No eligible zero-cost production host has been confirmed.

References reviewed 24 December 2026:
- https://vercel.com/legal/terms
- https://vercel.com/pricing
- https://vercel.com/docs/plans/hobby

## Local Supabase setup

1. Install Node.js 22+, npm, Docker and the PostgreSQL client.
2. Start Docker and check `docker info` in your own terminal.
3. In the project folder run:

```bash
npm ci
npx --yes supabase@3.1.0 --version
npm run db:start
npx --yes supabase@3.1.0 db push --dry-run
npx --yes supabase@3.1.0 db push
```

The first start downloads container images and may take several minutes. Fresh projects use the configured base seed. Existing databases use the pending-migration commands above. Preserve existing volumes. Run `npm run db:test:local` only against disposable local data. Open http://127.0.0.1:54323 for local Studio.

4. The bundled `supabase/config.toml` disables public and anonymous signup, requires a 12-character password with lower/upper/digit/symbol, enables refresh-token rotation, shortens JWTs to 15 minutes and enables TOTP enrollment/verification. It configures local Auth rate limits. These local settings do **not** automatically change an existing hosted project's Auth configuration.
5. After local tests, `npm run db:types` generates native Supabase TypeScript types. It requires the local stack. The shared domain types already exist.

## Create the first admin once

1. Open local Studio (or the intended hosted project's dashboard during deployment).
2. In **Authentication → Users → Add user**, create the owner's email/password account. Use a strong unique password; confirm the email through the admin flow. No public sign-up page is needed and no public sign-up setting should be temporarily enabled.
3. Open `scripts/bootstrap-admin.sql` and replace `REPLACE_WITH_OWNER_EMAIL` and the display name. Run the whole script in the SQL Editor as the database administrator. It looks up the existing Auth user and refuses if an admin already exists.
4. Do not commit the owner's credentials. Share the initial password privately and have the owner change it.
5. The implemented Staff page uses the server-only Auth Admin API, followed by `register_warden` **under the admin's user session**. If profile creation fails, the Auth account has no staff access; the server must clean up/retry safely. Disabling first changes the database profile, then requests an Auth ban. The local test confirmed denial using an existing session. Repeat on the hosted project. Database denial is immediate even before token expiry.

## Run the staff application

Follow [docs/PHASE2-VERIFICATION.md](docs/PHASE2-VERIFICATION.md) for the complete beginner walkthrough. Preserve an existing `.env.local`; otherwise copy `.env.example` and fill local credentials from `npx --yes supabase@3.1.0 status`. Never share that output.

| Variable | Use |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Local URL, normally `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Public/publishable project key; local legacy anon key is also accepted |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only Auth admin access for creating/banning wardens |
| `NEXT_PUBLIC_SITE_URL` | Exact browser origin, `http://localhost:3000` for development |
| `ID_ENCRYPTION_KEY` | Optional canonical base64 of 32 random bytes; leave blank by default |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Approved public WhatsApp number, country code and digits only. Leave blank to show location guidance instead |

```bash
npm run dev
```

Open http://localhost:3000/login. Restart the server after environment changes. For a production-build check, stop the development server, run `npm run build`, then `npm start`. Real deployment requires HTTPS; production cookies are Secure. Do not test real login over plain HTTP production hosting.

Configure rooms in the Rooms screen, create residents, then allocate beds. Only rates for 2/3-sharing are seeded; add other sharing rates in Settings first. The optional full-ID key stays outside the database and must be backed up separately. Do not regenerate it while ciphertext exists. Full-ID storage should remain disabled unless needed.

## Hosted Supabase setup, when ready

1. Create a **Free** Supabase project in the owner's account. Verify plan, region and free-project allowance before creation. Use no paid add-ons.
2. In Authentication settings, explicitly switch **Allow new users to sign up OFF** and **Anonymous sign-ins OFF**. Keep email/password sign-in enabled. Disable unused sign-in providers.
3. Match password strength, token rotation and redirect allowlist settings to local configuration. Use exact production callback URLs; no wildcard production redirects. Review built-in Auth rate limits. Free-tier email delivery is constrained; staff creation uses the Admin API so onboarding does not depend on invitation delivery.
4. Enable **Authenticator app / TOTP** under Auth MFA. TOTP enrollment can remain optional, but once an admin has a verified factor, AAL2 is required by the app and database even while the global setting is off. The `settings.enforce_admin_mfa` setting additionally requires enrollment for all admin sessions. Enabling enforcement itself requires an AAL2 session. Keep dashboard account recovery under the owner's control.
5. Expose only `public` through the Data API. Never expose `private`. Use the supplied explicit grants; do not add broad anon/authenticated grants to make an error disappear.
6. For a new database, apply all files in `supabase/migrations` in filename order, then `supabase/seed.sql`. For an existing database, apply only pending migrations after backing up and checking migration history; never replay the foundation or reset it. For a new project, SQL Editor execution is a straightforward option. Never apply `scripts/test-platform.sql` to Supabase. Never run test fixtures on production.
7. In Storage confirm `checklist-photos` and `id-proofs` are private and restrict files to JPEG, PNG and WebP, maximum 5 MiB. No broad object access policies should exist. Keep direct object access blocked. Repeat the local upload, anonymous denial, EXIF and expiry checks against staging.
8. Run the one-time admin step. Do not seed demo residents or passwords into production.
9. Create `.env.local` from `.env.example` for the app. Copy project URL and publishable key into public variables. Keep the service-role and optional encryption keys server-only. No database password is required by the browser.

## Release procedure after approval

Use the approved host's private build environment. Set the final public origin and Supabase variables before building. Keep service credentials and the optional encryption key in its secret store. Leave `UNISTAY_ENABLE_DEV_TOUR` unset. Run `npm ci`, `npm test`, `npm run db:test`, `npm run typecheck` and `npm run build`. Use `npm start` behind an HTTPS reverse proxy on the same machine. That script binds to loopback. A managed container requiring another bind address needs its own start command and host-assigned port. Forward the original host and scheme. Disable proxy caching of HTML, APIs and signed redirects.

On staging, verify `/`, `/login`, anonymous redirects from `/desk`, a 404 for `/dev/tour`, MFA and the owner rehearsal. Check `/manifest.webmanifest`, `/sw.js`, installation on an actual device, offline fallback and Cache Storage. Test private downloads and the report export. Keep the prior build available. If checks fail, stop writes and roll back to a schema-compatible build. Rehearse any database recovery separately before switching traffic.

## What Supabase Free includes for backups

Supabase's published daily backup entitlement is for Pro/Team/Enterprise, not Free. Free projects are advised to export with the CLI and maintain off-site copies. Do **not** rely on an included recoverable daily backup or point-in-time recovery for this application. Database backups contain Storage metadata, not the image files themselves.

The [published Free limits](https://supabase.com/pricing) reviewed on 24 December 2026 include a 500 MB database, 1 GB file storage and 5 GB egress. Inactive projects can pause after one week. Check usage, availability requirements and current allowances before launch.

Official references:
- https://supabase.com/docs/guides/platform/backups
- https://supabase.com/docs/guides/platform/migrating-within-supabase/backup-restore
- https://supabase.com/pricing

## Monthly export and backup routine

At the end of every month, and before a schema change:

1. **Admin Excel export:** export the selected month's dues, payments and voids. Preserve payment/receipt identifiers and void reasons. Do not export full ID numbers. Compare totals with the owner report and save the `.xlsx` in an encrypted owner-controlled folder. Treat Excel export as a report, not a complete database backup.
2. **Pause staff writes briefly:** pick a quiet period and ensure no payment entry or uploads occur while the dump is taken. This keeps separately exported database/storage content consistent.
3. **Database dump:** use the exact project reference, verify the linked target, and use the pinned CLI below. Login stores credentials outside the source tree; never paste keys or passwords into documentation or Git. Let the CLI prompt for credentials when necessary.

```bash
npx --yes supabase@3.1.0 login
npx --yes supabase@3.1.0 link --project-ref YOUR_PROJECT_REF
```

Create a dated private directory and run the read-only dumps:

```bash
umask 077
backup_dir="backups/$(date +%F-%H%M%S)"
mkdir -p "$backup_dir"
npx --yes supabase@3.1.0 db dump --remote --role-only --file "$backup_dir/roles.sql"
npx --yes supabase@3.1.0 db dump --remote --file "$backup_dir/schema.sql"
npx --yes supabase@3.1.0 db dump --remote --data-only --use-copy \
  --exclude storage.buckets_vectors --exclude storage.vector_indexes \
  --file "$backup_dir/data.sql"
```

`--remote` is intentional: CLI v3 otherwise targets local Supabase. A database password is a secret; do not put it in a command argument or shell history. The CLI's default dump filters platform internals; follow its current backup guide for special Auth/Storage customizations and migration history. Keep the project's migration files with the backup. Verify the dump includes the application's data, `auth.users`/identities needed for staff mapping, both bucket metadata rows and receipt counters. If any expected section is missing, do not label it a complete backup; explicitly export the missing managed data according to the official guide.

4. **Files:** download the private buckets' actual objects through the owner/admin dashboard or a controlled Storage export. Preserve exact object paths. Never make buckets public to download them. Keep a manifest of object paths and sizes. The upload UI’s signed URLs are temporary access links, not backups.
5. **Encrypt and copy off-device:** combine the SQL dumps, storage files, project migrations and export in an encrypted archive (for example GnuPG symmetric encryption or an encrypted backup drive). Store a second encrypted copy on a different device/location controlled by the owner. Keep the optional ID encryption key backed up **separately**, with an owner-held recovery copy. Exclude service-role keys/passwords from source archives.
6. **Verify:** check the files are nonempty, record SHA-256 checksums and try opening the encrypted archive. Retain a practical rolling history (for example the last three monthly snapshots), and remove old copies securely according to the owner's retention policy.
7. **Restore drill:** before launch and after significant schema changes, use a disposable local Supabase instance or a spare free project. Follow the official restore guide; restore roles/schema/data in the documented order, restore object bytes and private bucket settings, then verify staff mappings, room/bed counts, payment totals, voids and receipt counters. Keep restored environments isolated from real users. Never test a restore over production. Embedded tests are not evidence of a successful backup restore.

For more frequent protection, take a dump after significant data entry; a monthly-only routine can lose up to a month's changes. Do not use a paid backup feature by accident.

## Private object export and local recovery rehearsal

Pause writes throughout the SQL and object exports. On a trusted workstation, load the intended project URL and service-role key from the owner secret store into the environment. Verify the target privately. The script does not load `.env.local` automatically. Use a new directory on an encrypted volume. The files inside are plaintext until encrypted.

```bash
node scripts/private-objects.mjs export "$backup_dir/objects"
node scripts/private-objects.mjs verify "$backup_dir/objects"
```

The script checks both private buckets, lists nested folders, saves numbered files and records path, MIME, size and SHA-256 in a manifest. It supports the application's JPEG, PNG and WebP files and simple alphanumeric paths with dots, underscores and hyphens. A missing manifest, unsupported path or checksum failure means the export is incomplete. Compare counts and paths with Storage. Include this entire directory in the encrypted backup and verify the decrypted copy.

For a local drill only, switch both environment variables to the **isolated target**. Use empty private buckets with no pre-existing object metadata. Do not import Storage object rows before API uploads. Restore application rows and Auth mappings into the isolated environment under the applicable Supabase restore procedure.

```bash
DEMO_CONFIRM=local RESTORE_EMPTY_BUCKETS=yes node scripts/private-objects.mjs restore-local "$backup_dir/objects"
```

Restore rejects non-loopback origins and occupied buckets. It uploads without overwrite and checks downloaded hashes. A failure can leave a partial target. Inspect it before starting a new drill. Test the restored application by opening a checklist and viewing the matching private image. The [local drill](docs/STATUS.md) used separate SQL and object targets. Repeat the integrated restore with the owner's backup and recovery credentials before launch.

## Scheduling dues

The idempotent admin generator is available in Rent & dues, along with `supabase/optional/enable-dues-cron.sql`. No Cron job has been installed or tested. It is outside the faculty presentation scope. Future operations can use the admin “Generate dues” action and repeat it for missed months. Default non-prorated billing is in advance; enabled proration bills only completed periods in arrears. A paused project cannot execute scheduled work. Confirm Cron availability/quotas again before enabling the optional SQL; no scheduler entitlement is promised here.

## Launch checklist (maintained through Phase 6)

- [ ] Resolve compliant zero-cost production hosting; do not assume Vercel Hobby eligibility.
- [ ] Repeat the local checks on staging and record owner acceptance.
- [ ] Confirm no demo accounts, residents, marker schema or screenshot data exist in the owner database; use only migrations/base seed.
- [ ] **Configure beds for every room**, including a unique cupboard number for every enabled bed.
- [ ] Confirm exactly 48 rooms on floors 1–6; shared facilities never count as beds.
- [ ] Confirm rates, billing cycle, due day, proration and transfer-rate policy with the owner.
- [ ] Verify public signup and anonymous sign-in are disabled on the hosted project.
- [ ] Enroll owner TOTP; decide whether to enforce it and test recovery.
- [ ] Confirm disabled warden loses access immediately.
- [ ] Run real Auth/Storage/HTTP and concurrent payment/allocation checks.
- [ ] Verify server-only image decoding, file size/type checks, EXIF stripping and 60-second signed URLs.
- [ ] Keep full-ID toggle off unless needed; no resident photo collection.
- [ ] Display the public-notice warning before publishing: **“Public notices are visible to everyone. Do not include resident names, phone numbers, ID details or payment information.”**
- [ ] Verify payment voids preserve receipts; duplicate submits and overpayments are blocked.
- [ ] Verify no authenticated page or API response appears in PWA Cache Storage.
- [ ] Complete monthly Excel export and a database/storage restore drill.
- [ ] Confirm production headers, secure sessions, server validation and client bundles contain no secrets.
- [ ] Replace placeholder gallery, WhatsApp number and Maps location.
- [ ] Give the owner account access, recovery instructions and backup responsibility.
