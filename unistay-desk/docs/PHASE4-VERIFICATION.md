> Historical checkpoint. The faculty-demo scope and latest verification status are in STATUS.md and DEMO.md. “Implemented” here means code exists, not end-to-end or production acceptance.

# Phase 4 checkpoint

Implemented: staff notice create/edit/remove and pinning; admin-only public visibility with explicit privacy warning; read-only dashboard notice list; monthly dashboard dues filters; admin monthly report with six-month collection chart and .xlsx export of dues, payments (including voids), summary and trend.

Apply pending local migrations with `npx --yes supabase@3.1.0 db push --dry-run`, then `npx --yes supabase@3.1.0 db push`. Preserve existing records. Run `npm ci` and `npm run dev`; visit `/notices`, `/desk`, and admin `/reports`.

```bash
npm run typecheck
npm run build
npm run db:test
npm test
```

Recorded: typecheck/build pass; 190 PGlite SQL assertions; 17 unit tests. Workbook generation was round-tripped through ExcelJS: text beginning with a formula character is escaped and money remains numeric. The export dependency's uuid advisory was fixed with a pinned compatible override; npm audit reported zero vulnerabilities after installation.

Manual checks still needed: create pinned/private/public notices as admin and warden; ensure warden cannot publish or edit public notices; check anonymous public output in Phase 5. Compare report figures against known payment dates and billing periods, including a void. Download Excel as admin, inspect every sheet in Excel/LibreOffice and attempt the URL as warden/anonymous. Verify chart layout with real data at mobile widths. These authenticated HTTP/browser checks were not run here.

Collected uses payment dates excluding voids. Pending is the current balance for dues whose period starts in the selected month. Occupancy is explicitly a current snapshot, not a historical bed-capacity claim. Report JSON is computed in one database statement and contains all matching financial rows; no implicit 1,000-row export truncation. Full IDs and guardian contacts are omitted.
