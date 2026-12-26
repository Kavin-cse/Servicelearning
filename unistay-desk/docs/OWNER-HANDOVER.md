# UniStay Desk owner guide

**Launch status — local verification only.** The demonstration contains invented data. The owner must approve the production setup, property details and recovery procedure before entering resident records.

## Before taking the first booking

1. Take ownership of the hosting, Supabase, domain and recovery accounts. Keep recovery methods and the optional ID encryption key in owner-controlled storage. Keep passwords, setup keys, QR codes and signed links out of support messages.
2. Follow [deployment and backups](../DEPLOYMENT.md). Use a separate owner project with migrations and base seed only. Confirm the owner can sign in at `/login`, enroll an authenticator under **My account**, sign out and complete a new challenge. Enable enforcement under **Settings** after checking recovery. Give each warden a separate account under **Staff accounts**.
3. Count all 48 rooms. Configure each enabled bed and unique cupboard under **Rooms & beds**. Compare floor totals with the actual building. Confirm rates, due day, billing cycle, transfer rules and proration before generating dues. Default monthly rates are ₹12,000 per bed for two sharing and ₹9,000 for three sharing.
4. Check the public page in a signed-out browser. Confirm the contact number, location, amenities, images and rates. **Settings → Show room-level availability publicly** controls whether visitors see individual rooms or only floor and sharing totals. Reload after changing it. A visitor enquiry does not reserve a bed.
5. Use a staging environment with fictional data for the rehearsal below. Confirm HTTPS, email recovery, backups and a restore before cutover. Retain the previous release and a pre-change backup for rollback.

## Daily work

- **Admission** — search Residents first. Save ID type and last four by default. Assign a vacant bed under Tenancies. Open the stay to record the deposit as admin, save move-in conditions, attach private condition photos and record rules acceptance. Residents have no accounts.
- **Collections** — an admin chooses a month in Rent & dues and generates dues. Repeating a month preserves existing dues. Use month, floor and status filters. A past-due balance remains overdue even after part payment. Check the pending amount, date and mode, enter a reference for UPI if available, then issue the receipt. If the connection fails, check the payment list before retrying.
- **Corrections** — open the original receipt. Only an admin can void with a reason. Check that the balance reopens, then record any replacement and give the resident the correct PDF. The original number stays reserved.
- **Move-out** — record notice first. A notice keeps the bed occupied. Save the move-out checklist, complete checkout, review deductions with reasons and confirm the actual refund before settlement.
- **Notices** — check visibility. Public notices are visible to everyone. Do not include resident names, phone numbers, ID details or payment information.
- **End of day** — reconcile cash and UPI against recorded receipts and voids. Sign out on shared devices. Disable departing staff immediately. At month end export Monthly reports to an owner-controlled encrypted folder and reconcile totals.

## Install and recover

On the production HTTPS site, use the install button when available or the browser's install menu. On iPhone use Share → Add to Home Screen. Launch from the icon and check that it opens the public page. Sign in separately for staff work. Offline, reconnect before entering a payment. The offline page contains no resident or billing data. Secure downloaded PDFs and spreadsheets separately.

For lost authenticator access, use the owner's saved recovery method. If unavailable, the verified project owner should use Supabase account recovery and restore the affected factor through the authorized dashboard process. Re-enroll and test sign-in. Keep MFA rules in force. For a lost device, disable the affected warden, revoke sessions, rotate exposed secrets and check payment history before resuming.

For suspected data loss, pause entries and uploads, retain the current state and contact the designated maintainer. Restore into an isolated target using [the recovery procedure](../DEPLOYMENT.md#monthly-export-and-backup-routine). Compare staff mappings, occupancy, receipts, voids, balances, counters and private photos before authorizing cutover. Record any transactions after the last backup and reconcile them with original receipts.

## Acceptance record

| Owner decision or check | Record privately |
| --- | --- |
| Hosting, domain, operating costs and support contact | Pending |
| Owner recovery tested and warden access reviewed | Pending |
| Room inventory, rent rules and public content approved | Pending |
| Fictional admission, receipt, void, checkout and report reconciled | Pending |
| Backup operator, frequency, retention, off-site location and restore date | Pending |
| Installed-device and hosted HTTPS checks | Pending |
| Owner approval, date and release version | Pending |
