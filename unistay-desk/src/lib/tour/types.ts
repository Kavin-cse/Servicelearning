export type FloorNumber = 1 | 2 | 3 | 4 | 5 | 6;

export type TourChapter =
  | "exterior"
  | "lobby"
  | "lift"
  | "corridor"
  | "door"
  | "room";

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

export interface SharingSummary {
  sharing: number;
  bedCount: number;
  freeBeds: number;
  rentPerBed: number | null;
}

export interface PublicFloorSummary {
  floor: FloorNumber;
  configuredRooms: number;
  bedCount: number;
  freeBeds: number;
  sharingSummaries: SharingSummary[];
  rooms: PublicRoomAvailability[];
}

export interface PublicAvailability {
  mode: TourGranularity;
  floors: PublicFloorSummary[];
  rooms: PublicRoomAvailability[];
  totalConfiguredRooms: number;
  totalConfiguredBeds: number;
  totalFreeBeds: number;
  defaultFloor: FloorNumber;
  defaultRoomNumber: number | null;
  hasFreeBeds: boolean;
  fetchedAt: string;
  message?: string;
}

/**
 * Selection object passed to `onEnquire` and exposed by `usePgTourSelection()`.
 * `freeBedLabels` is intentionally optional: public data never returns
 * internal cupboard/bed identifiers unless an explicit generic slot label is supplied.
 */
export interface TourSelection {
  floor: FloorNumber;
  roomNumber: number | null;
  sharing: number | null;
  rentPerBed: number | null;
  freeBeds: number;
  bedCount: number;
  freeBedLabels?: string[];
}

export interface PgTourProps {
  availability: PublicAvailability;
  onEnquire?: (selection: TourSelection) => void;
  className?: string;
}

export const FLOOR_NUMBERS: readonly FloorNumber[] = [1, 2, 3, 4, 5, 6];
export const ROOMS_PER_FLOOR = 8;

export const TOUR_CHAPTERS: readonly {
  id: TourChapter;
  label: string;
  start: number;
  end: number;
}[] = [
  { id: "exterior", label: "Exterior", start: 0, end: 0.12 },
  { id: "lobby", label: "Lobby", start: 0.12, end: 0.24 },
  { id: "lift", label: "Lift", start: 0.24, end: 0.38 },
  { id: "corridor", label: "Corridor", start: 0.38, end: 0.62 },
  { id: "door", label: "Door", start: 0.62, end: 0.76 },
  { id: "room", label: "Room", start: 0.76, end: 1 },
];
