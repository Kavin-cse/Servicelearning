import {
  FLOOR_NUMBERS,
  type FloorNumber,
  type PublicAvailability,
  type PublicFloorSummary,
  type PublicRoomAvailability,
  type SharingSummary,
  type TourSelection,
} from "./types";

export interface RawAvailabilityRow {
  granularity: string;
  floor: number;
  room_number: number | null;
  sharing_type: number;
  bed_count: number;
  free_beds: number;
  rent_per_bed: number | null;
}

function asFloor(n: number): FloorNumber {
  const clamped = Math.min(6, Math.max(1, Math.trunc(n)));
  return clamped as FloorNumber;
}

export function buildPublicAvailability(
  rows: RawAvailabilityRow[],
  fetchedAt = new Date().toISOString(),
): PublicAvailability {
  if (!rows.length) {
    return emptyAvailability(
      "empty",
      "No beds available right now. Register your interest and we will reach out.",
      fetchedAt,
    );
  }

  const isAggregate = rows.some(
    (r) => r.granularity === "aggregate" || r.room_number === null,
  );
  const mode = isAggregate ? "aggregate" : "room";

  const rooms: PublicRoomAvailability[] = [];
  const floorMap = new Map<FloorNumber, PublicFloorSummary>();
  for (const f of FLOOR_NUMBERS) {
    floorMap.set(f, {
      floor: f,
      configuredRooms: 0,
      bedCount: 0,
      freeBeds: 0,
      sharingSummaries: [],
      rooms: [],
    });
  }

  const sharingPerFloor = new Map<FloorNumber, Map<number, SharingSummary>>();

  for (const row of rows) {
    const floor = asFloor(row.floor);
    const bedCount = Math.max(0, Number(row.bed_count) || 0);
    const freeBeds = Math.max(0, Number(row.free_beds) || 0);
    const sharing = Math.max(1, Number(row.sharing_type) || 1);
    const rentPerBed =
      row.rent_per_bed === null || row.rent_per_bed === undefined
        ? null
        : Number(row.rent_per_bed);

    const floorSummary = floorMap.get(floor)!;
    floorSummary.bedCount += bedCount;
    floorSummary.freeBeds += freeBeds;

    let fShareMap = sharingPerFloor.get(floor);
    if (!fShareMap) {
      fShareMap = new Map();
      sharingPerFloor.set(floor, fShareMap);
    }
    const existingShare = fShareMap.get(sharing);
    if (existingShare) {
      existingShare.bedCount += bedCount;
      existingShare.freeBeds += freeBeds;
      if (existingShare.rentPerBed === null && rentPerBed !== null) {
        existingShare.rentPerBed = rentPerBed;
      }
    } else {
      fShareMap.set(sharing, {
        sharing,
        bedCount,
        freeBeds,
        rentPerBed,
      });
    }

    if (mode === "room" && row.room_number !== null) {
      const room: PublicRoomAvailability = {
        floor,
        roomNumber: Number(row.room_number),
        sharing,
        bedCount,
        freeBeds,
        rentPerBed,
      };
      rooms.push(room);
      floorSummary.rooms.push(room);
      floorSummary.configuredRooms += 1;
    }
  }

  for (const f of FLOOR_NUMBERS) {
    const summary = floorMap.get(f)!;
    summary.rooms.sort((a, b) => a.roomNumber - b.roomNumber);
    const sMap = sharingPerFloor.get(f);
    summary.sharingSummaries = sMap
      ? Array.from(sMap.values()).sort((a, b) => a.sharing - b.sharing)
      : [];
    if (mode === "aggregate") {
      summary.configuredRooms = summary.bedCount > 0 ? 1 : 0;
    }
  }

  rooms.sort((a, b) => a.roomNumber - b.roomNumber);
  const floors = FLOOR_NUMBERS.map((f) => floorMap.get(f)!);
  const totalConfiguredBeds = floors.reduce((s, f) => s + f.bedCount, 0);
  const totalFreeBeds = floors.reduce((s, f) => s + f.freeBeds, 0);
  const totalConfiguredRooms =
    mode === "room" ? rooms.length : floors.filter((f) => f.bedCount > 0).length;

  const firstFreeFloor = floors.find((f) => f.freeBeds > 0);
  const firstConfiguredFloor = floors.find((f) => f.bedCount > 0);
  const defaultFloor: FloorNumber =
    firstFreeFloor?.floor ?? firstConfiguredFloor?.floor ?? 1;

  const targetFloorRooms = floorMap.get(defaultFloor)!.rooms;
  const defaultRoom =
    targetFloorRooms.find((r) => r.freeBeds > 0) ??
    targetFloorRooms[0] ??
    null;

  return {
    mode,
    floors,
    rooms,
    totalConfiguredRooms,
    totalConfiguredBeds,
    totalFreeBeds,
    defaultFloor,
    defaultRoomNumber: defaultRoom ? defaultRoom.roomNumber : null,
    hasFreeBeds: totalFreeBeds > 0,
    fetchedAt,
    message:
      totalFreeBeds === 0
        ? "No beds available right now, register your interest."
        : undefined,
  };
}

export function emptyAvailability(
  mode: "empty" | "unavailable",
  message: string,
  fetchedAt = new Date().toISOString(),
): PublicAvailability {
  return {
    mode,
    floors: FLOOR_NUMBERS.map((floor) => ({
      floor,
      configuredRooms: 0,
      bedCount: 0,
      freeBeds: 0,
      sharingSummaries: [],
      rooms: [],
    })),
    rooms: [],
    totalConfiguredRooms: 0,
    totalConfiguredBeds: 0,
    totalFreeBeds: 0,
    defaultFloor: 1,
    defaultRoomNumber: null,
    hasFreeBeds: false,
    fetchedAt,
    message,
  };
}

export function resolveRoomForFloor(
  availability: PublicAvailability,
  floor: FloorNumber,
  preferredRoomNumber?: number | null,
): PublicRoomAvailability | null {
  if (availability.mode !== "room") return null;
  const floorSummary = availability.floors.find((f) => f.floor === floor);
  if (!floorSummary || !floorSummary.rooms.length) return null;
  if (preferredRoomNumber != null) {
    const exact = floorSummary.rooms.find(
      (r) => r.roomNumber === preferredRoomNumber,
    );
    if (exact) return exact;
  }
  return (
    floorSummary.rooms.find((r) => r.freeBeds > 0) ?? floorSummary.rooms[0]
  );
}

export function buildSelectionForState(
  availability: PublicAvailability,
  floor: FloorNumber,
  roomNumber: number | null,
): TourSelection {
  const floorSummary =
    availability.floors.find((f) => f.floor === floor) ?? availability.floors[0];

  if (availability.mode === "room") {
    const room = resolveRoomForFloor(availability, floor, roomNumber);
    if (room) {
      const freeBedLabels =
        room.freeBeds > 0
          ? Array.from({ length: room.freeBeds }, (_, i) => `Bed ${i + 1}`)
          : undefined;
      return {
        floor: room.floor,
        roomNumber: room.roomNumber,
        sharing: room.sharing,
        rentPerBed: room.rentPerBed,
        freeBeds: room.freeBeds,
        bedCount: room.bedCount,
        ...(freeBedLabels ? { freeBedLabels } : {}),
      };
    }
    return {
      floor,
      roomNumber: roomNumber ?? floor * 100 + 1,
      sharing: null,
      rentPerBed: null,
      freeBeds: 0,
      bedCount: 0,
    };
  }

  const primarySharing =
    floorSummary.sharingSummaries.find((s) => s.freeBeds > 0) ??
    floorSummary.sharingSummaries[0] ??
    null;

  return {
    floor,
    roomNumber: null,
    sharing: primarySharing?.sharing ?? null,
    rentPerBed: primarySharing?.rentPerBed ?? null,
    freeBeds: floorSummary.freeBeds,
    bedCount: floorSummary.bedCount,
  };
}
