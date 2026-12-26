import { buildPublicAvailability, emptyAvailability } from "./availability";
import type { PublicAvailability } from "./types";

const FIXTURE_TIMESTAMP = "2026-11-28T00:00:00.000Z";

/**
 * Mirrors realistic seeded PG capacity: Floor 1 full, Floor 2 & 3 with open
 * 2-sharing (Rs 12,000) and 3-sharing (Rs 9,000) beds, Floors 4-6 partially
 * configured or locked ("not open yet").
 */
export const FIXTURE_AVAILABILITY_ROOM: PublicAvailability =
  buildPublicAvailability(
    [
      // Floor 1 (full — triggers default Floor 2 auto-selection!)
      { granularity: "room", floor: 1, room_number: 101, sharing_type: 2, bed_count: 2, free_beds: 0, rent_per_bed: 12000 },
      { granularity: "room", floor: 1, room_number: 102, sharing_type: 3, bed_count: 3, free_beds: 0, rent_per_bed: 9000 },
      { granularity: "room", floor: 1, room_number: 103, sharing_type: 2, bed_count: 2, free_beds: 0, rent_per_bed: 12000 },
      { granularity: "room", floor: 1, room_number: 104, sharing_type: 3, bed_count: 3, free_beds: 0, rent_per_bed: 9000 },
      // Floor 2 (first floor with free beds: 201 full, 202 has 1 free 3-sharing, 203 has 2 free 2-sharing)
      { granularity: "room", floor: 2, room_number: 201, sharing_type: 2, bed_count: 2, free_beds: 0, rent_per_bed: 12000 },
      { granularity: "room", floor: 2, room_number: 202, sharing_type: 3, bed_count: 3, free_beds: 1, rent_per_bed: 9000 },
      { granularity: "room", floor: 2, room_number: 203, sharing_type: 2, bed_count: 2, free_beds: 2, rent_per_bed: 12000 },
      { granularity: "room", floor: 2, room_number: 204, sharing_type: 3, bed_count: 3, free_beds: 0, rent_per_bed: 9000 },
      { granularity: "room", floor: 2, room_number: 205, sharing_type: 2, bed_count: 2, free_beds: 1, rent_per_bed: 12000 },
      { granularity: "room", floor: 2, room_number: 206, sharing_type: 3, bed_count: 3, free_beds: 2, rent_per_bed: 9000 },
      // Floor 3
      { granularity: "room", floor: 3, room_number: 301, sharing_type: 2, bed_count: 2, free_beds: 1, rent_per_bed: 12000 },
      { granularity: "room", floor: 3, room_number: 302, sharing_type: 3, bed_count: 3, free_beds: 3, rent_per_bed: 9000 },
      // Floor 4
      { granularity: "room", floor: 4, room_number: 401, sharing_type: 2, bed_count: 2, free_beds: 2, rent_per_bed: 12000 },
      // Floors 5 & 6 intentionally have 0 configured rooms to test "Not open / locked" doors
    ],
    FIXTURE_TIMESTAMP,
  );

export const FIXTURE_AVAILABILITY_AGGREGATE: PublicAvailability =
  buildPublicAvailability(
    [
      { granularity: "aggregate", floor: 1, room_number: null, sharing_type: 2, bed_count: 8, free_beds: 0, rent_per_bed: 12000 },
      { granularity: "aggregate", floor: 1, room_number: null, sharing_type: 3, bed_count: 12, free_beds: 0, rent_per_bed: 9000 },
      { granularity: "aggregate", floor: 2, room_number: null, sharing_type: 2, bed_count: 8, free_beds: 3, rent_per_bed: 12000 },
      { granularity: "aggregate", floor: 2, room_number: null, sharing_type: 3, bed_count: 12, free_beds: 3, rent_per_bed: 9000 },
      { granularity: "aggregate", floor: 3, room_number: null, sharing_type: 2, bed_count: 6, free_beds: 2, rent_per_bed: 12000 },
      { granularity: "aggregate", floor: 3, room_number: null, sharing_type: 3, bed_count: 9, free_beds: 4, rent_per_bed: 9000 },
    ],
    FIXTURE_TIMESTAMP,
  );

export const FIXTURE_AVAILABILITY_FULL: PublicAvailability =
  buildPublicAvailability(
    [
      { granularity: "room", floor: 1, room_number: 101, sharing_type: 2, bed_count: 2, free_beds: 0, rent_per_bed: 12000 },
      { granularity: "room", floor: 1, room_number: 102, sharing_type: 3, bed_count: 3, free_beds: 0, rent_per_bed: 9000 },
      { granularity: "room", floor: 2, room_number: 201, sharing_type: 2, bed_count: 2, free_beds: 0, rent_per_bed: 12000 },
    ],
    FIXTURE_TIMESTAMP,
  );

export const FIXTURE_AVAILABILITY_EMPTY: PublicAvailability =
  emptyAvailability(
    "empty",
    "No beds available right now, register your interest.",
    FIXTURE_TIMESTAMP,
  );
