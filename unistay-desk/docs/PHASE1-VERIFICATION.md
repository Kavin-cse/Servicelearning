> Historical checkpoint. The faculty-demo scope and latest verification status are in STATUS.md and DEMO.md. “Implemented” here means code exists, not end-to-end or production acceptance.

> Historical Phase 1 verification record. Current results and limitations are in PHASE2-VERIFICATION.md; the cumulative suite now has 154 assertions.

# Phase 1 verification record

## Executed

- Three migration files created using Supabase CLI 3.1.0 and executed in order in PGlite 0.5.16.
- Clean `npm ci` installation verified from the pinned lockfile; Auth TOML parsed and local test shell syntax checked.
- CLI parsed local configuration successfully; stack inspection then stopped at Docker socket access.
- Repeat seed applied twice without changing defaults or adding duplicate rows.
- 106 SQL assertions pass, including representative admin/warden/outsider/disabled/anonymous and AAL1/AAL2 scenarios.
- Real PostgreSQL RLS, grants, triggers, exclusion constraints, SECURITY DEFINER functions and views execute in the test runtime.
- Official documentation checked for RLS, current CLI configuration/commands, free-tier limits, Vercel usage eligibility and backup entitlements.

## Not executed here

- Docker-backed Supabase stack: host Docker socket is unavailable to this workspace.
- Real GoTrue email/password/TOTP flows, PostgREST and Supabase Storage HTTP behavior.
- Simultaneous transactions in separate database sessions: PGlite is a single-connection harness.
- Hosted Supabase security/performance advisors: no hosted project was created or selected.
- Native Supabase-generated database TypeScript types: the command is included for the local stack; shared domain types are provided.
- Web UI, headers, image re-encoding, PDF/Excel, PWA and deployment: later phases.
- Database/object restore drill: procedure documented but no production backup exists to restore.

## Phase 1 acceptance

1. Run `npm ci` and `npm run db:test`; expect all current assertions to pass (see STATUS.md).
2. With Docker running, run `npm run db:start`, `npm run db:reset`, then `npm run db:test:local`.
3. Open local Studio at http://127.0.0.1:54323. Check 48 rooms, zero beds, two rent rates, seven amenities, private buckets and default settings.
4. Verify local configuration has signup disabled and TOTP enabled. Repeat the explicit hosted signup setup when deploying; local config is not automatically applied remotely.
5. Review the documented billing, upload and hosting decisions before proceeding to Phase 2.

Do not run test fixtures against a database containing real PG data. No deployment has occurred.
