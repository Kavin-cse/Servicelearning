# UniStay Desk · Public 3D Walkthrough Architecture

The public walkthrough renders a **continuous, scroll-driven 3D architectural tour** of Unistay Boys PG (Kanmanike, Bengaluru) in Three.js / React Three Fiber with an articulated male resident walking seamlessly from outside the PG gate through the stilt reception lobby, into the passenger lift, up to the selected floor `F1–F6`, down the 8-door residential corridor, through the actual hinged room door, and inside the furnished 2-sharing or 3-sharing room.

Zero photo crossfades or camera cuts occur during navigation. Live availability data comes from PostgreSQL (`public.public_room_availability()`), and zero-JS, reduced-motion, Save-Data, and no-WebGL environments gracefully render the accessible 2D preview and `<AvailabilityTable />`.

For landing-page embedding instructions and public React/CSS contracts, see [PUBLIC-3D-CONTRACT.md](./PUBLIC-3D-CONTRACT.md).

---

## 1. Stack & Security-First Loading

| Package | Version | Role |
| :--- | :--- | :--- |
| `three` | `0.187.0` | WebGL rendering, `HDRLoader`, `GLTFLoader`, `PMREMGenerator`, `RoundedBoxGeometry` |
| `@react-three/fiber` | `9.8.2` | React 19 reconciler with `frameloop="demand"` |
| `@react-three/drei` | `10.7.9` | `ContactShadows` (pure local shader; no CDN presets used) |
| `gsap` | `3.15.1` | `ScrollTrigger` pinning & normalized progress callbacks |
| `lenis` | `1.3.27` | Smooth scroll synchronization |

- **Zero external runtime URLs:** No Draco CDN, no `useGLTF` remote decoders, no drei `Environment` presets. Everything loads strictly from `'self'` under `/tour/*` (`models/`, `hdri/`, `textures/`, and optional concept reference `scenes/`).
- **Strict CSP intact:** Uncompressed binary glTF `.glb` avoids needing `'wasm-unsafe-eval'`, preserving `default-src 'self'`, `script-src 'self' 'nonce-...' 'strict-dynamic'`.

---

## 2. Continuous Deterministic Timeline (`src/lib/tour/timeline.ts`)

`evalTourPose(progress, targets)` is a pure centripetal Catmull-Rom spline evaluator (zero Three.js imports) mapping `[0, 1]` + `{ floor, roomIndex, isAggregate, isRoomConfigured }` into continuous world coordinates, door swings, lift car elevation, camera pose, and scrubbed character clip time:

| Range | Chapter | Continuous Action | Character Clip |
| :--- | :--- | :--- | :--- |
| `0% – 12%` | `exterior` | Man stands outside stone/wrought-iron gate beneath `"UNISTAY BOYS PG"` emerald & brass sign; golden-hour sky dome; walks through open gate into porch | `idle` -> `walk` |
| `12% – 24%` | `lobby` | Walks across polished cream marble floor past walnut slat wall & fiddle-leaf planter; presses lift call button | `walk` -> `press-button` -> `idle` |
| `24% – 38%` | `lift` | Brushed-steel doors slide open; steps inside walnut/granite cab; presses glowing floor button (`1–6`); cab rises (`G → F{target}`) | `step-in` -> `press-button` -> `idle` |
| `38% – 62%` | `corridor` | Steps out onto chosen floor landing; walks down daylit hallway past 8 espresso panelled doors & brass plaques to selected room | `step-out` -> `walk` -> `idle` |
| `62% – 76%` | `door` | Hinged espresso door swings inward (`-1.56 rad`) for configured rooms; camera glides through real open doorway (unconfigured rooms remain closed) | `press-button` -> `step-in` (or `idle`) |
| `76% – 100%` | `room` | Furnished lavender (2-sh) or ochre (3-sh) room: beveled teakwood beds, rounded mattresses, plump pillows, two-tone wardrobes, study desk (2-sh), overhead loft cabinets, sheer pleated curtains with sunlit floor patch, ceiling fan, live free-bed badges (zero PII), and bounded `"Look around"` drag orbit | `idle` |

Both **continuous scroll scrubbing** (reversible forward/backward) and **one-click animated walking** (cubic ease-in-out glide along the timeline when clicking chapters, floors, or rooms) drive the exact same deterministic pose evaluator.

---

## 3. Data & Privacy Boundary

- Calls `public.public_room_availability()` (`SECURITY DEFINER`, `STABLE`, `SET search_path = ''`, granted to `anon` and `authenticated`).
- Exposes only `floor`, optional `room_number` (`NULL` in `aggregate` mode), `sharing`, `bed_count`, `free_beds`, `rent_per_bed`.
- Unconfigured zero-bed rooms stay closed with `"Not configured"` signage and zero fake beds.
- Occupied beds appear calm neutral grey with zero resident names, cupboard numbers, or override rents.

---

## 4. Dedicated Styles & Design Tokens

All walkthrough styles live in `src/components/tour/tour.css` (imported directly by `PgTour.tsx`), consuming shared `:root` / `[data-theme="dark"]` design tokens (`--bg`, `--surface`, `--surface-raised`, `--ink`, `--ink-muted`, `--border`, `--primary`, `--primary-hover`, `--accent`, `--accent-soft`) without editing `src/app/globals.css`.

- **Adaptive Performance:** `frameloop="demand"`, capped DPR (`1..2` desktop High, `1..1.5` mobile/Standard, `1` Lite), `DemandPerformanceMonitor` (ignores demand sleep gaps `>120ms`), manual `Lite` / `Std` toggle persisted in `sessionStorage`.
- **Optional Concept Photo References:** Clicking `Photos` in the top pill opens a secondary modal displaying the 6 illustrative concept renders (`public/tour/scenes/*.webp`) without replacing the live 3D walkthrough.
- **Mobile `390×844` & Accessibility:** Zero horizontal overflow, `>=44×44px` touch targets, `aria-live` announcements, arrow-key room traversal, dark mode glass HUD, and `<AvailabilityTable />` fallbacks for no-JS, reduced motion, Save-Data, and disabled WebGL.
