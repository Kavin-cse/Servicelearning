import {
  ROOMS_PER_FLOOR,
  type FloorNumber,
  type TourChapter,
} from "./types";

// Pure mathematical constants — zero Three.js runtime import so unit tests stay fast & clean.
export const FLOOR_HEIGHT = 3.2;
export const CORRIDOR_Z = -1.0;
export const CORRIDOR_WIDTH = 1.65;
export const DOOR_WIDTH = 0.94;
export const DOOR_HEIGHT = 2.16;
export const BED_LENGTH = 1.92;
export const BED_WIDTH = 0.9;
export const LIFT_SIZE = 1.7;
export const LIFT_X = -7.65;
export const LIFT_Z = -3.8;
export const ROOM_DEPTH = 4.6;
export const ROOM_BAY_WIDTH = 3.4;
export const FIRST_ROOM_X = -2.2;

export function roomCenterX(roomIndexZeroBased: number): number {
  const clamped = Math.max(0, Math.min(ROOMS_PER_FLOOR - 1, roomIndexZeroBased));
  return FIRST_ROOM_X + clamped * ROOM_BAY_WIDTH;
}

export function roomIndexFromNumber(
  roomNumber: number | null,
  floor: FloorNumber,
): number {
  if (roomNumber === null) return 0;
  const idx = roomNumber - floor * 100 - 1;
  return Math.max(0, Math.min(ROOMS_PER_FLOOR - 1, idx));
}

export type CharacterClipName =
  | "idle"
  | "walk"
  | "press-button"
  | "step-in"
  | "step-out";

export interface TimelineTargets {
  floor: FloorNumber;
  roomIndex: number; // 0..7
  isAggregate: boolean;
  isRoomConfigured: boolean;
}

export interface TourPoseState {
  progress: number;
  chapter: TourChapter;
  liftY: number;
  displayedLiftFloor: number;
  liftOuterDoorOpen: number;
  liftInnerDoorOpen: number;
  corridorDoorOpen: number;
  activeFloorY: number;
  targetDoorX: number;
  charPos: [number, number, number];
  charYaw: number;
  charClip: CharacterClipName;
  charClipTime: number;
  camPos: [number, number, number];
  camLookAt: [number, number, number];
}

function clamp01(v: number): number {
  return Math.min(1, Math.max(0, v));
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * clamp01(t);
}

function smoothstep(t: number): number {
  const x = clamp01(t);
  return x * x * (3 - 2 * x);
}

function lerpAngle(a: number, b: number, t: number): number {
  const k = clamp01(t);
  let diff = ((b - a + Math.PI) % (Math.PI * 2)) - Math.PI;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return a + diff * k;
}

/**
 * Pure centripetal Catmull-Rom spline evaluator (no Three.js dependency).
 */
function evalSpline(
  points: [number, number, number][],
  rawT: number,
): [number, number, number] {
  const n = points.length;
  if (n === 0) return [0, 0, 0];
  if (n === 1) return points[0];
  const t = clamp01(rawT);
  const scaled = t * (n - 1);
  const i = Math.min(n - 2, Math.floor(scaled));
  const u = scaled - i;

  const p0 = points[Math.max(0, i - 1)];
  const p1 = points[i];
  const p2 = points[i + 1];
  const p3 = points[Math.min(n - 1, i + 2)];

  const u2 = u * u;
  const u3 = u2 * u;

  const cr = (a: number, b: number, c: number, d: number) =>
    0.5 *
    (2 * b +
      (-a + c) * u +
      (2 * a - 5 * b + 4 * c - d) * u2 +
      (-a + 3 * b - 3 * c + d) * u3);

  return [
    cr(p0[0], p1[0], p2[0], p3[0]),
    cr(p0[1], p1[1], p2[1], p3[1]),
    cr(p0[2], p1[2], p2[2], p3[2]),
  ];
}

/**
 * Optional concept render references shown ONLY inside the secondary
 * "Photo references" modal (never replacing the continuous 3D walkthrough).
 */
export const CONCEPT_PHOTO_REFS = [
  { key: "exterior", label: "Exterior Facade", src: "/tour/scenes/exterior-1600.webp" },
  { key: "lobby", label: "Reception Lobby", src: "/tour/scenes/lobby-1600.webp" },
  { key: "lift", label: "Passenger Lift", src: "/tour/scenes/lift-1600.webp" },
  { key: "corridor", label: "Floor Corridor", src: "/tour/scenes/corridor-1600.webp" },
  { key: "room-2sh", label: "2-Sharing Concept", src: "/tour/scenes/room-2sh-1600.webp" },
  { key: "room-3sh", label: "3-Sharing Concept", src: "/tour/scenes/room-3sh-1600.webp" },
] as const;

/**
 * Continuous deterministic walkthrough evaluator mapping [0..1] into one
 * seamless spatial journey with zero camera cuts or crossfades:
 *   0.00 - 0.12  Exterior: man stands outside the PG gate & walks in
 *   0.12 - 0.24  Lobby: walks across marble floor & summons passenger lift
 *   0.24 - 0.38  Lift: steps in, presses floor button, cab rises to F1-F6
 *   0.38 - 0.62  Corridor: steps out, walks past 8 doors to chosen room
 *   0.62 - 0.76  Door: hinged espresso door opens; glides inside doorway
 *   0.76 - 1.00  Room: settles inside furnished room with live bed availability
 */
export function evalTourPose(
  rawProgress: number,
  targets: TimelineTargets,
): TourPoseState {
  const p = clamp01(rawProgress);
  const targetY = targets.floor * FLOOR_HEIGHT;
  const targetDoorX = targets.isAggregate
    ? roomCenterX(1)
    : roomCenterX(targets.roomIndex);

  const gateStartZ = -14.8;
  const lobbyEntryZ = -4.6;
  const lobbyWaitX = -5.65;
  const cabCenterX = LIFT_X + 0.12;
  const doorStopX = targetDoorX - 0.56;

  // Lift floor travel window inside chapter "lift" (0.285 -> 0.345)
  const liftRiseStart = 0.285;
  const liftRiseEnd = 0.345;
  const liftRiseT = smoothstep((p - liftRiseStart) / (liftRiseEnd - liftRiseStart));
  const liftY = p < liftRiseStart ? 0 : p >= liftRiseEnd ? targetY : targetY * liftRiseT;
  const displayedLiftFloor =
    p < liftRiseStart
      ? 0 // Ground (G)
      : Math.min(
          targets.floor,
          Math.max(1, Math.round(lerp(1, targets.floor, liftRiseT))),
        );

  let chapter: TourChapter = "exterior";
  let liftOuterDoorOpen = 0;
  let liftInnerDoorOpen = 0;
  let corridorDoorOpen = 0;
  let charPos: [number, number, number] = [0, 0, gateStartZ];
  let charYaw = 0; // +Z faces into building
  let charClip: CharacterClipName = "idle";
  let charClipTime = 0;
  let camPos: [number, number, number] = [2.6, 2.35, -19.8];
  let camLookAt: [number, number, number] = [0, 2.5, -8.5];

  if (p < 0.12) {
    // 1. EXTERIOR (0.00 - 0.12): pauses briefly facing PG, then walks through open gate into porch
    chapter = "exterior";
    const u = p / 0.12;
    if (u < 0.18) {
      const k = u / 0.18;
      charPos = [0, 0, gateStartZ];
      charYaw = 0;
      charClip = "idle";
      charClipTime = k * 1.4;
    } else {
      const k = (u - 0.18) / 0.82;
      charPos = [0, 0, lerp(gateStartZ, lobbyEntryZ, k)];
      charYaw = 0;
      charClip = "walk";
      charClipTime = k * 3.1;
    }
    const s = smoothstep(u);
    camPos = evalSpline(
      [
        [3.1, 2.15, -21.2],
        [2.2, 1.98, -16.8],
        [1.35, 1.78, -11.4],
        [0.85, 1.68, -6.9],
      ],
      s,
    );
    camLookAt = evalSpline(
      [
        [0, 2.35, -8.5],
        [0, 2.05, -6.2],
        [0, 1.72, -3.5],
        [-1.0, 1.42, -3.6],
      ],
      s,
    );
  } else if (p < 0.24) {
    // 2. LOBBY (0.12 - 0.24): walks across polished marble lobby, calls lift, doors slide open
    chapter = "lobby";
    const u = (p - 0.12) / 0.12;
    if (u < 0.56) {
      const k = u / 0.56;
      charPos = [
        lerp(0, lobbyWaitX, k),
        0,
        lerp(lobbyEntryZ, LIFT_Z, smoothstep(k)),
      ];
      charYaw = lerpAngle(0, -Math.PI / 2, clamp01(k / 0.28));
      charClip = "walk";
      charClipTime = k * 2.2;
    } else if (u < 0.8) {
      const k = (u - 0.56) / 0.24;
      charPos = [lobbyWaitX, 0, LIFT_Z];
      charYaw = -Math.PI / 2;
      charClip = "press-button";
      charClipTime = k * 1.0;
    } else {
      const k = (u - 0.8) / 0.2;
      charPos = [lobbyWaitX, 0, LIFT_Z];
      charYaw = -Math.PI / 2;
      charClip = "idle";
      charClipTime = k * 0.6;
      liftOuterDoorOpen = smoothstep(k);
      liftInnerDoorOpen = smoothstep(k);
    }

    const s = smoothstep(u);
    camPos = evalSpline(
      [
        [0.85, 1.68, -6.9],
        [-1.2, 1.66, -4.6],
        [-2.75, 1.64, -2.55],
        [-3.25, 1.6, -2.4],
      ],
      s,
    );
    camLookAt = evalSpline(
      [
        [-1.0, 1.42, -3.6],
        [-4.2, 1.38, LIFT_Z],
        [-6.6, 1.38, LIFT_Z],
        [-7.2, 1.42, LIFT_Z],
      ],
      s,
    );
  } else if (p < 0.38) {
    // 3. LIFT (0.24 - 0.38): steps inside walnut/steel cab, presses floor button, rises smoothly, opens on F{n}
    chapter = "lift";
    const u = (p - 0.24) / 0.14;
    if (u < 0.2) {
      const k = u / 0.2;
      charPos = [lerp(lobbyWaitX, cabCenterX, k), 0, LIFT_Z];
      charYaw = -Math.PI / 2;
      charClip = "step-in";
      charClipTime = k * 1.0;
      liftOuterDoorOpen = 1 - smoothstep(clamp01(k * 1.15));
      liftInnerDoorOpen = 1 - smoothstep(clamp01(k * 1.15));
    } else if (u < 0.36) {
      const k = (u - 0.2) / 0.16;
      charPos = [cabCenterX, 0, LIFT_Z];
      charYaw = lerpAngle(-Math.PI / 2, Math.PI / 2, smoothstep(k));
      charClip = "press-button";
      charClipTime = k * 1.0;
    } else if (u < 0.78) {
      const k = (u - 0.36) / 0.42;
      charPos = [cabCenterX, liftY, LIFT_Z];
      charYaw = Math.PI / 2;
      charClip = "idle";
      charClipTime = k * 1.6;
    } else {
      const k = (u - 0.78) / 0.22;
      charPos = [cabCenterX, targetY, LIFT_Z];
      charYaw = Math.PI / 2;
      charClip = "idle";
      charClipTime = 1.6 + k * 0.6;
      liftOuterDoorOpen = smoothstep(k);
      liftInnerDoorOpen = smoothstep(k);
    }

    const inCabT = smoothstep(clamp01(u / 0.24));
    camPos = [
      lerp(-3.25, LIFT_X - 0.56, inCabT),
      liftY + lerp(1.6, 1.62, inCabT),
      lerp(-2.4, LIFT_Z + 0.42, inCabT),
    ];
    camLookAt = [
      lerp(-7.2, LIFT_X + 0.85, inCabT),
      liftY + lerp(1.42, 1.45, inCabT),
      lerp(LIFT_Z, LIFT_Z - 0.14, inCabT),
    ];
  } else if (p < 0.62) {
    // 4. CORRIDOR (0.38 - 0.62): steps out onto selected floor, walks past 8 doors, pauses facing target door
    chapter = "corridor";
    const u = (p - 0.38) / 0.24;
    if (u < 0.16) {
      const k = u / 0.16;
      liftOuterDoorOpen = 1 - smoothstep(k);
      liftInnerDoorOpen = 1 - smoothstep(k);
      charPos = [
        lerp(cabCenterX, -4.75, k),
        targetY,
        lerp(LIFT_Z, CORRIDOR_Z, smoothstep(k)),
      ];
      charYaw = lerpAngle(Math.PI / 2, Math.PI / 3, k);
      charClip = "step-out";
      charClipTime = k * 1.0;

      camPos = [
        lerp(LIFT_X - 0.56, -6.1, smoothstep(k)),
        targetY + 1.58,
        lerp(LIFT_Z + 0.42, CORRIDOR_Z - 0.12, smoothstep(k)),
      ];
      camLookAt = [
        lerp(LIFT_X + 0.85, -2.5, smoothstep(k)),
        targetY + 1.36,
        CORRIDOR_Z,
      ];
    } else if (u < 0.88) {
      const k = (u - 0.16) / 0.72;
      const walkX = lerp(-4.75, doorStopX, k);
      charPos = [walkX, targetY, CORRIDOR_Z];
      charYaw = lerpAngle(Math.PI / 3, Math.PI / 2, clamp01(k * 5));
      charClip = "walk";
      charClipTime = k * Math.max(1.2, (doorStopX + 4.75) * 0.55);

      camPos = [walkX - 2.35, targetY + 1.56, CORRIDOR_Z - 0.1];
      camLookAt = [walkX + 2.8, targetY + 1.36, CORRIDOR_Z + 0.24];
    } else {
      const k = (u - 0.88) / 0.12;
      charPos = [doorStopX, targetY, CORRIDOR_Z];
      charYaw = lerpAngle(Math.PI / 2, 0, smoothstep(k));
      charClip = "idle";
      charClipTime = k * 0.5;

      camPos = [
        lerp(doorStopX - 2.15, targetDoorX - 1.15, smoothstep(k)),
        targetY + 1.6,
        lerp(CORRIDOR_Z - 0.14, CORRIDOR_Z - 0.34, smoothstep(k)),
      ];
      camLookAt = [
        lerp(doorStopX + 2.8, targetDoorX, smoothstep(k)),
        targetY + 1.34,
        0.05,
      ];
    }
  } else if (p < 0.76) {
    // 5. DOOR (0.62 - 0.76): hinged espresso door opens inward; man steps aside & camera glides cleanly inside
    chapter = "door";
    const u = (p - 0.62) / 0.14;
    const canEnter = targets.isRoomConfigured || targets.isAggregate;
    // Open door completely early so the camera glides cleanly inside with zero leaf blocking the frame
    corridorDoorOpen = canEnter ? smoothstep(clamp01(u * 2.4)) : 0;

    if (canEnter) {
      if (u < 0.34) {
        const k = u / 0.34;
        charPos = [doorStopX, targetY, CORRIDOR_Z];
        charYaw = 0;
        charClip = "press-button";
        charClipTime = k * 0.85;
      } else {
        const k = (u - 0.34) / 0.66;
        charPos = [
          lerp(doorStopX, targetDoorX - 1.05, k),
          targetY,
          lerp(CORRIDOR_Z, -0.35, k),
        ];
        charYaw = lerpAngle(0, 0.55, k);
        charClip = "step-in";
        charClipTime = k * 1.0;
      }
      const s = smoothstep(u);
      camPos = evalSpline(
        [
          [targetDoorX - 0.32, targetY + 1.56, CORRIDOR_Z - 0.35],
          [targetDoorX, targetY + 1.52, -0.45],
          [targetDoorX, targetY + 1.48, 0.22],
          [targetDoorX, targetY + 1.44, 0.38],
        ],
        s,
      );
      camLookAt = evalSpline(
        [
          [targetDoorX + 0.04, targetY + 1.32, 0.4],
          [targetDoorX, targetY + 1.24, 1.9],
          [targetDoorX, targetY + 1.14, 2.85],
          [targetDoorX, targetY + 1.06, 3.15],
        ],
        s,
      );
    } else {
      // Unconfigured locked room: stays cleanly outside closed espresso door
      charPos = [doorStopX, targetY, CORRIDOR_Z];
      charYaw = 0;
      charClip = "idle";
      camPos = [targetDoorX - 1.15, targetY + 1.58, CORRIDOR_Z - 0.42];
      camLookAt = [targetDoorX, targetY + 1.35, 0.0];
    }
  } else {
    // 6. ROOM (0.76 - 1.00): camera settles inside room showing beds, wardrobes, window & live availability
    chapter = "room";
    const u = (p - 0.76) / 0.24;
    const canEnter = targets.isRoomConfigured || targets.isAggregate;
    corridorDoorOpen = canEnter ? 1 : 0;

    if (canEnter) {
      charPos = [targetDoorX - 1.05, targetY, -0.35];
      charYaw = 0.55;
      charClip = "idle";
      charClipTime = u * 2.4;

      const s = smoothstep(u);
      camPos = evalSpline(
        [
          [targetDoorX, targetY + 1.44, 0.38],
          [targetDoorX - 0.04, targetY + 1.44, 0.32],
          [targetDoorX, targetY + 1.44, 0.24],
        ],
        s,
      );
      camLookAt = evalSpline(
        [
          [targetDoorX, targetY + 1.06, 3.15],
          [targetDoorX + 0.04, targetY + 1.06, 3.05],
          [targetDoorX, targetY + 1.04, 2.95],
        ],
        s,
      );
    } else {
      charPos = [doorStopX, targetY, CORRIDOR_Z];
      charYaw = 0;
      charClip = "idle";
      camPos = [targetDoorX - 1.15, targetY + 1.58, CORRIDOR_Z - 0.42];
      camLookAt = [targetDoorX, targetY + 1.35, 0.0];
    }
  }

  return {
    progress: p,
    chapter,
    liftY,
    displayedLiftFloor,
    liftOuterDoorOpen,
    liftInnerDoorOpen,
    corridorDoorOpen,
    activeFloorY: targetY,
    targetDoorX,
    charPos,
    charYaw,
    charClip,
    charClipTime,
    camPos,
    camLookAt,
  };
}
