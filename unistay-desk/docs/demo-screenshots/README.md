# Demo screenshots

Generated images belong here. Capture only fictitious local data with:

```bash
DEMO_CONFIRM=local npm run demo:screenshots
```

Enter the two demo passwords at the hidden prompts. No password, cookie, browser storage-state, trace, video or HTML dump is saved. Screenshots are 1280×800 and show real app pages, not mockups. Existing images with the same generated filenames are replaced on a rerun.

`-- --public-only` captures only the root, login and setup screens; filenames explicitly say `unconfigured`. They are not evidence of staff workflows.

Manual capture list if browser installation fails: login (empty password field), admin dashboard, residents, Demo Resident 01 profile, its allocation history, rooms filtered to floor 1, room 101 showing beds/cupboards, tenancies, vacate tracker, Settings rent rates, staff management. Optionally show the warden dashboard without admin navigation. Never capture real resident records, full IDs, MFA QR codes or passwords.

The 17 numbered images (00–16) are earlier local captures, including authenticated fake-data screens. The two extra files labelled unconfigured show an earlier setup state. They were not recaptured for 28 November. Rent images predate the floor filter and expanded receipt; do not use them as evidence of those changes.
The saved dashboard also shows the earlier rent navigation; that link is hidden in the latest demo.

The 8 `tour-*.png` files (`tour-01-exterior.png` through `tour-08-mobile.png`) are headless Playwright Chromium SwiftShader captures generated against `/dev/tour` fixtures via `node --test tests/tour-e2e.mjs`.
