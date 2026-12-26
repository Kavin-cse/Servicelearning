# UniStay Desk

Public vacancy and room explorer plus a staff-only operations portal for Unistay Boys PG, Kanmanike, Bengaluru. Built with Next.js 16 App Router, TypeScript, Tailwind and Supabase. The local configuration targets PostgreSQL 17.

See [current verification](docs/STATUS.md), [faculty demo](docs/DEMO.md), [owner guide](docs/OWNER-HANDOVER.md) and [deployment and backups](DEPLOYMENT.md). Local acceptance passed with fictional data. Production access and sign-off are pending.

## Production Launch Checklist

Before deploying or handing over to the owner, complete these required launch steps:
1. [ ] **Configure beds for every room:** The database seeds 48 base rooms (101–608). Staff must configure the beds and cupboards for every room (floors 1 to 6) before admitting residents.
2. [ ] **Hosting Provider Selection:** Settle commercial hosting eligibility (Vercel Hobby terms restrict commercial use; eligible zero-cost hosting must be resolved).
3. [ ] **Production Supabase Setup:** Run migrations + `supabase/seed.sql` on a fresh project. Run the first-admin bootstrap script ([DEPLOYMENT.md](DEPLOYMENT.md)).
4. [ ] **Secrets & Encryption Keys:** Use strong staff passwords. Generate a 32-byte `ID_ENCRYPTION_KEY` only if enabling full-ID storage. Store securely off-device.
5. [ ] **Backup & Disaster Recovery Drill:** Verify manual database CLI exports and object storage backups; perform a complete restore drill before live resident data is entered.
6. [ ] **Verify Free-Tier Limits:** Verify current free-tier and backup claims against official documentation ([Supabase Pricing](https://supabase.com/pricing), [Supabase Pausing](https://supabase.com/docs/guides/platform/free-project-pausing)).

## Scope & Approved Invariants

- **Staff-only portal:** Roles are `admin` (owner) and `warden` (manager). Residents never have logins.
- **Physical layout:** 6 floors × 8 rooms (101–108 to 601–608 = 48 rooms). Ground floor unmodelled. Beds and cupboards configured by staff; sharing derived from bed count (2-sharing ₹12,000, 3-sharing ₹9,000).
- **Out of scope (never build):** Late fees, utility bill splitting, visitor logs, audit/activity logging, complaint tracking, food feedback, resident logins, payment gateways, gym/laundry booking.
- **Approved security rules:**
  - Payments immutable with admin-only void and a mandatory reason; receipt numbers never reused.
  - Overpayment blocked even under concurrency via PostgreSQL row locks (`FOR UPDATE`).
  - Row Level Security (RLS) on every table and role-checked `SECURITY DEFINER` RPCs with empty `search_path`.
  - Public signup disabled.
  - Admin TOTP with AAL2 enforced in database and application.
  - ID type plus last 4 digits by default; optional AES-256-GCM encrypted full ID with 32-byte key.
  - Private storage buckets (JPEG/PNG/WebP, 5 MiB limit, Sharp EXIF metadata stripped, 60s signed URLs).
  - Service-role key is strictly server-only.
  - PWA service worker never caches authenticated pages or APIs.

## Run Locally

Use Node.js 22+, npm, Docker and PostgreSQL's `psql` client:

```bash
cd /home/kavin/Documents/ServiceLearning/unistay-desk
npm ci
npm run db:start
npx --yes supabase@3.1.0 db push --dry-run
npx --yes supabase@3.1.0 db push
[ -f .env.local ] || cp .env.example .env.local
# Configure loopback URL and local keys (see docs/DEMO.md) before first use.
# Empty disposable local instance ONLY; skip if already seeded:
DEMO_CONFIRM=local npm run demo:seed
npm run dev
```

Open [public availability](http://localhost:3000/) or [staff login](http://localhost:3000/login). For PWA testing use `npm run build` then `npm start` and run `node --test tests/public-pwa.mjs` in another terminal. Use separate browser profiles for development and production worker tests.

## Testing

For the mutating real-stack suites, use a disposable marked demo and supply the two passwords with hidden input as described in [DEMO.md](docs/DEMO.md).

```bash
# Unit & guard tests
npm test

# Embedded database SQL assertions (PGlite; no HTTP services)
npm run db:test

# Only on a separate fresh disposable local stack, BEFORE demo seeding
npm run db:test:local

# Full browser E2E functional suite (Playwright Chromium)
DEMO_CONFIRM=local node --test tests/e2e-browser.mjs

# Security invariant suite against real Supabase stack
DEMO_CONFIRM=local node --import tsx --test tests/security-real.mjs

# Capture demo screenshots (1280x800 PNGs)
DEMO_CONFIRM=local npm run demo:screenshots
```

## Repository Map

- `src/app`, `src/components`, `src/lib`: Next.js App Router pages, server actions, UI, and domain logic.
- `supabase/migrations`, `supabase/seed.sql`: Database schema, RLS policies, triggers, and base seed.
- `tests/e2e-browser.mjs`: Browser E2E suite covering all 20 staff & public workflows.
- `tests/security-real.mjs`: Security suite testing all 9 invariant areas against real Supabase.
- `scripts/demo`, `supabase/demo`: Guarded, isolated local demonstration fixtures and screenshot runner.
- `docs/DEMO.md`: Rehearsable 6-minute demonstration script and faculty Q&A cheat sheet.
- `docs/E2E-RESULTS.md`: Historical November test report.
- `docs/STATUS.md`: Step-by-step verification history and resume checkpoint.
