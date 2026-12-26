import test from "node:test";
import assert from "node:assert/strict";
import {
  buildPublicAvailability,
  buildSelectionForState,
  emptyAvailability,
  resolveRoomForFloor,
} from "../src/lib/tour/availability";
import {
  FIXTURE_AVAILABILITY_AGGREGATE,
  FIXTURE_AVAILABILITY_EMPTY,
  FIXTURE_AVAILABILITY_FULL,
  FIXTURE_AVAILABILITY_ROOM,
} from "../src/lib/tour/fixtures";

test("room availability computes first floor with free beds and omits zero-bed rooms", () => {
  assert.equal(FIXTURE_AVAILABILITY_ROOM.mode, "room");
  assert.equal(FIXTURE_AVAILABILITY_ROOM.defaultFloor, 2);
  assert.equal(FIXTURE_AVAILABILITY_ROOM.defaultRoomNumber, 202);
  assert.equal(FIXTURE_AVAILABILITY_ROOM.hasFreeBeds, true);
  assert.equal(FIXTURE_AVAILABILITY_ROOM.totalFreeBeds, 12);

  // Floors 5 & 6 have no configured rooms and 0 beds
  assert.equal(FIXTURE_AVAILABILITY_ROOM.floors[4].configuredRooms, 0);
  assert.equal(FIXTURE_AVAILABILITY_ROOM.floors[5].configuredRooms, 0);
  assert.equal(FIXTURE_AVAILABILITY_ROOM.floors[4].freeBeds, 0);
});

test("aggregate mode preserves zero room numbers and computes per-floor totals", () => {
  assert.equal(FIXTURE_AVAILABILITY_AGGREGATE.mode, "aggregate");
  assert.equal(FIXTURE_AVAILABILITY_AGGREGATE.rooms.length, 0);
  assert.equal(FIXTURE_AVAILABILITY_AGGREGATE.defaultFloor, 2);
  assert.equal(FIXTURE_AVAILABILITY_AGGREGATE.defaultRoomNumber, null);
  for (const floor of FIXTURE_AVAILABILITY_AGGREGATE.floors) {
    assert.equal(floor.rooms.length, 0);
  }
  const sel = buildSelectionForState(FIXTURE_AVAILABILITY_AGGREGATE, 2, 202);
  assert.equal(sel.floor, 2);
  assert.equal(sel.roomNumber, null);
  assert.equal(sel.freeBedLabels, undefined);
});

test("full and empty states provide safe registration messaging without inventing free beds", () => {
  assert.equal(FIXTURE_AVAILABILITY_FULL.hasFreeBeds, false);
  assert.equal(FIXTURE_AVAILABILITY_FULL.totalFreeBeds, 0);
  assert.match(FIXTURE_AVAILABILITY_FULL.message ?? "", /register your interest/i);

  assert.equal(FIXTURE_AVAILABILITY_EMPTY.mode, "empty");
  assert.equal(FIXTURE_AVAILABILITY_EMPTY.hasFreeBeds, false);
  assert.match(FIXTURE_AVAILABILITY_EMPTY.message ?? "", /register your interest/i);

  const errState = emptyAvailability("unavailable", "Temporarily unavailable");
  assert.equal(errState.mode, "unavailable");
  assert.equal(errState.totalConfiguredBeds, 0);
});

test("selection builder never fabricates resident or cupboard identifiers", () => {
  const sel = buildSelectionForState(FIXTURE_AVAILABILITY_ROOM, 2, 203);
  assert.deepEqual(sel, {
    floor: 2,
    roomNumber: 203,
    sharing: 2,
    rentPerBed: 12000,
    freeBeds: 2,
    bedCount: 2,
    freeBedLabels: ["Bed 1", "Bed 2"],
  });
  const room = resolveRoomForFloor(FIXTURE_AVAILABILITY_ROOM, 2, 299);
  // Falls back cleanly to first room on Floor 2 with free beds (202)
  assert.equal(room?.roomNumber, 202);

  // Unconfigured rent rate falls back cleanly to null
  const custom = buildPublicAvailability([
    {
      granularity: "room",
      floor: 5,
      room_number: 501,
      sharing_type: 4,
      bed_count: 4,
      free_beds: 2,
      rent_per_bed: null,
    },
  ]);
  assert.equal(custom.defaultFloor, 5);
  assert.equal(custom.rooms[0].rentPerBed, null);
});
