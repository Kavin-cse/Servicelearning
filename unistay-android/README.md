# UniStay Desk — Native Android App

Native Kotlin + Jetpack Compose (Material 3) companion app (`com.unistay.desk`) for managing **Unistay Boys PG, Kanmanike, Bengaluru**, wired directly to the same Supabase PostgreSQL backend as `unistay-desk/`.

## Build & Unit Tests

Requirements:
- JDK 17+ (`/opt/android-studio/jbr`)
- Android SDK with `platforms;android-36.1` and `build-tools;36.0.0` (`/home/kavin/Android/Sdk`)

```bash
cd unistay-android
JAVA_HOME=/opt/android-studio/jbr ANDROID_HOME=/home/kavin/Android/Sdk ./gradlew testDebugUnitTest assembleDebug
```

Output APK: `app/build/outputs/apk/debug/app-debug.apk`

## First-Run Configuration

Open **Server Connection** on the Sign In screen:
- **Supabase URL** — e.g. `https://<project>.supabase.co` or `http://10.0.2.2:54321` for the Android emulator talking to local Supabase.
- **Publishable / anon key** — client-safe key only. The app rejects `sb_secret_*` and `service_role` JWTs.
- **Web app URL (optional)** — Next.js portal URL used to hand off cookie-authenticated server-only routes:
  - `GET /api/reports/export?month=YYYY-MM` (Excel `.xlsx` report)
  - `POST /api/checklist-photos` & `GET /api/checklist-photos/[id]` (EXIF stripping & 60s signed URLs)
  - `/staff` (creating/banning Auth users via `SUPABASE_SERVICE_ROLE_KEY`)

No secrets, `SUPABASE_SERVICE_ROLE_KEY`, `ID_ENCRYPTION_KEY`, demo logins, or fake APIs are bundled in this app.

## Security Model

- **Keystore Encryption**: Tokens and server config are encrypted at rest with Android Keystore AES-256-GCM (`KeystoreStorage.kt`) with per-key AAD binding. `android:allowBackup="false"` and extraction rules exclude all preferences and files.
- **Network Security Config**: HTTPS is mandatory for all remote origins; cleartext HTTP is allowed strictly for `10.0.2.2`, `127.0.0.1`, and `localhost` (mirrored in `UrlPolicy`).
- **AAL2 MFA Enforcement**: Every login and app resume calls `staff_access_context()`. Disabled or missing staff profiles are immediately signed out and wiped. Any account with `requires_mfa = true && aal != "aal2"` is locked to the TOTP verification screen.
- **Web API Cookie Boundary**: Next.js API routes authenticate using `@supabase/ssr` HttpOnly cookies rather than Bearer headers, so photo upload/viewing, `.xlsx` export, and staff Auth provisioning open cleanly in the browser at the configured Web App URL.
- **Native PDF Receipts**: Rent receipts can be shared directly as plain text or generated offline as PDFs via Android `PdfDocument` + `FileProvider`.

## Owner vs Warden Full Parity

Both roles have access to all 12 screens with full functional parity and distinct sidepanel labels (`RoleNavigation.kt`):

| Route | Owner (`admin`) | Warden (`warden`) |
| --- | --- | --- |
| `/desk` | Dashboard | Shift Desk |
| `/residents` | Tenant Directory | Resident List |
| `/rooms` | Rooms & Capacity | Floor & Bed Grid |
| `/tenancies` | Occupancy Ledger | Bed Assignments |
| `/vacate` | Vacate Pipeline | Move-Out Desk |
| `/rent` | Billing & Voids | Collections |
| `/notices` | Property Notices | Announcements |
| `/reports` | Financial Reports | Floor Summary |
| `/rules` | House Rules | PG Guidelines |
| `/staff` | Staff Management | Team Access |
| `/settings` | Property Settings | PG Preferences |
| `/account` | Owner Account | Warden Profile |

## Package Structure

- `data/config` — `KeystoreStorage`, `ServerConfig`, `UrlPolicy`, `ConfigStore`
- `data/auth` — `SessionStore`, `SupabaseAuthClient` (Auth REST + MFA + isolated password verify)
- `data/model` — Serializable DTOs, exact `p_*` RPC payloads, validation helpers (IST dates, INR formatting, rules matching `forms.ts`/`finance.ts`)
- `data/supabase` — `SupabaseRestClient` (OkHttp + serialized 401 token refresh), `UniStayRepository`
- `data/receipt` — `ReceiptExporter` (text + `PdfDocument` share intent)
- `ui/theme`, `ui/navigation`, `ui/components`, `ui/state`, `ui/screens` — Material 3 light/dark Compose UI
