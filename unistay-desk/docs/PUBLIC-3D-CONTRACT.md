# UniStay Desk · Public 3D Walkthrough Integration Contract

This document defines the public integration surface for the continuous 3D walkthrough (`<PgTour />`) and server-rendered availability table (`<AvailabilityTable />`).

---

## 1. Server Data Fetcher

```ts
import { getPublicRoomAvailability } from "@/lib/public-tour-data";

const availability = await getPublicRoomAvailability();
```

- Uses a cookie-free anonymous Supabase client calling `public.public_room_availability()` (`SECURITY DEFINER`, fixed empty `search_path`, zero personal data).
- Fetches fresh availability per request (no shared availability cache).
- Handles `"room"`, `"aggregate"` (`show_room_availability = false`), `"empty"`, and `"unavailable"` modes gracefully.

---

## 2. Primary Components

### `<PgTour />`

```tsx
"use client"; // Only if passing an interactive onEnquire callback

import { PgTour } from "@/components/tour";

<PgTour
  availability={availability}
  onEnquire={(sel) => {
    // sel: TourSelection
  }}
  className="my-custom-wrapper"
/>
```

- Standalone client component importing its own scoped styles (`src/components/tour/tour.css`).
- Uses `overflow-x: clip` (parents must NOT use `overflow: hidden` so sticky viewport pinning works cleanly).
- Automatically falls back to an accessible 2D floor/room preview explorer + `<AvailabilityTable />` under `prefers-reduced-motion: reduce`, `Save-Data`, missing WebGL, or when clicking **`Skip 3D`**.

### `<AvailabilityTable />` (Zero-JS Safe Server Component Export)

```tsx
import { AvailabilityTable } from "@/components/tour";

<AvailabilityTable availability={availability} />
```

Optional interactive props: `selectedRoomNumber`, `onSelectFloor`, `onSelectRoom`, `onEnquire`, `className`.

---

## 3. External Control Hook & Context

Wrap external controls and `<PgTour />` in `<PgTourProvider>`:

```tsx
import { PgTour, PgTourProvider, usePgTourSelection } from "@/components/tour";
```

Exposes: `availability`, `selection`, `selectedFloor`, `selectedRoomNumber`, `isDefaultAutoFloor`, `progress`, `chapter`, `liteMode`, `qualityTier`, `fallbackMode`, `announcement`, `selectFloor`, `selectRoom`, `seekChapter`, `setLiteMode`, `setQualityTier`, `setFallbackMode`.

---

## 4. Exported TypeScript Types (`@/components/tour` & `@/lib/tour/types`)

```ts
export type FloorNumber = 1 | 2 | 3 | 4 | 5 | 6;
export type TourChapter = "exterior" | "lobby" | "lift" | "corridor" | "door" | "room";
export type TourGranularity = "room" | "aggregate" | "empty" | "unavailable";
export type QualityTier = "high" | "standard" | "lite";

export interface PublicRoomAvailability {
  floor: FloorNumber;
  roomNumber: number;
  sharing: number;
  bedCount: number;
  freeBeds: number;
  rentPerBed: number | null;
}

export interface TourSelection {
  floor: FloorNumber;
  roomNumber: number | null;
  sharing: number | null;
  rentPerBed: number | null;
  freeBeds: number;
  bedCount: number;
  freeBedLabels?: string[];
}
```

---

## 5. Styling Tokens & DOM Hooks

`src/components/tour/tour.css` reads shared CSS custom properties from `:root` and `[data-theme="dark"]` (`--bg`, `--surface`, `--surface-raised`, `--ink`, `--ink-muted`, `--border`, `--primary`, `--primary-hover`, `--accent`, `--accent-soft`, `--radius`) with self-contained fallbacks.

Custom overrides on `.pg-tour`:
- `--pg-tour-height` (`100svh`), `--pg-tour-runway-height` (`560svh`)
- `--pg-tour-glass`, `--pg-tour-glass-strong`, `--pg-tour-glass-border`, `--pg-tour-free`, `--pg-tour-brass`

Key DOM hooks:
- `.pg-tour`, `.pg-tour--fallback`, `.pg-tour--lite`, `[data-chapter]`, `[data-mode]`, `[data-tier]`, `[data-js="1"]`
- `.pg-tour__runway`, `.pg-tour__viewport`, `.pg-tour__canvas-wrap`, `.pg-tour__canvas`, `.pg-tour__hud`, `.pg-tour__dock`, `.pg-tour__room-strip`, `.pg-tour__modal`, `.pg-tour__availability`

---

## 6. Dev-Only Fixture Route

Visit `/dev/tour` during `npm run dev`. In production (`NODE_ENV === "production"`), `/dev/tour` returns `404` unless `UNISTAY_ENABLE_DEV_TOUR=1` is set explicitly for local verification.
