# Faculty demonstration — 24 December 2026

This is an in-progress service learning project for Unistay Boys PG, Kanmanike, Bengaluru. It runs entirely on a local Linux development stack (Docker Supabase + Next.js App Router). Present the verified staff operations and security architecture. Use only the local fictitious dataset. The owner never pays for this demonstration.

## What this checkpoint actually contains

Demonstrate the public vacancy page and staff portal with fictional data. See [current verification](STATUS.md) for rent, PDF, TOTP, PWA and restore results.

## One-time Linux setup

1. Work in the existing project. Do not replace `.env.local`, reset a database or overwrite an old ZIP to follow this guide.

```bash
cd /home/kavin/Documents/ServiceLearning/unistay-desk
node --version
npm ci
```

Use Node.js 22 or newer. The lockfile is authoritative. Do not run `npm update` or `npm audit fix --force` before presenting.

2. Check prerequisites:

```bash
docker info
psql --version
```

If PostgreSQL's client is missing, install it with `sudo apt install postgresql-client`. Install Docker Engine using [Docker's Ubuntu guide](https://docs.docker.com/engine/install/ubuntu/) if needed. If Docker is installed but stopped, `sudo systemctl start docker`. If socket access is denied, fix your normal user's Docker permissions using the official post-install instructions and log out/in; membership in the docker group grants elevated system access. Do not run npm with sudo.

3. Start the local Supabase stack:

```bash
npm run db:start
npx --yes supabase@3.1.0 db push --dry-run
npx --yes supabase@3.1.0 db push
```

CLI v3 targets local by default. These commands apply pending migrations without deleting existing records. Never add `--remote` for this demo. On a fresh local stack, real seed data contains only settings, rates, amenities and the 48 rooms; no beds or people. If seed data is missing, run the idempotent base seed locally:

```bash
psql -h 127.0.0.1 -p 54322 -U postgres -d postgres -X -v ON_ERROR_STOP=1 -f supabase/seed.sql
```

The default disposable local database password is `postgres`. Do not use a hosted database password here. Do not apply `scripts/test-platform.sql` to Supabase; it is only for the embedded harness.

4. Create the environment file only if absent:

```bash
[ -f .env.local ] || cp .env.example .env.local
npx --yes supabase@3.1.0 status
```

Keep the status output private. Edit `.env.local` in your editor; never paste its contents into chat, screenshots, Git or slides:

| Variable | Local value/source |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `http://127.0.0.1:54321` |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | Local publishable/anon key from status |
| `SUPABASE_SERVICE_ROLE_KEY` | Local secret/service-role key; server only |
| `NEXT_PUBLIC_SITE_URL` | `http://localhost:3000` (use this exact browser origin) |
| `ID_ENCRYPTION_KEY` | Leave blank for the demo |
| `NEXT_PUBLIC_WHATSAPP_NUMBER` | Leave blank for the demo |

Do not copy a hosted project's URL/key into this setup. Signup remains disabled in `supabase/config.toml`. Local configuration does not change hosted Auth settings.

5. Seed the **empty, disposable local** database:

```bash
DEMO_CONFIRM=local npm run demo:seed
```

This creates real local Auth accounts `demo-admin@unistay.invalid` and `demo-warden@unistay.invalid`, with different randomly generated strong passwords. They print once to your interactive terminal. Do not redirect the command, use `tee`, record that terminal, or put passwords in shell arguments. Save them privately until the presentation ends. The script does not write passwords to files or logs. You do not need to run the first-admin bootstrap for these demo accounts.

The seed refuses hosted/noncanonical URLs, missing explicit confirmation, existing users/residents/beds and a previous demo marker. It only permits `http://localhost` or `http://127.0.0.1`. Database access is fixed to loopback, default port 54322; `DEMO_DB_PORT` can select another local port and `DEMO_DB_PASSWORD` can supply a non-default local password privately. Do not use tunnels to hosted databases.

Sixteen rooms on floors 1–2 alternate 2/3 beds (40 total); cupboards are `DEMO-101-A`, etc. There are 29 fake residents and 28 current occupants (70%). Resident 01 has a transfer history, Resident 02 is on notice, Resident 29 has moved out. Floors 3–6 remain unconfigured: the app correctly shows 16 of 48 rooms configured. The request for about 12 residents conflicted with 70% of 40 beds; the larger fake set makes the requested occupancy honest. All IDs are type `other`, suffix `DEMO`; no real IDs, photos or full-ID ciphertext are used. Fake phone examples are illustrative and must never be dialled.

Admin MFA enforcement is false only in this disposable dataset. Do not enroll a demo TOTP factor during the presentation: an enrolled verified admin still requires AAL2 even when the global setting is off. Real owner setup must make its own MFA decision.

6. Verify and start:

```bash
npm run typecheck
npm run build
npm run db:test
npm test
npm run demo:test
npm run dev
```

Open **http://localhost:3000/login**. Sign in with the generated demo admin. `npm run db:test` and `demo:test` use disposable PGlite, not Docker or your running database. Do not run `db:test:local` on the populated demo instance: that suite expects a fresh disposable real Supabase stack.

## Daily start / presentation day

```bash
cd /home/kavin/Documents/ServiceLearning/unistay-desk
npm run db:start
npm run dev
```

Do not seed again if demo data already exists. Keep the terminal/server running. Visit http://localhost:3000/login. Internet is needed for the initial dependency/container/browser downloads; the core local staff demo does not need a paid service. Rehearse before disconnecting Wi-Fi.

## Screenshot preparation

Stop only the app server if rebuilding; keep local Supabase running. Install the browser once:

```bash
npx playwright install chromium
```

If Chromium reports missing Linux libraries, use `npx playwright install-deps chromium` on your machine (it may request administrator access). Then, with `npm run dev` running in terminal 1, run in terminal 2:

```bash
DEMO_CONFIRM=local npm run demo:screenshots
```

Enter both demo passwords at hidden prompts. The runner logs in through the real UI, saves 1280×800 PNGs under `docs/demo-screenshots/`, checks the resident/history/room/tenancy/vacate/settings/staff pages, visits account/new-resident, checks safe 404s and confirms the warden is redirected away from admin pages. It does not exercise destructive forms, MFA, uploads or concurrency. It refuses a missing demo marker or a modified/nonfake resident dataset. There are no auth-state files, traces or videos.

If the runner cannot execute, capture manually using the list in [demo-screenshots/README.md](demo-screenshots/README.md). An unconfigured login screen is not evidence of successful authentication. Never substitute mocked staff screens. Review every screenshot before adding it to faculty slides; keep passwords, QR codes and browser autofill popups out of frame.

## Five-to-six-minute demo script

| Time | Click/show | Say |
|---|---|---|
| 0:00–0:35 | Root page (`/`), then Staff login (`/login`) | “This service learning project provides a staff-only operations portal for Unistay Boys PG, Kanmanike. Residents never have logins. This runs entirely against a real local Supabase stack with a fictitious demo dataset.” |
| 0:35–1:10 | Admin Overview (`/desk`) | “Operational figures derive dynamically from configured beds and active tenancies. We have 40 beds configured across floors 1–2; 28 are occupied, giving 70% occupancy. Ground floor is unmodelled; remaining floors await bed setup.” |
| 1:10–1:50 | Residents (`/residents`) → Demo Resident 01 → allocation history | “Resident profiles track contact, emergency guardian info, and ID details (type + last four digits). Allocation and transfer histories are preserved permanently while keeping the stay continuous.” |
| 1:50–2:30 | Rooms & beds (`/rooms`) → filter Floor 1 → room 101 | “Rooms are staff-configurable: staff set beds and cupboards for each room. Sharing type (2-sharing ₹12,000, 3-sharing ₹9,000) derives automatically from bed count. Capacity changes lock the room row in PostgreSQL.” |
| 2:30–3:10 | Tenancies (`/tenancies`) → Vacate tracker (`/vacate`) | “Each active stay pairs a resident with a bed. When a vacate notice is served, the bed stays blocked until staff confirm physical checkout. Cancellation restores the active stay seamlessly.” |
| 3:10–3:50 | Vacate tracker → Resident 02 → Resident 29 | “A notice does not free a bed. Compare the resident on notice with the checked-out resident. This prevents staff promising an occupied bed.” |
| 3:50–4:30 | Rooms → floor 3; compare with room 101 | “The building has 48 rooms, but an unconfigured room adds zero beds to capacity. Every bed has its own cupboard. Staff can correct the configuration before admitting anyone.” |
| 4:30–5:15 | Settings (`/settings`) → Staff accounts (`/staff`) | “The admin controls property rates and policies. Admin can provision wardens and disable them with one toggle. When disabled, warden sessions lose database access immediately.” |
| 5:15–5:45 | Sign out → Sign in as Demo Warden | “Warden navigation reflects day-to-day operations. Admin-only links (settings, staff, reports) disappear. If a warden attempts navigating to `/settings` or calls server actions/PostgREST directly, database RLS and RPC checks reject them immediately.” |
| 5:45–6:00 | Return to the overview | “This is a local demonstration with fictional residents. We have tested rent, public availability and recovery locally. Hosting and owner approval are pending.” |

## What to say about what is NOT done yet

“The local tests used fictional data. The owner still needs to confirm the inventory, public contact details, hosting, account recovery and backup schedule before launch.”

To show billing safely, use Rent & dues, choose a populated month, filter by floor and open an existing receipt. Use a separate disposable stack for recording or voiding test payments. To show the PWA, use a production build and the browser install menu.

## Faculty Q&A cheat sheet

| Question | Short, accurate answer |
|---|---|
| Why no resident logins? | The owner requested an internal desk portal for staff. Eliminating resident accounts reduces credential risk, complexity, and attack surface. |
| Where are roles enforced? | In PostgreSQL via Row Level Security (RLS), column grants, and `SECURITY DEFINER` RPCs with `private.require_admin()`. UI checks are for user experience; the database is the authoritative security boundary. |
| Can a disabled warden keep using an old token? | No. Every request validates `private.is_staff()` and `staff_access_context()`. Once disabled in `staff_profiles`, the existing session token immediately receives 0 rows and RPC errors. |
| How are ID numbers protected? | Default is only ID type and last 4 characters. Optional full ID is encrypted using AES-256-GCM with a server-only 32-byte key (`ID_ENCRYPTION_KEY`). Database RPC atomically verifies expected summary before saving ciphertext. |
| Why immutable payments? | Financial records must remain auditable without tampering. Payments cannot be edited or deleted. Corrections require an admin-only void with a mandatory reason, and receipt numbers are never recycled. |
| What MFA is enforced? | Admin accounts with an enrolled, verified TOTP factor require AAL2 (`auth.jwt()->>'aal' = 'aal2'`). A password-only (AAL1) session is rejected on all staff tables and RPCs by `private.is_staff()`. |
| What has actually been tested? | Current commands and results are in STATUS.md. An earlier real-local run recorded 21 browser and 18 security passes; this revision was not rerun against Docker. An AAL1 denial test is not an end-to-end TOTP enrollment. |
| What prevents overpayment under concurrency? | `record_payment` acquires a row lock `FOR UPDATE` on `rent_dues`. Two concurrent requests serialize; the second recalculates the remaining balance and throws SQLSTATE 23514 if exceeded. |
| Why free tier? | Unistay PG operates on tight margins. Open-source tools and free tiers were chosen to incur zero software cost for the student and owner. Always verify the free-tier and backup claims against official docs, or say to be verified. |
| Is Vercel Hobby suitable? | Vercel terms restrict commercial use. A student project for a commercial business requires verification of eligible hosting. [Vercel fair use](https://vercel.com/docs/limits/fair-use-guidelines). |
| What are Supabase Free limits? | 500 MB DB, 1 GB object storage, 50,000 MAU, 5 GB egress, and two active free projects (low-activity projects can pause). Verify again before launch. [Pricing](https://supabase.com/pricing), [pausing](https://supabase.com/docs/guides/platform/free-project-pausing). |
| Does Free include daily backups? | Free tier does not include automatic daily backup restorations or PITR. Manual database exports and off-site encrypted storage backups are required. [Backups](https://supabase.com/docs/guides/platform/backups). |
| Is Excel a backup? | No. Excel export is a report view. Disaster recovery requires full database dumps, private object storage files, migrations, and the server encryption key. |
| Is it production-ready? | No. Use fake records; hosted acceptance, suitable hosting, a hosted recovery drill and owner sign-off are pending. |

Official sources reviewed 28 November 2026: [Vercel Hobby](https://vercel.com/docs/plans/hobby), [Supabase plans](https://supabase.com/pricing), [backup and storage limitations](https://supabase.com/docs/guides/platform/backups). No paid resources or services were created.

## Common errors and fixes

| Symptom | Fix |
|---|---|
| Docker socket permission denied | Fix Docker permissions on your machine, then log in again. The agent sandbox cannot do this for you. |
| Supabase start fails downloading images | Check disk space/internet, run `docker info`, retry the pinned CLI. Do not upgrade the project stack as a workaround. |
| `psql: command not found` | Install `postgresql-client`. |
| Seed refuses existing data | This is intentional. Never delete someone else's data. If these are this script's untouched fixtures, use `demo:reset`. If a local project has real data, keep it and use a separately configured disposable local Supabase project after backing it up. |
| Lost demo passwords | Verify the local project and exact demo email in Studio. Use the saved credentials or have the authorized maintainer rotate only that account privately through local Auth. Preserve its UUID, MFA and financial history. |
| Login shows setup guidance | Check the URL and publishable key in `.env.local`, then restart Next.js. |
| Login fails or action reports wrong origin | Use `http://localhost:3000` exactly and match `NEXT_PUBLIC_SITE_URL`. Confirm containers/migrations and local keys. |
| MFA challenge unexpectedly appears | A verified factor was enrolled or enforcement enabled. Do not bypass it. Use the correct factor or the authorized account recovery process. |
| Port 3000 is busy | Stop the earlier app terminal with Ctrl+C. Do not let Next silently move to a different origin. |
| Screenshot runner times out | Confirm app and Supabase are running, the demo marker exists, credentials are correct and the expected page is reachable manually. Do not remove assertions to obtain misleading images. |
| Reset refuses mixed or extended data | It will not erase additional residents/accounts, financial records, photos, notices or rules. Inspect and back up the local database. Do not weaken the guard or run an unreviewed full reset. |

## Mutating acceptance suites (not part of the presentation)

Use a different disposable, locally seeded instance: these suites create records, change settings, and can leave financial history that the guarded reset correctly refuses to delete. Keep only fictitious data in it. After setting up that instance and starting Next.js, run in Bash with tracing off:

```bash
set +x
read -rs -p 'Demo admin password: ' DEMO_ADMIN_PASSWORD; echo
read -rs -p 'Demo warden password: ' DEMO_WARDEN_PASSWORD; echo
export DEMO_ADMIN_PASSWORD DEMO_WARDEN_PASSWORD
DEMO_CONFIRM=local node --test tests/e2e-browser.mjs
DEMO_CONFIRM=local node --import tsx --test tests/security-real.mjs
unset DEMO_ADMIN_PASSWORD DEMO_WARDEN_PASSWORD
```

These suites check both loopback origins and marker IDs. They do not set account passwords. If the older suites ran on your local machine, rotate those demo account passwords before reuse. For current P1 acceptance: generate twice, filter month/floor/status, record a warden part payment, download the PDF, compare room/bed, staff, amount and number, then void as admin and confirm the reopened balance. Never use production credentials.

## Wipe the demo before launch

Stop the app, keep Supabase running, then:

```bash
DEMO_CONFIRM=local npm run demo:reset
```

This removes only the positively identified fixture dataset/accounts, preserves the 48 base rooms/settings/rates, and restores the original global MFA flag. It refuses mixed or extended data instead of disabling immutable-record protections. If Auth cleanup fails after operational cleanup, the private marker remains so rerunning can finish. Do not manually edit its IDs.

Never load `supabase/demo/` into the owner's project. A real deployment starts from migrations plus `supabase/seed.sql` only, then the documented first-admin bootstrap. Verify zero demo accounts/residents, configure beds for **every** room, settle hosting eligibility and complete the SECURITY/DEPLOYMENT launch checks before handover.
