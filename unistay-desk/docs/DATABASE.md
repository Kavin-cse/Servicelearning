> Owner/Warden parity update (24 December 2026): migration `20261224235500_owner_warden_parity.sql` intentionally grants enabled `warden` (Warden) accounts full functional parity with enabled `admin` (Owner) accounts across all RLS policies, RPCs, server actions, API routes, and all 12 navigation routes, while preserving distinct `'admin'` / `'warden'` role values and sidepanel labels. See [SECURITY.md](../SECURITY.md) for trade-offs.

# Database contract — Owner/Warden Parity (24 December 2026)

## Access model

| Area | Anonymous | Warden (`warden`) | Owner (`admin`) |
|---|---|---|---|
| `public_vacancies()` & `public_room_availability()` | Public aggregate / room availability per toggle | Same | Same |
| Public notice view | Public content only, no creator ID | All notices (staff + public publish/edit/delete) | All notices (staff + public publish/edit/delete) |
| Residents and last-four ID | None | Read/create/edit | Read/create/edit |
| Optional full-ID ciphertext | None | Read/atomic save/delete when toggle + server key enabled | Same |
| Rooms, beds, tenancies, notices/checklists | None | Full reads and RPC writes | Same |
| Rent rates/settings (incl. `show_room_availability`) | None | Read and edit | Read and edit |
| Tenancy overrides | None | Initial override on start + scheduled future override RPC | Same |
| Dues/payments/voids | None | Read/generate dues/record payment/void payment RPCs | Same |
| Deposits/deductions/refunds | None | Read and RPC writes | Same |
| Monthly report / Excel export | None | `monthly_report` RPC & `/api/reports/export` | Same |
| Staff accounts | None | List all, `register_warden`, `set_warden_enabled` (cannot disable self or last enabled staff) | Same |
| MFA enforcement (`enforce_admin_mfa` or enrolled TOTP) | N/A | AAL2 required in DB + UI + API routes | AAL2 required in DB + UI + API routes |
| Private storage objects | None | No direct Storage API access (server route checks `staff_access_context`) | No direct Storage API access (server route checks `staff_access_context`) |

Storage access is implemented through a server route that validates the staff identity and checks enabled/MFA status before using the service role. No unvalidated service-role browser proxy is permitted. Server JPEG/PNG/WebP decoding and EXIF removal were added after Phase 2 and unit-tested. Real Storage object operations/signing remain unverified.

`private` is not exposed through the Data API. Its SECURITY DEFINER role helpers read the trusted `staff_profiles` table. They never accept a user ID from the client or use user-editable metadata. Under `20261224235500_owner_warden_parity.sql`, `private.is_admin()` delegates to `private.is_staff()`, and both `admin` (Owner) and `warden` (Warden) require AAL2 whenever `enforce_admin_mfa` is true OR the caller has a verified TOTP factor enrolled. Own-profile reading stays possible for the MFA enrollment/challenge UI. `set_warden_enabled` locks `staff_profiles` rows in `user_id` order and rejects self-disable and disabling the last enabled staff account (`23514`).

RLS policies are combined with SQL grants. RPC-only tables have SELECT policies but no client write grants or write policies. Calling a definer RPC requires explicit execute permission AND the internal staff/MFA check. Every definer has `search_path = ''` and qualified relations. Only `public_vacancies()` and `public_room_availability()` are executable by `anon`. Every view is security-invoker; the public-notice view is also a security barrier. The public base-notice grant is column-limited and RLS only reveals public rows.

## Tables and important columns

| Table | Columns |
|---|---|
| settings | Singleton ID, PG name, billing cycle, due day, proration, transfer behavior, full-ID toggle, admin MFA toggle, timezone |
| staff_profiles | Auth user ID, display name, role, enabled |
| rent_rates | Sharing type, monthly amount |
| amenities | Slug, name, description, quantity, floor, display order |
| rooms | Room number as ID, floor |
| beds | UUID, room ID, label, cupboard number, enabled |
| residents | UUID, name, phones, guardian, college/workplace, ID type, last four |
| resident_identity_secrets | Resident UUID, ciphertext, key version |
| tenancies | Resident UUID, move-in/out, override |
| bed_allocations | Tenancy, bed, start/end dates |
| tenancy_rates | Tenancy, effective date, amount, source |
| vacate_requests | Tenancy, notice date, intended date, status, recorder |
| rent_dues | Tenancy, period start/end, due date, amount, rate snapshot |
| receipt_counters | Monthly receipt prefix, last sequence |
| payments | Due, amount/date/mode/reference, receipt, snapshot, request ID, recorder |
| payment_voids | Payment, reason, actor, timestamp |
| deposits | Tenancy, received amount/date, status, settlement date |
| deposit_deductions | Deposit, amount, reason |
| checklists | Tenancy, move-in/out kind, notes, completion actor/time |
| checklist_items | Checklist, item, condition, notes |
| checklist_photos | Checklist, private path, MIME, size, uploader |
| rules_versions | Version, content, effective date |
| rules_acceptances | Tenancy, rules version, accepted date, recorder |
| notices | Title, body, pinned/public flags, creator, timestamp |

## Lifecycle and integrity

- Bed count is the number of enabled bed rows. Cupboard numbers are unique within a room; prefix them with the room number in the UI for clarity.
- Seed creates no beds. Staff configure 1–12 beds per room through a validated RPC; 12 is a safety input limit, not a default capacity. Sharing type is always derived.
- Allocating requires a matching admin-defined sharing rate. Disabled beds cannot be allocated.
- Room locks serialize capacity edits with allocations. Occupied room capacity cannot change: transfer occupants first. Cupboard numbers may change while occupied. Removed beds stay disabled to retain tenancy history.
- Bed and tenancy date-range exclusion constraints prevent overlaps. One resident can have only one open tenancy.
- Occupancy ranges use `[start, end)`: the move-out/transfer date is the first date a bed is free. Same-day transfer/checkout is allowed: an empty range preserves the historical row without occupying two beds. The resident screen displays recent allocation history, including disabled historical beds; labels reflect current bed names.
- Future allocations/checkout are not allowed. Notice intentions may be in the future. Passing an intended date never automatically frees a bed; staff must confirm actual checkout.
- Resident status is derived from the open tenancy and notice. A new intake record has active status and no allocated bed; the UI labels its allocation “Not allocated”. Once a previous tenancy is closed and none is open, status is moved out. Occupancy reports count beds, never raw resident records.
- Money is INR numeric(12,2). Payment input with fractional paise is rejected. No floating-point balance calculations are needed in SQL.
- An issued due is immutable. Balances sum payments excluding payment voids. Status precedence: paid, then overdue if outstanding past due date, then partial, then pending. Overdue part payments retain their paid and outstanding amounts.
- `record_payment` locks the due, checks the remaining amount and atomically increments the current IST issue-month receipt counter. It uses a caller UUID for retry idempotency; retries with changed details fail. Mode is UPI/cash only.
- Receipts snapshot PG/resident names and billed period so later resident edits cannot change historical receipt content. The receipt month reflects issuance, not a backdated payment date. Sequence expands past four digits; it never wraps.
- `payment_voids` is append-only and admin-only. Original payment and receipt remain. The receipt UI must show VOID when applicable and offer a new payment rather than edit/delete.
- Only held deposits accept deduction changes. Total deductions cannot exceed received amount. Refund is computed. Checkout precedes admin settlement; settlement freezes deduction operations.
- Rules versions and acceptances are immutable. New text requires a new version.

## Configurable billing semantics for Phase 3

Persisted settings are validated now; transfers are implemented; the generator and scheduler remain Phase 3.

- `calendar_month`: periods start on the first of each month.
- `move_in_anniversary`: periods begin on the move-in day, clamped to the month's last valid date when needed.
- `due_day`: 1–28, default 5. Planned semantics: first occurrence of that day on or after the period start, so anniversary periods never have a due date before they start.
- `prorate_mid_month`: false by default. When enabled, calculate actual occupied days in the billing period; when disabled, charge the full applicable period amount.
- `next_due_month`: rate changes on the next billing-period boundary, including anniversary periods.
- `transfer_date`: rate changes from the transfer day; the generator will use dated rate segments. It must never silently overwrite already-issued dues.
- Settings/rate edits must affect only future unissued periods. Changing cycle with existing issued periods needs a boundary transition that does not create overlapping/gapped dues; the database currently rejects a cycle change once any dues exist. A reviewed transition mechanism is Phase 3.
- Superseded future transfer-rate rows are removed on a new earlier-effective transfer, after checking issued dues. A tenancy override takes precedence. Warden transfers must never create or edit overrides.
- The default due day is assumed to be 5; change it in settings when the owner confirms their policy.

## ID minimisation

Only ID type and last four alphanumeric characters are collected by default. No resident photo field exists. Full ID numbers are optional: keep `store_full_id_numbers=false` unless the owner explicitly needs them. The optional table is **ciphertext only**. The server uses AES-256-GCM with an external 32-byte key, resident-bound authenticated data and admin-only reveal. `save_resident_identity` locks settings and the resident, compares the summary used during encryption, and then saves atomically. Direct ciphertext insert/update is revoked. Existing ciphertext blocks summary edits. Settings cannot be disabled until ciphertext is removed. A key is never stored alongside ciphertext. Before turning the toggle off, the admin explicitly purges ciphertext; the database rejects a misleading disable operation while ciphertext remains. Do not collect ID-proof images by default; the private `id-proofs` bucket is reserved and inaccessible until an explicitly enabled route exists.

## Later UI requirements already captured

`src/types/domain.ts` defines the public-notice warning, allowed image types, 5 MiB limit and 60-second signed-URL lifetime. These constants do not replace server enforcement. The PWA must use an explicit static-asset allowlist; authenticated navigations and **every** API response are network-only and never copied into Cache Storage.
