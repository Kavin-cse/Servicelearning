export { PgTour } from "./PgTour";
export { AvailabilityTable } from "./AvailabilityTable";
export type { AvailabilityTableProps } from "./AvailabilityTable";
export {
  PgTourProvider,
  usePgTourSelection,
  chapterFromProgress,
} from "@/lib/tour/context";
export type { PgTourContextValue } from "@/lib/tour/context";
export {
  FLOOR_NUMBERS,
  ROOMS_PER_FLOOR,
  TOUR_CHAPTERS,
} from "@/lib/tour/types";
export type {
  FloorNumber,
  PgTourProps,
  PublicAvailability,
  PublicFloorSummary,
  PublicRoomAvailability,
  QualityTier,
  SharingSummary,
  TourChapter,
  TourGranularity,
  TourSelection,
} from "@/lib/tour/types";
