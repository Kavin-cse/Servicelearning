import test from "node:test";
import assert from "node:assert/strict";
import {
  CONCEPT_PHOTO_REFS,
  FLOOR_HEIGHT,
  evalTourPose,
  roomCenterX,
  roomIndexFromNumber,
} from "../src/lib/tour/timeline";
import { TOUR_CHAPTERS } from "../src/lib/tour/types";

test("evalTourPose is deterministic and completely reversible", () => {
  const targets = {
    floor: 2 as const,
    roomIndex: 2,
    isAggregate: false,
    isRoomConfigured: true,
  };

  for (const ch of TOUR_CHAPTERS) {
    const mid = (ch.start + ch.end) / 2;
    const poseA = evalTourPose(mid, targets);
    const poseB = evalTourPose(mid, targets);
    assert.equal(poseA.chapter, ch.id);
    assert.deepEqual(poseA, poseB);
  }

  // Forward -> end -> rewind produces identical continuous 3D coordinates & clip times
  const p = 0.51;
  const firstPass = evalTourPose(p, targets);
  evalTourPose(0.96, targets);
  evalTourPose(0.08, targets);
  const rewindPass = evalTourPose(p, targets);
  assert.deepEqual(firstPass, rewindPass);
});

test("continuous exterior/lobby invariance and lift/corridor/room floor targeting", () => {
  const f1Ext = evalTourPose(0.04, {
    floor: 1,
    roomIndex: 0,
    isAggregate: false,
    isRoomConfigured: true,
  });
  const f6Ext = evalTourPose(0.04, {
    floor: 6,
    roomIndex: 5,
    isAggregate: false,
    isRoomConfigured: true,
  });
  assert.deepEqual(f1Ext.charPos, f6Ext.charPos);
  assert.deepEqual(f1Ext.camPos, f6Ext.camPos);

  // Lift floor indicator transitions from G (0) to chosen floor 5
  const liftBefore = evalTourPose(0.26, {
    floor: 5,
    roomIndex: 0,
    isAggregate: false,
    isRoomConfigured: true,
  });
  const liftArrived = evalTourPose(0.36, {
    floor: 5,
    roomIndex: 0,
    isAggregate: false,
    isRoomConfigured: true,
  });
  assert.equal(liftBefore.displayedLiftFloor, 0);
  assert.equal(liftArrived.displayedLiftFloor, 5);
  assert.equal(liftArrived.liftY, 5 * FLOOR_HEIGHT);

  // Open room door + camera glides cleanly inside +Z doorway
  const inRoom4 = evalTourPose(0.88, {
    floor: 4,
    roomIndex: 3,
    isAggregate: false,
    isRoomConfigured: true,
  });
  assert.equal(inRoom4.activeFloorY, 4 * FLOOR_HEIGHT);
  assert.equal(inRoom4.targetDoorX, roomCenterX(3));
  assert.equal(inRoom4.corridorDoorOpen, 1);
  assert.ok(inRoom4.camPos[2] > 0, "Camera should be inside +Z room");

  // Unconfigured locked room keeps door shut & camera outside corridor
  const locked = evalTourPose(0.7, {
    floor: 6,
    roomIndex: 7,
    isAggregate: false,
    isRoomConfigured: false,
  });
  assert.equal(locked.corridorDoorOpen, 0);
  assert.ok(locked.camPos[2] < 0, "Camera must stay outside locked door");

  // Self-hosted concept reference manifest (zero external CDN URLs)
  assert.equal(roomIndexFromNumber(203, 2), 2);
  for (const ref of CONCEPT_PHOTO_REFS) {
    assert.ok(ref.src.startsWith("/tour/scenes/"));
    assert.ok(ref.src.endsWith(".webp"));
  }
});
