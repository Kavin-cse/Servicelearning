"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import {
  buildSelectionForState,
  resolveRoomForFloor,
} from "./availability";
import {
  TOUR_CHAPTERS,
  type FloorNumber,
  type PublicAvailability,
  type QualityTier,
  type TourChapter,
  type TourSelection,
} from "./types";

export interface PgTourContextValue {
  availability: PublicAvailability;
  selection: TourSelection;
  selectedFloor: FloorNumber;
  selectedRoomNumber: number | null;
  isDefaultAutoFloor: boolean;
  progress: number;
  chapter: TourChapter;
  liteMode: boolean;
  qualityTier: QualityTier;
  fallbackMode: boolean;
  announcement: string;
  selectFloor: (floor: FloorNumber, opts?: { jumpToChapter?: boolean }) => void;
  selectRoom: (roomNumber: number, opts?: { jumpToChapter?: boolean }) => void;
  setProgress: (progress: number) => void;
  seekChapter: (chapter: TourChapter) => void;
  setLiteMode: (enabled: boolean) => void;
  setQualityTier: (tier: QualityTier) => void;
  setFallbackMode: (enabled: boolean) => void;
  registerSeekHandler: (fn: ((progress: number) => void) | null) => void;
}

const PgTourContext = createContext<PgTourContextValue | null>(null);

export function chapterFromProgress(progress: number): TourChapter {
  const p = Math.min(1, Math.max(0, progress));
  for (let i = TOUR_CHAPTERS.length - 1; i >= 0; i--) {
    if (p >= TOUR_CHAPTERS[i].start) return TOUR_CHAPTERS[i].id;
  }
  return "exterior";
}

export function PgTourProvider({
  availability,
  initialFloor,
  initialRoomNumber,
  onFloorChange,
  onRoomChange,
  children,
}: {
  availability: PublicAvailability;
  initialFloor?: FloorNumber;
  initialRoomNumber?: number | null;
  onFloorChange?: (floor: FloorNumber) => void;
  onRoomChange?: (roomNumber: number | null) => void;
  children: ReactNode;
}) {
  const startFloor = initialFloor ?? availability.defaultFloor;
  const startRoom =
    initialRoomNumber !== undefined
      ? initialRoomNumber
      : resolveRoomForFloor(availability, startFloor, availability.defaultRoomNumber)?.roomNumber ??
        null;

  const [selectedFloor, setSelectedFloor] = useState<FloorNumber>(startFloor);
  const [selectedRoomNumber, setSelectedRoomNumber] = useState<number | null>(startRoom);
  const [isDefaultAutoFloor, setIsDefaultAutoFloor] = useState<boolean>(
    initialFloor === undefined,
  );
  const [progress, setProgressState] = useState<number>(0);
  const [liteMode, setLiteMode] = useState<boolean>(false);
  const [qualityTier, setQualityTier] = useState<QualityTier>("high");
  const [fallbackMode, setFallbackMode] = useState<boolean>(false);
  const [announcement, setAnnouncement] = useState<string>("");

  const seekHandlerRef = useRef<((p: number) => void) | null>(null);

  const registerSeekHandler = useCallback((fn: ((p: number) => void) | null) => {
    seekHandlerRef.current = fn;
  }, []);

  const seekChapter = useCallback((target: TourChapter) => {
    const def = TOUR_CHAPTERS.find((c) => c.id === target);
    if (!def) return;
    setProgressState(def.start);
    seekHandlerRef.current?.(def.start);
  }, []);

  const selectFloor = useCallback(
    (floor: FloorNumber, opts?: { jumpToChapter?: boolean }) => {
      setSelectedFloor(floor);
      setIsDefaultAutoFloor(false);
      const nextRoom =
        resolveRoomForFloor(availability, floor)?.roomNumber ?? null;
      setSelectedRoomNumber(nextRoom);

      const floorSummary = availability.floors.find((f) => f.floor === floor);
      const freeText =
        floorSummary && floorSummary.freeBeds > 0
          ? `${floorSummary.freeBeds} free bed${floorSummary.freeBeds === 1 ? "" : "s"}`
          : "no free beds";
      const roomNote =
        availability.mode === "room" && nextRoom
          ? `, selected room ${nextRoom}`
          : "";
      setAnnouncement(`Floor ${floor} selected (${freeText}${roomNote}).`);

      onFloorChange?.(floor);
      onRoomChange?.(nextRoom);

      if (opts?.jumpToChapter) {
        seekChapter("lift");
      }
    },
    [availability, onFloorChange, onRoomChange, seekChapter],
  );

  const selectRoom = useCallback(
    (roomNumber: number, opts?: { jumpToChapter?: boolean }) => {
      if (availability.mode !== "room") return;
      const roomFloor = Math.floor(roomNumber / 100) as FloorNumber;
      const room = availability.rooms.find((r) => r.roomNumber === roomNumber);
      if (roomFloor >= 1 && roomFloor <= 6) {
        setSelectedFloor(roomFloor);
        setIsDefaultAutoFloor(false);
      }
      setSelectedRoomNumber(roomNumber);
      if (room) {
        setAnnouncement(
          `Room ${room.roomNumber} (${room.sharing}-sharing, ${room.freeBeds} of ${room.bedCount} beds free) selected.`,
        );
      } else {
        setAnnouncement(`Room ${roomNumber} is not open yet.`);
      }
      onRoomChange?.(roomNumber);

      if (opts?.jumpToChapter) {
        seekChapter("corridor");
      }
    },
    [availability, onRoomChange, seekChapter],
  );

  const selection: TourSelection = useMemo(
    () => buildSelectionForState(availability, selectedFloor, selectedRoomNumber),
    [availability, selectedFloor, selectedRoomNumber],
  );

  const chapter = useMemo(() => chapterFromProgress(progress), [progress]);

  const value: PgTourContextValue = useMemo(
    () => ({
      availability,
      selection,
      selectedFloor,
      selectedRoomNumber,
      isDefaultAutoFloor,
      progress,
      chapter,
      liteMode,
      qualityTier,
      fallbackMode,
      announcement,
      selectFloor,
      selectRoom,
      setProgress: setProgressState,
      seekChapter,
      setLiteMode,
      setQualityTier,
      setFallbackMode,
      registerSeekHandler,
    }),
    [
      availability,
      selection,
      selectedFloor,
      selectedRoomNumber,
      isDefaultAutoFloor,
      progress,
      chapter,
      liteMode,
      qualityTier,
      fallbackMode,
      announcement,
      selectFloor,
      selectRoom,
      seekChapter,
      registerSeekHandler,
    ],
  );

  return (
    <PgTourContext.Provider value={value}>{children}</PgTourContext.Provider>
  );
}

export function usePgTourContextOptional(): PgTourContextValue | null {
  return useContext(PgTourContext);
}

export function usePgTourSelection(): PgTourContextValue {
  const ctx = useContext(PgTourContext);
  if (!ctx) {
    throw new Error(
      "usePgTourSelection must be used inside <PgTourProvider> or a child of <PgTour>.",
    );
  }
  return ctx;
}
