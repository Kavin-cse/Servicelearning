> Historical checkpoint. The faculty-demo scope and latest verification status are in STATUS.md and DEMO.md. “Implemented” here means code exists, not end-to-end or production acceptance.

# Phase 5 checkpoint

Public landing: hero, amenities from the seeded table through a server-only field allowlist, cookie-free anonymous aggregate vacancy reads, public notices, editable-rate cards, labelled local gallery illustrations, locality map placeholder and environment-configured WhatsApp enquiry link. The contact link is omitted until a valid country-code phone number is configured. Database outages show guide rates and unavailable live availability, never invented vacant counts.

Dark mode follows the device preference initially and can be changed with the bottom-right button. Only the theme is saved in localStorage. Manifest and icons support installation; the install button appears when the browser offers installation. On iOS use Share → Add to Home Screen. Production HTTPS (or localhost) is required. No service worker is registered by the development build.

## Run locally

Apply the pending migration using the Phase 2 setup procedure. Preserve existing records. Run:

```bash
npm ci
npm run typecheck
npm run build
npm run db:test
npm test
npm start
```

Stop any development server first. Open http://localhost:3000. Do not test real production login over insecure external HTTP. The public preview can run without Supabase configuration; real availability needs the local stack and environment. For normal authenticated local development use `npm run dev`.

Automated checkpoint: typecheck/build passed; 196 PGlite assertions; 18 unit tests. The service-worker test verifies only three static paths are precached, navigation stays network-only, API requests (including navigation to an export), RSC requests, mutations and query-bearing assets bypass the worker. Offline navigation gets only a generic page.

## Verify before launch

- Configure beds and start/transfer/checkout fictitious tenancies. Refresh public availability and compare aggregate counts; notice-period beds remain unavailable until checkout.
- Anonymous direct reads of residents, staff, beds and private objects must fail. Only the safe vacancy shape and published notices are public. Staff/session cookies must not alter public notice visibility.
- Set a test contact number; inspect the WhatsApp destination/message without sending anything. Replace the three illustrations and locality map with owner-approved property images and exact pin. Do not use resident-identifying photos.
- On desktop and phone, check navigation, price cards, forms, dark/light mode and keyboard focus.
- In a production build open DevTools → Application → Service Workers and Cache Storage. Only `offline.html`, `icon-192.png`, `icon-512.png` may appear under `unistay-static-v1`. Visit authenticated pages, receipt/export/photo URLs and sign out; no additional cache entries should appear. Toggle network offline: private pages must never reappear from the service-worker cache.
- Install on Android/iOS and verify the home-screen icon and launch. Browser/device installability remains a manual acceptance test.

Hosting was revisited before Phase 5: standard Next.js retained, no deployment performed. Vercel Hobby eligibility is unresolved. Render Free is a preview candidate with limitations, not a production recommendation. Investigate an institution-provided Node.js server before selecting a host; see DEPLOYMENT.md.
