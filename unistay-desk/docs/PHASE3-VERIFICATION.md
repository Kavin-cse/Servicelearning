> Historical checkpoint. The faculty-demo scope and latest verification status are in STATUS.md and DEMO.md. “Implemented” here means code exists, not end-to-end or production acceptance.

# Phase 3 checkpoint

Implemented: idempotent admin dues generation; immutable payment entry with part payments and admin voids; browser jsPDF receipts; deposits/deductions/refund settlement; room/cupboard checklists; private sanitized checklist photos; versioned rules and recorded acceptance; future rent override edits.

## Run and test

Preserve `.env.local` and your existing database. Start local Docker Supabase with `npm run db:start`, inspect `npx --yes supabase@3.1.0 db push --dry-run`, then apply pending migrations with `npx --yes supabase@3.1.0 db push`. No reset is required. Run `npm ci`, `npm run dev`, and open http://localhost:3000/login.

```bash
npm run typecheck
npm run build
npm run db:test
npm test
```

Checkpoint results: typecheck/build pass; 178 PGlite SQL assertions pass; 16 unit tests pass, including EXIF stripping, MIME spoofing and upload-body limits. Supabase-managed interfaces are stubbed in SQL tests. Real Auth/Storage/TOTP, concurrent sessions and authenticated UI/PDF downloads remain manual checks.

## Verify before owner use

1. Create a tenancy, generate its billing month twice, and confirm only one due. Test calendar/anniversary billing separately on disposable data (cycle changes are blocked after dues exist).
2. Record a part payment; retry the same form/request; verify one receipt. Overpaying must fail. Download its PDF, then void as admin with a reason and verify the same receipt is retained and marked void. Warden cannot void.
3. Record a deposit, add/remove itemized deductions, inspect computed refund. Settlement requires checkout and explicit confirmation of refund payment; settled deductions cannot change.
4. From a resident's current tenancy or history, open Stay details. Save each checklist, upload an actual JPEG/PNG/WebP, view the private image and confirm its signed URL expires in about 60 seconds. Test spoofed, oversized, animated and >20-megapixel images. Private URLs are bearer links until expiry; do not share them.
5. Publish rules as admin and record actual resident acceptance as warden. Versions/acceptances cannot be rewritten; future or out-of-tenancy acceptance fails.
6. Set an override effective after already-issued periods and verify transfers preserve it.

## Billing decisions

- Default: full period, no proration; calendar due day 5. Anniversary due date is the first configured day on/after period start.
- With proration enabled, only completed periods are issued, **in arrears**, with due day on/after period end. Charges use actual occupied days and dated rent segments. This avoids estimating checkout and then mutating an immutable due. Confirm this policy with the owner.
- A same-day checkout has no occupied day and no due. End dates are exclusive. Settings do not rewrite existing dues. Sharing-rate edits apply to new allocations; existing stays use stored rates or an explicit admin override.
- The admin selects a billing month to generate or catch up. The optional `supabase/optional/enable-dues-cron.sql` runs current and previous months daily at 06:00 IST after enabling Supabase Cron. It calls a private owner-only function; no service key or forged JWT is embedded. It is not installed automatically and has not been executed here.
- If Cron is unavailable or the Free project pauses, use the same admin action for every missed month after resuming. Cron uses database resources; confirm availability in the project's Free dashboard and do not enable a paid add-on.

References checked 15 November 2026: [Supabase Cron](https://supabase.com/docs/guides/cron), [Cron installation](https://supabase.com/docs/guides/cron/install), [Sharp output metadata behavior](https://sharp.pixelplumbing.com/api-output/), [jsPDF](https://github.com/parallax/jsPDF).
