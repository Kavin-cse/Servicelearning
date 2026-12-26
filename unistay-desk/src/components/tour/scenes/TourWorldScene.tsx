"use client";

import { useEffect, useMemo, useRef, type MutableRefObject } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { ContactShadows } from "@react-three/drei";
import * as THREE from "three";
import {
  BED_LENGTH,
  BED_WIDTH,
  CORRIDOR_WIDTH,
  CORRIDOR_Z,
  DOOR_HEIGHT,
  DOOR_WIDTH,
  FLOOR_HEIGHT,
  LIFT_SIZE,
  LIFT_X,
  LIFT_Z,
  ROOM_BAY_WIDTH,
  ROOM_DEPTH,
  evalTourPose,
  roomCenterX,
  roomIndexFromNumber,
  type CharacterClipName,
  type TimelineTargets,
} from "@/lib/tour/timeline";
import { money } from "@/lib/format";
import {
  FLOOR_NUMBERS,
  ROOMS_PER_FLOOR,
  type FloorNumber,
  type PublicAvailability,
  type QualityTier,
} from "@/lib/tour/types";
import { ResidentCharacter } from "./ResidentCharacter";
import {
  GoldenHourSkyDome,
  LabelPlane,
  LushPlanter,
  PleatedCurtain,
  RoundedBlock,
  SelfHostedHdriLighting,
  StudyDeskCorner,
  WardrobeUnit,
  useSafeTexture,
} from "./sceneHelpers";

function InstancedCorridorLights({ doorXs }: { doorXs: number[] }) {
  const ringRef = useRef<THREE.InstancedMesh>(null);
  const bulbRef = useRef<THREE.InstancedMesh>(null);

  useEffect(() => {
    const dummy = new THREE.Object3D();
    doorXs.forEach((dx, i) => {
      if (ringRef.current) {
        dummy.position.set(dx, 2.885, CORRIDOR_Z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        ringRef.current.setMatrixAt(i, dummy.matrix);
      }
      if (bulbRef.current) {
        dummy.position.set(dx, 2.878, CORRIDOR_Z);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        bulbRef.current.setMatrixAt(i, dummy.matrix);
      }
    });
    if (ringRef.current) ringRef.current.instanceMatrix.needsUpdate = true;
    if (bulbRef.current) bulbRef.current.instanceMatrix.needsUpdate = true;
  }, [doorXs]);

  return (
    <>
      <instancedMesh ref={ringRef} args={[undefined, undefined, doorXs.length]}>
        <cylinderGeometry args={[0.11, 0.11, 0.02, 16]} />
        <meshStandardMaterial color="#d2d0c8" roughness={0.4} metalness={0.3} />
      </instancedMesh>
      <instancedMesh ref={bulbRef} args={[undefined, undefined, doorXs.length]}>
        <cylinderGeometry args={[0.08, 0.08, 0.015, 16]} />
        <meshStandardMaterial
          color="#fffef9"
          emissive="#fff2d2"
          emissiveIntensity={2.0}
        />
      </instancedMesh>
    </>
  );
}

export function TourWorldScene({
  availability,
  selectedFloor,
  selectedRoomNumber,
  progressRef,
  invalidateRef,
  orbitRef,
  qualityTier,
  onSelectRoom,
  onChapterSample,
  onLiftFloorSample,
  onSceneReady,
}: {
  availability: PublicAvailability;
  selectedFloor: FloorNumber;
  selectedRoomNumber: number | null;
  progressRef: MutableRefObject<number>;
  invalidateRef: MutableRefObject<(() => void) | null>;
  orbitRef: MutableRefObject<{ yaw: number; pitch: number }>;
  qualityTier: QualityTier;
  onSelectRoom: (roomNumber: number) => void;
  onChapterSample: (progress: number) => void;
  onLiftFloorSample?: (floor: number) => void;
  onSceneReady?: () => void;
}) {
  const { camera, invalidate } = useThree();
  const texAnisotropy = qualityTier === "high" ? 4 : qualityTier === "standard" ? 2 : 1;

  // Upgraded self-hosted WebP PBR maps from scripts/tour/build-textures.mjs + Poly Haven CC0
  const tileDiff = useSafeTexture("/tour/textures/tile_marble_diff.webp", 4, 4, true, texAnisotropy, "#e5ded1");
  const tileNor = useSafeTexture("/tour/textures/tile_marble_nor.webp", 4, 4, false, texAnisotropy, "#8080ff");
  const tileRough = useSafeTexture("/tour/textures/tile_marble_rough.webp", 4, 4, false, texAnisotropy, "#404040");
  const corridorTileDiff = useSafeTexture("/tour/textures/tile_marble_diff.webp", 18, 1.5, true, texAnisotropy, "#e2dacb");
  const corridorTileRough = useSafeTexture("/tour/textures/tile_marble_rough.webp", 18, 1.5, false, texAnisotropy, "#404040");
  const plasterDiff = useSafeTexture("/tour/textures/plaster_diff.webp", 2, 2, true, texAnisotropy, "#ece8de");
  const plasterNor = useSafeTexture("/tour/textures/plaster_nor.webp", 2, 2, false, texAnisotropy, "#8080ff");
  const concreteDiff = useSafeTexture("/tour/textures/concrete_diff.webp", 6, 1.5, true, texAnisotropy, "#cbc4b6");
  const stoneDiff = useSafeTexture("/tour/textures/stone_facade_diff.webp", 5, 1.5, true, texAnisotropy, "#c4baa6");
  const stoneNor = useSafeTexture("/tour/textures/stone_facade_nor.webp", 5, 1.5, false, texAnisotropy, "#8080ff");
  const stoneRough = useSafeTexture("/tour/textures/stone_facade_rough.webp", 5, 1.5, false, texAnisotropy, "#b0b0b0");
  const slatDiff = useSafeTexture("/tour/textures/slat_walnut_diff.webp", 4, 1, true, texAnisotropy, "#6d492d");
  const slatNor = useSafeTexture("/tour/textures/slat_walnut_nor.webp", 4, 1, false, texAnisotropy, "#8080ff");
  const slatRough = useSafeTexture("/tour/textures/slat_walnut_rough.webp", 4, 1, false, texAnisotropy, "#909090");
  const woodDiff = useSafeTexture("/tour/textures/wood_diff.webp", 1, 1, true, texAnisotropy, "#7a5132");
  const woodNor = useSafeTexture("/tour/textures/wood_nor.webp", 1, 1, false, texAnisotropy, "#8080ff");
  const woodRough = useSafeTexture("/tour/textures/wood_rough.webp", 1, 1, false, texAnisotropy, "#808080");
  const doorDiff = useSafeTexture("/tour/textures/espresso_door_diff.webp", 1, 1, true, texAnisotropy, "#3b2319");
  const doorNor = useSafeTexture("/tour/textures/espresso_door_nor.webp", 1, 1, false, texAnisotropy, "#8080ff");
  const sheet2Tex = useSafeTexture("/tour/textures/bedsheet_2sh.webp", 1.3, 2.0, true, texAnisotropy, "#b7a9be");
  const sheet3Tex = useSafeTexture("/tour/textures/bedsheet_3sh.webp", 1.3, 2.0, true, texAnisotropy, "#e8dec6");
  const fabricNor = useSafeTexture("/tour/textures/fabric_nor.webp", 2, 3, false, texAnisotropy, "#8080ff");
  const fabricRough = useSafeTexture("/tour/textures/fabric_rough.webp", 2, 3, false, texAnisotropy, "#dcdcdc");
  const graniteDiff = useSafeTexture("/tour/textures/granite_dark_diff.webp", 2, 2, true, texAnisotropy, "#333738");
  const graniteRough = useSafeTexture("/tour/textures/granite_dark_rough.webp", 2, 2, false, texAnisotropy, "#555555");
  const steelDiff = useSafeTexture("/tour/textures/brushed_steel_diff.webp", 1, 1, true, texAnisotropy, "#b4bcc0");
  const steelRough = useSafeTexture("/tour/textures/brushed_steel_rough.webp", 1, 1, false, texAnisotropy, "#606060");
  const curtainDiff = useSafeTexture("/tour/textures/curtain_pleat_diff.webp", 1, 1, true, texAnisotropy, "#faf8f3");
  const curtainNor = useSafeTexture("/tour/textures/curtain_pleat_nor.webp", 1, 1, false, texAnisotropy, "#8080ff");

  const liftCarRef = useRef<THREE.Group>(null);
  const liftOuterLeftRef = useRef<THREE.Mesh>(null);
  const liftOuterRightRef = useRef<THREE.Mesh>(null);
  const liftInnerLeftRef = useRef<THREE.Mesh>(null);
  const liftInnerRightRef = useRef<THREE.Mesh>(null);
  const selectedDoorPivotRef = useRef<THREE.Group>(null);
  const fanGroupRef = useRef<THREE.Group>(null);

  const charPosRef = useRef<[number, number, number]>([0, 0, -14.8]);
  const charYawRef = useRef<number>(0);
  const charClipRef = useRef<CharacterClipName>("idle");
  const charClipTimeRef = useRef<number>(0);

  const smoothCamPos = useRef(new THREE.Vector3(2.6, 2.35, -19.8));
  const smoothLookAt = useRef(new THREE.Vector3(0, 2.55, -8.5));
  const tmpCamPos = useRef(new THREE.Vector3());
  const tmpLookAt = useRef(new THREE.Vector3());
  const lastProgressReported = useRef(-1);
  const lastLiftFloorReported = useRef(-1);

  useEffect(() => {
    invalidateRef.current = invalidate;
    return () => {
      invalidateRef.current = null;
    };
  }, [invalidate, invalidateRef]);

  const isAggregate = availability.mode === "aggregate";
  const floorSummary =
    availability.floors.find((f) => f.floor === selectedFloor) ??
    availability.floors[0];
  const activeRoomInfo = isAggregate
    ? null
    : floorSummary.rooms.find((r) => r.roomNumber === selectedRoomNumber) ?? null;

  const isRoomConfigured = isAggregate
    ? floorSummary.bedCount > 0
    : activeRoomInfo !== null;

  const roomIdx = roomIndexFromNumber(selectedRoomNumber, selectedFloor);
  const activeDoorX = isAggregate ? roomCenterX(1) : roomCenterX(roomIdx);
  const activeFloorY = selectedFloor * FLOOR_HEIGHT;

  const doorXs = useMemo(
    () => Array.from({ length: ROOMS_PER_FLOOR }, (_, i) => roomCenterX(i)),
    [],
  );

  const targets: TimelineTargets = useMemo(
    () => ({
      floor: selectedFloor,
      roomIndex: roomIdx,
      isAggregate,
      isRoomConfigured,
    }),
    [selectedFloor, roomIdx, isAggregate, isRoomConfigured],
  );

  useEffect(() => {
    const pose = evalTourPose(progressRef.current, targets);
    smoothCamPos.current.set(...pose.camPos);
    smoothLookAt.current.set(...pose.camLookAt);
    camera.position.copy(smoothCamPos.current);
    camera.lookAt(smoothLookAt.current);
    charPosRef.current = pose.charPos;
    charYawRef.current = pose.charYaw;
    charClipRef.current = pose.charClip;
    charClipTimeRef.current = pose.charClipTime;
    invalidate();
  }, [targets, camera, invalidate, progressRef]);

  useFrame((_, rawDelta) => {
    const dt = Math.min(rawDelta, 0.05);
    const p = progressRef.current;
    const pose = evalTourPose(p, targets);

    if (Math.abs(p - lastProgressReported.current) > 0.004) {
      lastProgressReported.current = p;
      onChapterSample(p);
    }
    if (pose.displayedLiftFloor !== lastLiftFloorReported.current) {
      lastLiftFloorReported.current = pose.displayedLiftFloor;
      onLiftFloorSample?.(pose.displayedLiftFloor);
    }

    const targetCamPos = tmpCamPos.current.set(...pose.camPos);
    const targetLook = tmpLookAt.current.set(...pose.camLookAt);

    // Subtle bounded orbit / look-around inside the room chapter
    if (pose.chapter === "room" && (isRoomConfigured || isAggregate)) {
      const { yaw, pitch } = orbitRef.current;
      targetLook.x += Math.sin(yaw) * 2.1;
      targetLook.y += pitch * 1.4;
      targetCamPos.x -= Math.sin(yaw) * 0.42;
      targetCamPos.z += Math.abs(Math.sin(yaw)) * 0.16;
    }

    if (smoothCamPos.current.distanceToSquared(targetCamPos) > 6.0) {
      smoothCamPos.current.copy(targetCamPos);
      smoothLookAt.current.copy(targetLook);
    } else {
      const damp = 14;
      smoothCamPos.current.lerp(targetCamPos, 1 - Math.exp(-damp * dt));
      smoothLookAt.current.lerp(targetLook, 1 - Math.exp(-damp * dt));
    }
    camera.position.copy(smoothCamPos.current);
    camera.lookAt(smoothLookAt.current);

    if (fanGroupRef.current) {
      fanGroupRef.current.rotation.y = p * Math.PI * 18;
    }

    if (
      smoothCamPos.current.distanceToSquared(targetCamPos) > 0.0001 ||
      smoothLookAt.current.distanceToSquared(targetLook) > 0.0001
    ) {
      invalidate();
    }

    if (liftCarRef.current) {
      liftCarRef.current.position.y = pose.liftY;
    }
    const outerSlide = 0.25 + pose.liftOuterDoorOpen * 0.46;
    if (liftOuterLeftRef.current) liftOuterLeftRef.current.position.z = LIFT_Z - outerSlide;
    if (liftOuterRightRef.current) liftOuterRightRef.current.position.z = LIFT_Z + outerSlide;

    const innerSlide = 0.25 + pose.liftInnerDoorOpen * 0.46;
    if (liftInnerLeftRef.current) liftInnerLeftRef.current.position.z = -innerSlide;
    if (liftInnerRightRef.current) liftInnerRightRef.current.position.z = innerSlide;

    // Swings inward into +Z room cleanly, clearing the doorway completely
    if (selectedDoorPivotRef.current) {
      selectedDoorPivotRef.current.rotation.y = -pose.corridorDoorOpen * 1.56;
    }

    charPosRef.current = pose.charPos;
    charYawRef.current = pose.charYaw;
    charClipRef.current = pose.charClip;
    charClipTimeRef.current = pose.charClipTime;
  });

  const sharingSummary =
    floorSummary.sharingSummaries.find((s) => s.freeBeds > 0) ??
    floorSummary.sharingSummaries[0];
  const bedCount = isAggregate
    ? sharingSummary?.sharing ?? 2
    : activeRoomInfo?.bedCount ?? 0;
  const freeBeds = isAggregate
    ? Math.min(bedCount, sharingSummary?.freeBeds ?? 0)
    : activeRoomInfo?.freeBeds ?? 0;
  const rentPerBed = isAggregate
    ? sharingSummary?.rentPerBed ?? null
    : activeRoomInfo?.rentPerBed ?? null;

  const isThreeSharing = bedCount >= 3;
  // Photo-matched refined palette: muted lavender (2-sh) & warm ochre-mustard (3-sh)
  const accentColor = isThreeSharing ? "#b89352" : "#9c8ea9";
  const activeSheetTex = isThreeSharing ? sheet3Tex : sheet2Tex;
  const bedThrowColor = isThreeSharing ? "#c7b699" : "#b9b4bd";

  // Make upper floors solidly visible when outside; fade ONLY the active interior floor once camera crosses inside
  const liftDisplayLabel =
    progressRef.current < 0.285
      ? "G"
      : `${Math.min(selectedFloor, Math.max(1, selectedFloor))}`;

  const buildingWidth = 31.2;
  const buildingCenterX = 9.0; // Left face is 9.0 - 15.6 = -6.60, completely clearing the lift shaft (-8.5..-6.8)!
  const buildingDepth = 6.8;

  return (
    <>
      <color attach="background" args={["#c8dce8"]} />
      <fog attach="fog" args={["#e5dfd2", 34, 86]} />
      <GoldenHourSkyDome />
      <SelfHostedHdriLighting qualityTier={qualityTier} onReady={onSceneReady} />

      {/* Warm golden-hour directional sunlight + soft architectural fill */}
      <hemisphereLight args={["#dfe9f2", "#8e7e68", qualityTier === "lite" ? 0.85 : 0.62]} />
      <directionalLight
        position={[18, 22, -16]}
        intensity={qualityTier === "lite" ? 1.55 : 2.15}
        color="#ffe8c2"
        castShadow={qualityTier === "high"}
        shadow-mapSize={[2048, 2048]}
        shadow-camera-left={-18}
        shadow-camera-right={26}
        shadow-camera-top={24}
        shadow-camera-bottom={-14}
        shadow-camera-near={2}
        shadow-camera-far={72}
        shadow-bias={-0.0004}
        shadow-normalBias={0.03}
      />
      {/* Warm lobby recessed fill light */}
      <pointLight
        position={[-2.6, 2.75, -3.2]}
        intensity={4.2}
        distance={11}
        decay={1.45}
        color="#fff0d6"
      />
      {/* Active room interior neutral daylight + subtle warm lift/corridor wash */}
      <pointLight
        position={[activeDoorX, activeFloorY + 2.55, 2.25]}
        intensity={qualityTier === "lite" ? 4.8 : 6.4}
        distance={10}
        decay={1.35}
        color="#fff8ec"
      />
      {qualityTier !== "lite" && (
        <>
          <pointLight
            position={[activeDoorX - 3.6, activeFloorY + 2.55, CORRIDOR_Z]}
            intensity={3.0}
            distance={10}
            decay={1.55}
            color="#fff3de"
          />
          <pointLight
            position={[LIFT_X + 0.1, activeFloorY + 2.1, LIFT_Z]}
            intensity={2.4}
            distance={5.5}
            decay={1.6}
            color="#ffefd4"
          />
        </>
      )}

      {/* === 1. EXTERIOR: Street, Curb, Granite Apron, Stone Compound Wall, Gate & Greenery === */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[4, -0.08, -20.5]} receiveShadow>
        <planeGeometry args={[90, 14]} />
        <meshStandardMaterial color="#585d60" roughness={0.94} />
      </mesh>
      {/* Concrete curb along street */}
      <mesh position={[4, -0.02, -13.6]}>
        <boxGeometry args={[90, 0.12, 0.28]} />
        <meshStandardMaterial color="#c9c2b4" roughness={0.86} />
      </mesh>
      {/* Granite paved sidewalk & stilt entry walkway */}
      <mesh position={[2, -0.005, -8.8]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[48, 12.5]} />
        <meshStandardMaterial map={concreteDiff} color="#d5cec0" roughness={0.84} />
      </mesh>
      <mesh position={[0, 0.005, -9.2]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
        <planeGeometry args={[4.4, 10.6]} />
        <meshStandardMaterial map={tileDiff} color="#e2dbd0" roughness={0.55} />
      </mesh>

      {/* Stone-ashlar compound walls flanking wide entrance gate */}
      {[-9.8, 9.8].map((wx) => (
        <group key={wx} position={[wx, 0, -13.0]}>
          <RoundedBlock args={[14.8, 1.48, 0.34]} radius={0.02} position={[0, 0.74, 0]} castShadow receiveShadow>
            <meshStandardMaterial map={stoneDiff} normalMap={stoneNor} roughnessMap={stoneRough} color="#c9bfad" roughness={1} />
          </RoundedBlock>
          {/* Coping stone cap */}
          <mesh position={[0, 1.54, 0]}>
            <boxGeometry args={[15.0, 0.1, 0.42]} />
            <meshStandardMaterial color="#dfd8ca" roughness={0.78} />
          </mesh>
          {/* Subtle vertical steel louver railing sitting cleanly on top of coping cap */}
          {Array.from({ length: 18 }, (_, i) => (
            <mesh key={i} position={[-6.4 + i * 0.75, 1.82, 0]}>
              <boxGeometry args={[0.04, 0.46, 0.04]} />
              <meshStandardMaterial color="#2a2f2e" metalness={0.6} roughness={0.38} />
            </mesh>
          ))}
          <mesh position={[0, 2.04, 0]}>
            <boxGeometry args={[14.6, 0.04, 0.06]} />
            <meshStandardMaterial color="#242928" metalness={0.65} roughness={0.34} />
          </mesh>
        </group>
      ))}

      {/* Main Gate Pillars + Open Wrought-Iron Sliding Leaves + Emerald/Brass Canopy Sign */}
      <group position={[0, 0, -13.0]}>
        {[-2.45, 2.45].map((px) => (
          <group key={px} position={[px, 0, 0]}>
            <RoundedBlock args={[0.56, 2.85, 0.56]} radius={0.025} position={[0, 1.425, 0]} castShadow receiveShadow>
              <meshStandardMaterial map={stoneDiff} normalMap={stoneNor} color="#ccc2b0" roughness={0.84} />
            </RoundedBlock>
            {/* Warm brass pillar lantern cap */}
            <mesh position={[0, 2.94, 0]}>
              <boxGeometry args={[0.24, 0.16, 0.24]} />
              <meshStandardMaterial color="#fff3d1" emissive="#ffd98a" emissiveIntensity={1.2} />
            </mesh>
            <mesh position={[0, 3.04, 0]}>
              <boxGeometry args={[0.3, 0.04, 0.3]} />
              <meshStandardMaterial color="#b08b4f" metalness={0.75} roughness={0.28} />
            </mesh>
          </group>
        ))}

        {/* Open wrought-iron gate leaves tucked beside pillars */}
        {[-1, 1].map((side) => (
          <group key={side} position={[side * 2.18, 0, 0.18]} rotation={[0, side * 0.18, 0]}>
            <mesh position={[side * 0.85, 0.96, 0]}>
              <boxGeometry args={[1.65, 0.08, 0.05]} />
              <meshStandardMaterial color="#272c2b" metalness={0.6} roughness={0.35} />
            </mesh>
            <mesh position={[side * 0.85, 1.72, 0]}>
              <boxGeometry args={[1.65, 0.06, 0.05]} />
              <meshStandardMaterial color="#272c2b" metalness={0.6} roughness={0.35} />
            </mesh>
            {Array.from({ length: 10 }, (_, k) => (
              <mesh key={k} position={[side * (0.14 + k * 0.16), 0.95, 0]}>
                <boxGeometry args={[0.03, 1.72, 0.03]} />
                <meshStandardMaterial color="#2e3432" metalness={0.65} roughness={0.35} />
              </mesh>
            ))}
          </group>
        ))}

        {/* Emerald-teal + Brushed-Brass Entrance Sign Canopy */}
        <RoundedBlock args={[5.8, 0.84, 0.44]} radius={0.03} position={[0, 3.22, 0]} castShadow>
          <meshStandardMaterial color="#134e41" roughness={0.38} metalness={0.08} />
        </RoundedBlock>
        <mesh position={[0, 2.79, 0]}>
          <boxGeometry args={[5.86, 0.05, 0.48]} />
          <meshStandardMaterial color="#b08b4f" metalness={0.78} roughness={0.26} />
        </mesh>
        <LabelPlane
          lines={["UNISTAY BOYS PG", "KANMANIKE · BENGALURU"]}
          bg="#134e41"
          fg="#faf8f3"
          borderColor="#d0ae72"
          size={[5.2, 0.68]}
          position={[0, 3.22, -0.23]}
          rotation={[0, Math.PI, 0]}
        />
      </group>

      {/* Lush Street-side Planters: Palms & Bougainvillea */}
      <LushPlanter position={[-3.35, 0, -13.65]} variant="palm" potColor="#6c6963" />
      <LushPlanter position={[3.35, 0, -13.65]} variant="palm" potColor="#6c6963" />
      <LushPlanter position={[-5.4, 0, -13.55]} variant="bougainvillea" size={[1.15, 0.48, 0.56]} potColor="#8e6552" />
      <LushPlanter position={[5.4, 0, -13.55]} variant="bougainvillea" size={[1.15, 0.48, 0.56]} potColor="#8e6552" />
      {/* Background neighbourhood trees framing facade */}
      {[-11.5, 22.5].map((tx, idx) => (
        <group key={tx} position={[tx, 0, -9.5 - idx * 1.5]}>
          <mesh position={[0, 2.2, 0]}>
            <cylinderGeometry args={[0.18, 0.28, 4.4, 8]} />
            <meshStandardMaterial color="#5c4738" roughness={0.9} />
          </mesh>
          <mesh position={[0, 5.2, 0]} scale={[2.4, 2.0, 2.1]}>
            <dodecahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color="#3c6642" roughness={0.85} />
          </mesh>
          <mesh position={[1.2, 4.6, 0.6]} scale={[1.6, 1.4, 1.5]}>
            <dodecahedronGeometry args={[1, 1]} />
            <meshStandardMaterial color="#48774b" roughness={0.85} />
          </mesh>
        </group>
      ))}

      {/* === 2. BUILDING EXTERIOR (Granite Plinth Stilt + 6 Detailed Residential Storeys) === */}
      <group>
        {/* Stilt stone-ashlar columns */}
        {[-7.2, -3.4, 2.8, 7.6, 12.6, 17.6, 22.6].map((px) => (
          <RoundedBlock key={px} args={[0.48, FLOOR_HEIGHT, 0.48]} radius={0.02} position={[px, FLOOR_HEIGHT / 2, -6.0]} castShadow receiveShadow>
            <meshStandardMaterial map={stoneDiff} normalMap={stoneNor} color="#c9c0ae" roughness={0.84} />
          </RoundedBlock>
        ))}

        {/* Second emerald & brass building porch sign over the lobby glass entrance */}
        <group position={[0, 3.35, -6.22]}>
          <RoundedBlock args={[5.4, 0.62, 0.26]} radius={0.02}>
            <meshStandardMaterial color="#134e41" roughness={0.4} />
          </RoundedBlock>
          <LabelPlane
            lines={["UNISTAY BOYS PG"]}
            bg="#134e41"
            fg="#faf8f3"
            borderColor="#d0ae72"
            size={[4.8, 0.48]}
            position={[0, 0, -0.14]}
            rotation={[0, Math.PI, 0]}
          />
        </group>

        {/* Ground floor stilt deck ceiling overhang (clears lift shaft completely!) */}
        <mesh position={[buildingCenterX, FLOOR_HEIGHT, -2.5]} castShadow receiveShadow>
          <boxGeometry args={[buildingWidth, 0.24, 7.8]} />
          <meshStandardMaterial map={plasterDiff} color="#ece6da" roughness={0.82} />
        </mesh>

        {/* 6 Upper Storeys: kept solid & cohesive from exterior; only active interior floor clears when camera enters lobby */}
        {FLOOR_NUMBERS.map((f) => {
          const y = f * FLOOR_HEIGHT;
          const isActiveFloor = f === selectedFloor && progressRef.current >= 0.24;
          const wallColor = f === 1 ? "#c9c0ad" : "#e8e1d3";
          return (
            <group key={f} position={[buildingCenterX, y + FLOOR_HEIGHT / 2, 1.0]}>
              <mesh castShadow={qualityTier === "high"} receiveShadow={qualityTier === "high"}>
                <boxGeometry args={[buildingWidth, FLOOR_HEIGHT - 0.14, buildingDepth]} />
                <meshStandardMaterial
                  map={f === 1 ? stoneDiff : plasterDiff}
                  normalMap={f === 1 ? stoneNor : plasterNor}
                  color={wallColor}
                  transparent={isActiveFloor}
                  opacity={isActiveFloor ? 0.1 : 0.98}
                  roughness={0.84}
                />
              </mesh>
              {/* Overhanging concrete floor band */}
              <mesh position={[0, -FLOOR_HEIGHT / 2 + 0.1, -buildingDepth / 2 - 0.35]}>
                <boxGeometry args={[buildingWidth + 0.4, 0.2, 0.85]} />
                <meshStandardMaterial color="#ece6da" roughness={0.78} />
              </mesh>

              {/* Facade architectural bays (glass balcony railings + walnut louver privacy screens) */}
              {!isActiveFloor &&
                [-11.2, -6.2, -1.2, 3.8, 8.8, 13.0].map((bx, idx) => (
                  <group key={idx} position={[bx, 0, -buildingDepth / 2 - 0.18]}>
                    {/* Dark aluminium window frame */}
                    <mesh position={[0, 0.16, 0.08]}>
                      <boxGeometry args={[2.8, 1.78, 0.08]} />
                      <meshStandardMaterial color="#2f3536" roughness={0.45} metalness={0.35} />
                    </mesh>
                    {/* Reflective architectural glass */}
                    <mesh position={[0, 0.16, 0.03]}>
                      <boxGeometry args={[2.56, 1.56, 0.03]} />
                      <meshPhysicalMaterial
                        color="#3d5866"
                        roughness={0.08}
                        metalness={0.18}
                        reflectivity={0.9}
                      />
                    </mesh>
                    {/* Frameless glass balcony parapet */}
                    <mesh position={[0, -0.82, -0.45]}>
                      <boxGeometry args={[3.4, 0.92, 0.04]} />
                      <meshPhysicalMaterial
                        color="#b9cfd4"
                        transparent
                        opacity={0.45}
                        roughness={0.08}
                        metalness={0.1}
                      />
                    </mesh>
                    {/* Brushed-steel handrail on balcony */}
                    <mesh position={[0, -0.35, -0.45]}>
                      <boxGeometry args={[3.44, 0.045, 0.06]} />
                      <meshStandardMaterial color="#c4cbcd" metalness={0.85} roughness={0.22} />
                    </mesh>
                    {/* Vertical warm walnut louver screen flanking alternate balconies */}
                    <mesh position={[idx % 2 === 0 ? -1.45 : 1.45, 0.05, -0.36]}>
                      <boxGeometry args={[0.92, 2.75, 0.08]} />
                      <meshStandardMaterial
                        map={slatDiff}
                        normalMap={slatNor}
                        color="#8a5d38"
                        roughness={0.62}
                      />
                    </mesh>
                  </group>
                ))}

              {/* Subtle bougainvillea balcony planter strip on Floor 1 */}
              {f === 1 && !isActiveFloor && (
                <>
                  <LushPlanter position={[-9.5, -1.42, -buildingDepth / 2 - 0.52]} variant="bougainvillea" size={[1.8, 0.36, 0.42]} />
                  <LushPlanter position={[-3.2, -1.42, -buildingDepth / 2 - 0.52]} variant="bougainvillea" size={[1.8, 0.36, 0.42]} />
                </>
              )}

              {/* Subtle dark-emerald/brass floor tag on west facade corner */}
              <LabelPlane
                lines={[`F${f}`]}
                bg="#134e41"
                fg="#faf8f3"
                borderColor="#d0ae72"
                size={[1.0, 0.46]}
                position={[-14.2, 0.35, -buildingDepth / 2 - 0.14]}
                rotation={[0, Math.PI, 0]}
              />
            </group>
          );
        })}

        {/* Ground Floor Lift Doors & Lobby Interior */}
        <group>
          {/* Polished cream vitrified marble lobby floor */}
          <mesh position={[-2.2, 0.012, -3.0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow>
            <planeGeometry args={[12.8, 6.4]} />
            <meshPhysicalMaterial
              map={tileDiff}
              normalMap={tileNor}
              roughnessMap={tileRough}
              roughness={0.55}
              clearcoat={0.55}
              clearcoatRoughness={0.16}
            />
          </mesh>
          {/* Enclosed lobby ceiling + warm recessed cove strips (left edge -6.70, clears lift shaft -8.5..-6.8!) */}
          <mesh position={[-1.0, 3.04, -3.0]}>
            <boxGeometry args={[11.4, 0.14, 6.4]} />
            <meshStandardMaterial color="#f5f2eb" roughness={0.88} />
          </mesh>
          {[-4.8, -1.8, 1.2].map((cx) => (
            <mesh key={cx} position={[cx, 2.95, -3.2]}>
              <boxGeometry args={[1.6, 0.03, 0.24]} />
              <meshStandardMaterial color="#fff9ed" emissive="#ffeec8" emissiveIntensity={1.6} />
            </mesh>
          ))}

          {/* Glass storefront walls flanking the open double-glass lobby portal at x=0 */}
          {[-3.6, 3.6].map((gx) => (
            <group key={gx} position={[gx, 1.5, -5.98]}>
              <mesh>
                <boxGeometry args={[4.4, 2.9, 0.04]} />
                <meshPhysicalMaterial color="#b7cbcc" transparent opacity={0.32} roughness={0.08} />
              </mesh>
              <mesh position={[0, -1.42, 0]}>
                <boxGeometry args={[4.46, 0.1, 0.08]} />
                <meshStandardMaterial color="#38403e" metalness={0.6} roughness={0.35} />
              </mesh>
            </group>
          ))}

          {/* Rich vertical walnut wood-slat accent wall with emerald & brass inlay lines */}
          <group position={[-1.8, 1.52, -0.2]}>
            <mesh>
              <boxGeometry args={[10.4, 3.02, 0.18]} />
              <meshStandardMaterial
                map={slatDiff}
                normalMap={slatNor}
                roughnessMap={slatRough}
                color="#7c5230"
                roughness={0.9}
              />
            </mesh>
            {/* Emerald vertical inlay stripe */}
            <mesh position={[-1.4, 0, -0.1]}>
              <boxGeometry args={[0.11, 3.02, 0.025]} />
              <meshStandardMaterial color="#134e41" roughness={0.38} />
            </mesh>
            {/* Brushed brass horizontal architectural inlay */}
            <mesh position={[0.4, -0.35, -0.1]}>
              <boxGeometry args={[9.6, 0.055, 0.025]} />
              <meshStandardMaterial color="#b08b4f" metalness={0.8} roughness={0.26} />
            </mesh>
          </group>

          {/* Architectural concrete planter with sculpted indoor fiddle-leaf & snake plants */}
          <LushPlanter position={[-2.6, 0, -1.25]} variant="fiddle" size={[1.15, 0.56, 0.65]} potColor="#8e8e8a" />

          {/* Lobby Reception Lift Architrave Surround (west wall facing +X) */}
          <group position={[LIFT_X + 0.88, 0, LIFT_Z]}>
            {/* Walnut slat side wall split around the 1.08m lift doorway so stainless doors & cab show cleanly! */}
            <mesh position={[-0.08, 1.52, -1.96]}>
              <boxGeometry args={[0.14, 3.04, 2.8]} />
              <meshStandardMaterial map={slatDiff} normalMap={slatNor} roughnessMap={slatRough} color="#8c5e39" roughness={0.88} />
            </mesh>
            <mesh position={[-0.08, 1.52, 2.18]}>
              <boxGeometry args={[0.14, 3.04, 3.24]} />
              <meshStandardMaterial map={slatDiff} normalMap={slatNor} roughnessMap={slatRough} color="#8c5e39" roughness={0.88} />
            </mesh>
            <mesh position={[-0.08, 2.64, 0]}>
              <boxGeometry args={[0.14, 0.8, 1.12]} />
              <meshStandardMaterial map={slatDiff} normalMap={slatNor} roughnessMap={slatRough} color="#8c5e39" roughness={0.88} />
            </mesh>
            {/* Brushed stainless door surround frame */}
            <mesh position={[0.04, 1.14, -0.58]}>
              <boxGeometry args={[0.12, 2.28, 0.14]} />
              <meshStandardMaterial map={steelDiff} roughnessMap={steelRough} color="#c3cace" metalness={0.82} roughness={0.78} />
            </mesh>
            <mesh position={[0.04, 1.14, 0.58]}>
              <boxGeometry args={[0.12, 2.28, 0.14]} />
              <meshStandardMaterial map={steelDiff} roughnessMap={steelRough} color="#c3cace" metalness={0.82} roughness={0.78} />
            </mesh>
            <mesh position={[0.04, 2.24, 0]}>
              <boxGeometry args={[0.12, 0.22, 1.3]} />
              <meshStandardMaterial map={steelDiff} roughnessMap={steelRough} color="#c3cace" metalness={0.82} roughness={0.78} />
            </mesh>
            {/* Overhead digital LED "G" indicator above lobby lift */}
            <LabelPlane
              lines={["G"]}
              bg="#121617"
              fg="#ffd57a"
              borderColor="#5a6062"
              size={[0.38, 0.2]}
              position={[0.11, 2.52, 0]}
              rotation={[0, Math.PI / 2, 0]}
            />
            {/* Glowing call button plate */}
            <mesh position={[0.04, 1.16, -0.82]}>
              <boxGeometry args={[0.04, 0.28, 0.14]} />
              <meshStandardMaterial color="#cfd5d7" metalness={0.75} roughness={0.26} />
            </mesh>
            <mesh position={[0.07, 1.2, -0.82]} rotation={[0, 0, Math.PI / 2]}>
              <cylinderGeometry args={[0.025, 0.025, 0.02, 16]} />
              <meshStandardMaterial color="#1a8a63" emissive="#27be8b" emissiveIntensity={1.6} />
            </mesh>
          </group>

          {/* Lift Shaft Masonry Enclosure behind cab */}
          <mesh position={[LIFT_X - 0.96, 11.2, LIFT_Z]}>
            <boxGeometry args={[0.25, 22.8, 2.3]} />
            <meshStandardMaterial map={concreteDiff} color="#767d7b" roughness={0.86} />
          </mesh>

          {/* Outer Brushed-Steel Lift Doors (ground lobby + selected floor) */}
          {[0, activeFloorY].map((yPos) => (
            <group key={yPos} position={[0, yPos, 0]}>
              <mesh
                ref={yPos === 0 ? liftOuterLeftRef : undefined}
                position={[LIFT_X + 0.86, 1.08, LIFT_Z - 0.25]}
              >
                <boxGeometry args={[0.055, 2.16, 0.5]} />
                <meshStandardMaterial map={steelDiff} roughnessMap={steelRough} color="#b8c0c4" metalness={0.82} roughness={0.8} />
              </mesh>
              <mesh
                ref={yPos === 0 ? liftOuterRightRef : undefined}
                position={[LIFT_X + 0.86, 1.08, LIFT_Z + 0.25]}
              >
                <boxGeometry args={[0.055, 2.16, 0.5]} />
                <meshStandardMaterial map={steelDiff} roughnessMap={steelRough} color="#b8c0c4" metalness={0.82} roughness={0.8} />
              </mesh>
            </group>
          ))}
        </group>

        {/* === 4. MOVING WALNUT & BRUSHED-STEEL PASSENGER LIFT CAB === */}
        <group ref={liftCarRef} position={[LIFT_X, 0, LIFT_Z]}>
          {/* Dark granite floor */}
          <mesh position={[0, 0.03, 0]}>
            <boxGeometry args={[LIFT_SIZE, 0.06, LIFT_SIZE]} />
            <meshStandardMaterial map={graniteDiff} roughnessMap={graniteRough} color="#2f3335" roughness={0.85} metalness={0.12} />
          </mesh>
          {/* Glowing recessed warm ceiling diffuser */}
          <mesh position={[0, 2.44, 0]}>
            <boxGeometry args={[LIFT_SIZE, 0.08, LIFT_SIZE]} />
            <meshStandardMaterial color="#fff9ef" emissive="#fff0d4" emissiveIntensity={1.1} />
          </mesh>
          {/* Warm walnut side walls with brushed-steel reveals */}
          {[-LIFT_SIZE / 2 + 0.04, LIFT_SIZE / 2 - 0.04].map((sideZ, idx) => (
            <group key={idx} position={[0, 1.24, sideZ]}>
              <mesh>
                <boxGeometry args={[LIFT_SIZE, 2.4, 0.07]} />
                <meshStandardMaterial map={woodDiff} color="#6d4b31" roughness={0.48} />
              </mesh>
              <mesh position={[0, -0.35, idx === 0 ? 0.04 : -0.04]}>
                <boxGeometry args={[LIFT_SIZE - 0.14, 0.02, 0.015]} />
                <meshStandardMaterial color="#c4cbcd" metalness={0.85} roughness={0.22} />
              </mesh>
              <mesh position={[0, 0.35, idx === 0 ? 0.04 : -0.04]}>
                <boxGeometry args={[LIFT_SIZE - 0.14, 0.02, 0.015]} />
                <meshStandardMaterial color="#c4cbcd" metalness={0.85} roughness={0.22} />
              </mesh>
            </group>
          ))}
          {/* Brushed stainless rear panel */}
          <mesh position={[-LIFT_SIZE / 2 + 0.04, 1.24, 0]}>
            <boxGeometry args={[0.07, 2.4, LIFT_SIZE]} />
            <meshStandardMaterial map={steelDiff} color="#bfc6ca" metalness={0.78} roughness={0.24} />
          </mesh>
          {/* Brushed brass handrail mounted on north side wall (clear of rear camera) */}
          <mesh position={[0, 0.94, -LIFT_SIZE / 2 + 0.14]} rotation={[0, 0, Math.PI / 2]}>
            <cylinderGeometry args={[0.02, 0.02, 1.24, 12]} />
            <meshStandardMaterial color="#b08b4f" metalness={0.88} roughness={0.22} />
          </mesh>
          {/* Illuminated floor button panel 1–6 (selected floor lights up bright emerald/gold!) */}
          <group position={[LIFT_SIZE / 2 - 0.09, 1.26, -0.6]}>
            <mesh>
              <boxGeometry args={[0.03, 0.9, 0.22]} />
              <meshStandardMaterial color="#2a2f32" metalness={0.8} roughness={0.25} />
            </mesh>
            {FLOOR_NUMBERS.map((fl) => {
              const isSelected = fl === selectedFloor;
              return (
                <mesh
                  key={fl}
                  position={[-0.02, -0.26 + (fl - 1) * 0.105, 0]}
                  rotation={[0, 0, Math.PI / 2]}
                >
                  <cylinderGeometry args={[0.025, 0.025, 0.02, 14]} />
                  <meshStandardMaterial
                    color={isSelected ? "#ffd57a" : "#70787b"}
                    emissive={isSelected ? "#f5b841" : "#222628"}
                    emissiveIntensity={isSelected ? 1.8 : 0.2}
                  />
                </mesh>
              );
            })}
          </group>
          {/* Digital overhead floor indicator inside cab */}
          <LabelPlane
            lines={[`FLOOR ${liftDisplayLabel}`, `${floorSummary.freeBeds} free`]}
            bg="#111516"
            fg="#ffd57a"
            borderColor="#b08b4f"
            size={[0.64, 0.28]}
            position={[LIFT_SIZE / 2 - 0.08, 2.24, 0]}
            rotation={[0, -Math.PI / 2, 0]}
          />
          {/* Inner brushed-steel sliding lift doors */}
          <mesh ref={liftInnerLeftRef} position={[LIFT_SIZE / 2 - 0.03, 1.08, -0.25]}>
            <boxGeometry args={[0.045, 2.16, 0.5]} />
            <meshStandardMaterial map={steelDiff} color="#b4bcc0" metalness={0.82} roughness={0.22} />
          </mesh>
          <mesh ref={liftInnerRightRef} position={[LIFT_SIZE / 2 - 0.03, 1.08, 0.25]}>
            <boxGeometry args={[0.045, 2.16, 0.5]} />
            <meshStandardMaterial map={steelDiff} color="#b4bcc0" metalness={0.82} roughness={0.22} />
          </mesh>
        </group>

        {/* === 5. ACTIVE FLOOR CORRIDOR (hidden until entering lift so exterior facade stays pristine) === */}
        <group position={[0, activeFloorY, 0]} visible={progressRef.current >= 0.22}>
          {/* Lift landing vestibule floor & ceiling (flush with -6.65 so zero slab sticks out facade) */}
          <mesh position={[-5.1, 0.015, -2.5]} receiveShadow>
            <boxGeometry args={[3.1, 0.03, 4.8]} />
            <meshPhysicalMaterial
              map={tileDiff}
              roughnessMap={tileRough}
              roughness={0.5}
              clearcoat={0.4}
            />
          </mesh>
          <mesh position={[-5.1, 2.95, -2.5]}>
            <boxGeometry args={[3.1, 0.1, 4.8]} />
            <meshStandardMaterial color="#f6f3ec" roughness={0.9} />
          </mesh>
          {/* Vestibule west & south enclosure */}
          <mesh position={[-6.65, 1.48, -1.6]}>
            <boxGeometry args={[0.14, 2.96, 2.6]} />
            <meshStandardMaterial map={plasterDiff} color="#ece6da" roughness={0.86} />
          </mesh>

          {/* Corridor polished cream vitrified tile floor */}
          <mesh position={[9.6, 0.015, CORRIDOR_Z]} receiveShadow>
            <boxGeometry args={[29.4, 0.03, CORRIDOR_WIDTH]} />
            <meshPhysicalMaterial
              map={corridorTileDiff}
              roughnessMap={corridorTileRough}
              roughness={0.52}
              clearcoat={0.48}
              clearcoatRoughness={0.18}
            />
          </mesh>
          {/* Corridor ceiling */}
          <mesh position={[9.6, 2.95, CORRIDOR_Z]}>
            <boxGeometry args={[29.4, 0.1, CORRIDOR_WIDTH + 0.28]} />
            <meshStandardMaterial color="#f7f4ee" roughness={0.9} />
          </mesh>
          {/* South corridor wall + dark charcoal skirting baseboard */}
          <mesh position={[9.6, 1.48, CORRIDOR_Z - CORRIDOR_WIDTH / 2 - 0.08]}>
            <boxGeometry args={[29.4, 2.96, 0.16]} />
            <meshStandardMaterial map={plasterDiff} normalMap={plasterNor} color="#ede8de" roughness={0.85} />
          </mesh>
          <mesh position={[9.6, 0.065, CORRIDOR_Z - CORRIDOR_WIDTH / 2 + 0.01]}>
            <boxGeometry args={[29.4, 0.11, 0.025]} />
            <meshStandardMaterial color="#3c403e" roughness={0.42} />
          </mesh>

          {/* Tall East-End Daylight Window showing warm morning sky! */}
          <group position={[24.2, 1.48, CORRIDOR_Z]}>
            <mesh>
              <boxGeometry args={[0.12, 2.96, CORRIDOR_WIDTH + 0.2]} />
              <meshStandardMaterial color="#e8e2d6" roughness={0.86} />
            </mesh>
            <mesh position={[-0.08, 0.08, 0]}>
              <boxGeometry args={[0.04, 1.65, 1.15]} />
              <meshBasicMaterial color="#e6f2fa" toneMapped={false} />
            </mesh>
            {/* Dark aluminium window mullions */}
            {[-0.58, 0, 0.58].map((mz) => (
              <mesh key={mz} position={[-0.09, 0.08, mz]}>
                <boxGeometry args={[0.05, 1.68, 0.04]} />
                <meshStandardMaterial color="#2f3536" roughness={0.4} metalness={0.5} />
              </mesh>
            ))}
            <mesh position={[-0.09, 0.08, 0]}>
              <boxGeometry args={[0.05, 0.04, 1.2]} />
              <meshStandardMaterial color="#2f3536" roughness={0.4} metalness={0.5} />
            </mesh>
          </group>

          <InstancedCorridorLights doorXs={doorXs} />

          {/* 8 Beveled Espresso-Wood Panelled Doors + Architraves + Emerald/Brass Plaques */}
          {doorXs.map((doorX, i) => {
            const roomNum = selectedFloor * 100 + i + 1;
            const roomInfo = isAggregate
              ? null
              : floorSummary.rooms.find((r) => r.roomNumber === roomNum) ?? null;
            const isSelectedDoor = isAggregate ? i === 1 : selectedRoomNumber === roomNum;
            const isConfigured = isAggregate
              ? i === 1 && floorSummary.bedCount > 0
              : roomInfo !== null;
            const sideWallW = (ROOM_BAY_WIDTH - DOOR_WIDTH) / 2;

            return (
              <group key={roomNum}>
                {/* Corridor wall sections flanking doorway */}
                <mesh position={[doorX - DOOR_WIDTH / 2 - sideWallW / 2, 1.48, -0.175]}>
                  <boxGeometry args={[sideWallW, 2.96, 0.14]} />
                  <meshStandardMaterial map={plasterDiff} normalMap={plasterNor} color="#ede8de" roughness={0.86} />
                </mesh>
                <mesh position={[doorX + DOOR_WIDTH / 2 + sideWallW / 2, 1.48, -0.175]}>
                  <boxGeometry args={[sideWallW, 2.96, 0.14]} />
                  <meshStandardMaterial map={plasterDiff} normalMap={plasterNor} color="#ede8de" roughness={0.86} />
                </mesh>
                {/* Header wall above door */}
                <mesh position={[doorX, 2.56, -0.175]}>
                  <boxGeometry args={[DOOR_WIDTH + 0.06, 0.8, 0.14]} />
                  <meshStandardMaterial map={plasterDiff} color="#ede8de" roughness={0.86} />
                </mesh>
                {/* Baseboard along flanking wall */}
                <mesh position={[doorX - DOOR_WIDTH / 2 - sideWallW / 2, 0.065, -0.255]}>
                  <boxGeometry args={[sideWallW, 0.11, 0.02]} />
                  <meshStandardMaterial color="#3c403e" roughness={0.42} />
                </mesh>
                <mesh position={[doorX + DOOR_WIDTH / 2 + sideWallW / 2, 0.065, -0.255]}>
                  <boxGeometry args={[sideWallW, 0.11, 0.02]} />
                  <meshStandardMaterial color="#3c403e" roughness={0.42} />
                </mesh>
                {/* Dark-espresso architrave door frame */}
                <mesh position={[doorX - DOOR_WIDTH / 2 - 0.035, DOOR_HEIGHT / 2, -0.24]}>
                  <boxGeometry args={[0.075, DOOR_HEIGHT + 0.08, 0.14]} />
                  <meshStandardMaterial color="#2c1912" roughness={0.5} />
                </mesh>
                <mesh position={[doorX + DOOR_WIDTH / 2 + 0.035, DOOR_HEIGHT / 2, -0.24]}>
                  <boxGeometry args={[0.075, DOOR_HEIGHT + 0.08, 0.14]} />
                  <meshStandardMaterial color="#2c1912" roughness={0.5} />
                </mesh>
                <mesh position={[doorX, DOOR_HEIGHT + 0.04, -0.24]}>
                  <boxGeometry args={[DOOR_WIDTH + 0.15, 0.08, 0.14]} />
                  <meshStandardMaterial color="#2c1912" roughness={0.5} />
                </mesh>

                        {/* Hinged Espresso Wooden Door (swings inward +Z!) */}
                <group
                  ref={isSelectedDoor ? selectedDoorPivotRef : undefined}
                  position={[doorX - DOOR_WIDTH / 2, 0, -0.14]}
                >
                  <mesh
                    position={[DOOR_WIDTH / 2, DOOR_HEIGHT / 2, 0]}
                    onClick={(e) => {
                      e.stopPropagation();
                      if (!isAggregate && roomInfo) onSelectRoom(roomNum);
                    }}
                  >
                    <boxGeometry args={[DOOR_WIDTH - 0.03, DOOR_HEIGHT, 0.055]} />
                    <meshStandardMaterial
                      map={doorDiff}
                      normalMap={doorNor}
                      color={
                        isSelectedDoor
                          ? "#ffffff"
                          : isConfigured
                            ? "#ede8e2"
                            : "#8b8f8e"
                      }
                      roughness={0.48}
                    />
                  </mesh>
                  {/* Subtle recessed vertical metallic accent inlay */}
                  <mesh position={[DOOR_WIDTH / 2, 1.84, -0.031]}>
                    <boxGeometry args={[DOOR_WIDTH - 0.24, 0.032, 0.01]} />
                    <meshStandardMaterial color="#b08b4f" metalness={0.82} roughness={0.28} />
                  </mesh>
                  {/* Brushed-steel lever handle + escutcheon lockplate */}
                  <mesh position={[DOOR_WIDTH - 0.14, 1.04, -0.038]}>
                    <boxGeometry args={[0.045, 0.18, 0.015]} />
                    <meshStandardMaterial color="#d2d7d9" metalness={0.88} roughness={0.2} />
                  </mesh>
                  <mesh position={[DOOR_WIDTH - 0.18, 1.06, -0.062]}>
                    <boxGeometry args={[0.12, 0.024, 0.042]} />
                    <meshStandardMaterial color="#dce0e2" metalness={0.88} roughness={0.2} />
                  </mesh>
                </group>

                {/* Crisp Emerald / Brass Door Plaque */}
                {!isAggregate ? (
                  <LabelPlane
                    lines={
                      roomInfo
                        ? [
                            `Room ${roomNum}`,
                            `${roomInfo.freeBeds}/${roomInfo.bedCount} free · ${roomInfo.sharing}sh`,
                            roomInfo.rentPerBed !== null
                              ? money(roomInfo.rentPerBed)
                              : "Contact",
                          ]
                        : [`Room ${roomNum}`, "Not configured"]
                    }
                    bg={isSelectedDoor ? "#134e41" : "#faf8f3"}
                    fg={isSelectedDoor ? "#faf8f3" : "#111917"}
                    accent={
                      roomInfo && roomInfo.freeBeds > 0
                        ? "#1a8a63"
                        : roomInfo
                          ? "#b08b4f"
                          : "#7a8280"
                    }
                    borderColor={isSelectedDoor ? "#d0ae72" : "rgba(17,25,23,0.16)"}
                    size={[0.92, 0.39]}
                    position={[doorX, 2.5, -0.26]}
                    rotation={[0, Math.PI, 0]}
                  />
                ) : (
                  i === 1 && (
                    <LabelPlane
                      lines={[
                        `Floor ${selectedFloor} Suite`,
                        `${floorSummary.freeBeds} free beds`,
                      ]}
                      bg="#134e41"
                      fg="#faf8f3"
                      borderColor="#d0ae72"
                      size={[1.04, 0.38]}
                      position={[doorX, 2.5, -0.26]}
                      rotation={[0, Math.PI, 0]}
                    />
                  )
                )}
              </group>
            );
          })}

          {/* === 6. PHOTO-MATCHED FURNISHED ROOM INTERIOR (Zero-Cut Walk-In!) === */}
          <group position={[activeDoorX, 0, 0]}>
            {/* Glossy Cream Vitrified Marble Tile Floor */}
            <mesh position={[0, 0.015, ROOM_DEPTH / 2 - 0.12]} receiveShadow={qualityTier === "high"}>
              <boxGeometry args={[ROOM_BAY_WIDTH, 0.03, ROOM_DEPTH]} />
              <meshPhysicalMaterial
                map={tileDiff}
                normalMap={tileNor}
                roughnessMap={tileRough}
                roughness={0.52}
                clearcoat={0.5}
                clearcoatRoughness={0.18}
              />
            </mesh>
            {/* Warm sunlit daylight floor patch pouring from the east window! */}
            <mesh
              position={[0.68, 0.032, 2.55]}
              rotation={[-Math.PI / 2, 0, -0.18]}
            >
              <planeGeometry args={[1.65, 1.55]} />
              <meshBasicMaterial
                color="#fff3d2"
                transparent
                opacity={0.18}
                depthWrite={false}
              />
            </mesh>

            {/* Baked Contact Shadows inside room */}
            {qualityTier !== "lite" && (
              <ContactShadows
                key={`cs-${bedCount}`}
                position={[0, 0.034, ROOM_DEPTH / 2 - 0.12]}
                opacity={0.34}
                scale={5.2}
                blur={2.2}
                far={2.3}
                frames={1}
                resolution={256}
              />
            )}

            {/* White Painted Ceiling */}
            <mesh position={[0, 2.95, ROOM_DEPTH / 2 - 0.12]}>
              <boxGeometry args={[ROOM_BAY_WIDTH, 0.1, ROOM_DEPTH]} />
              <meshStandardMaterial color="#f8f6f1" roughness={0.92} />
            </mesh>

            {/* West Side Wall + Skirting */}
            <mesh position={[-ROOM_BAY_WIDTH / 2 + 0.05, 1.48, ROOM_DEPTH / 2 - 0.12]}>
              <boxGeometry args={[0.1, 2.96, ROOM_DEPTH]} />
              <meshStandardMaterial map={plasterDiff} normalMap={plasterNor} color="#f0ece3" roughness={0.86} />
            </mesh>
            <mesh position={[-ROOM_BAY_WIDTH / 2 + 0.11, 0.065, ROOM_DEPTH / 2 - 0.12]}>
              <boxGeometry args={[0.02, 0.11, ROOM_DEPTH - 0.1]} />
              <meshStandardMaterial color="#e4e0d8" roughness={0.45} />
            </mesh>

            {/* East Side Wall with Sliding Aluminium Daylight Window + Security Grille + Pleated Sheer Curtains */}
            <mesh position={[ROOM_BAY_WIDTH / 2 - 0.05, 1.48, ROOM_DEPTH / 2 - 0.12]}>
              <boxGeometry args={[0.1, 2.96, ROOM_DEPTH]} />
              <meshStandardMaterial map={plasterDiff} normalMap={plasterNor} color="#f0ece3" roughness={0.86} />
            </mesh>
            <group position={[ROOM_BAY_WIDTH / 2 - 0.11, 1.56, 2.55]}>
              {/* Daylight glow pane */}
              <mesh rotation={[0, -Math.PI / 2, 0]}>
                <planeGeometry args={[1.65, 1.38]} />
                <meshBasicMaterial color="#eef6fb" toneMapped={false} />
              </mesh>
              {/* Aluminium frame rails */}
              {[0.7, -0.7].map((ry) => (
                <mesh key={ry} position={[-0.01, ry, 0]}>
                  <boxGeometry args={[0.06, 0.05, 1.72]} />
                  <meshStandardMaterial color="#dce1e3" metalness={0.5} roughness={0.35} />
                </mesh>
              ))}
              {[-0.84, 0, 0.84].map((rz) => (
                <mesh key={rz} position={[-0.01, 0, rz]}>
                  <boxGeometry args={[0.06, 1.45, 0.05]} />
                  <meshStandardMaterial color="#dce1e3" metalness={0.5} roughness={0.35} />
                </mesh>
              ))}
              {/* Subtle horizontal security grille bars */}
              {[-0.42, -0.14, 0.14, 0.42].map((gy) => (
                <mesh key={gy} position={[-0.015, gy, 0]}>
                  <boxGeometry args={[0.02, 0.015, 1.66]} />
                  <meshStandardMaterial color="#f5f5f5" metalness={0.4} roughness={0.4} />
                </mesh>
              ))}
              {/* Pleated sheer white curtains flanking daylight window */}
              <PleatedCurtain position={[-0.07, -0.1, -0.82]} width={0.42} height={2.58} map={curtainDiff} normalMap={curtainNor} />
              <PleatedCurtain position={[-0.07, -0.1, 0.82]} width={0.42} height={2.58} map={curtainDiff} normalMap={curtainNor} />
            </group>

            {/* Accent Back Wall (Muted Lavender 2-sh / Warm Ochre 3-sh) */}
            <mesh position={[0, 1.48, ROOM_DEPTH - 0.18]}>
              <boxGeometry args={[ROOM_BAY_WIDTH, 2.96, 0.12]} />
              <meshStandardMaterial
                map={plasterDiff}
                normalMap={plasterNor}
                color={accentColor}
                roughness={0.84}
              />
            </mesh>
            {/* Skirting baseboard along accent wall */}
            <mesh position={[0, 0.065, ROOM_DEPTH - 0.25]}>
              <boxGeometry args={[ROOM_BAY_WIDTH - 0.16, 0.11, 0.025]} />
              <meshStandardMaterial color="#e4e0d8" roughness={0.4} />
            </mesh>

            {/* Tall Two-Tone Cream & Walnut Wardrobe along West Wall (clear of door swing!) */}
            <WardrobeUnit
              position={[-1.38, 0.03, 1.38]}
              rotation={[0, Math.PI / 2, 0]}
              width={1.32}
              height={2.4}
              depth={0.46}
              walnutColor={isThreeSharing ? "#9f7a54" : "#6e4e35"}
            />

            {/* Wooden Study Desk + Ergonomic Chair in 2-sharing room */}
            {!isThreeSharing && (
              <StudyDeskCorner
                position={[1.34, 0.03, 1.05]}
                rotation={[0, -Math.PI / 2, 0]}
              />
            )}

            {/* Slim Neutral-White LED Tube Batten on Accent Wall */}
            <mesh position={[0, 2.34, ROOM_DEPTH - 0.27]}>
              <boxGeometry args={[1.28, 0.04, 0.04]} />
              <meshStandardMaterial color="#ffffff" emissive="#fffef7" emissiveIntensity={2.0} />
            </mesh>

            {/* Sleek 3-Blade White Ceiling Fan with Rounded Motor Hub */}
            <group ref={fanGroupRef} position={[0, 2.86, 2.2]}>
              <mesh position={[0, -0.14, 0]}>
                <cylinderGeometry args={[0.016, 0.016, 0.28, 12]} />
                <meshStandardMaterial color="#ecebe6" roughness={0.35} />
              </mesh>
              <mesh position={[0, -0.29, 0]}>
                <cylinderGeometry args={[0.105, 0.095, 0.075, 22]} />
                <meshStandardMaterial color="#f5f4f0" roughness={0.32} />
              </mesh>
              {[0, (Math.PI * 2) / 3, (Math.PI * 4) / 3].map((ang, k) => (
                <group key={k} rotation={[0, ang, 0]} position={[0, -0.29, 0]}>
                  <RoundedBlock args={[0.56, 0.014, 0.115]} radius={0.006} position={[0.35, 0, 0]}>
                    <meshStandardMaterial color="#f5f4f0" roughness={0.35} />
                  </RoundedBlock>
                </group>
              ))}
            </group>

            {/* === REAL-SCALE BEVELED TEAKWOOD BEDS + ROUNDED MATTRESSES + PLUMP PILLOWS + LOFT CABINETS === */}
            {Array.from({ length: Math.min(bedCount, 4) }, (_, idx) => {
              const count = Math.min(bedCount, 4);
              const spacing = count <= 2 ? 1.48 : 1.03;
              const bw = count >= 3 ? 0.82 : BED_WIDTH;
              const bx = (idx - (count - 1) / 2) * spacing;
              const bz = ROOM_DEPTH - 0.28 - BED_LENGTH / 2;
              const isFree = idx < freeBeds;
              const teakColor = "#7a5132";

              return (
                <group key={idx} position={[bx, 0.03, bz]}>
                  {/* 4 tapered solid teakwood legs */}
                  {[
                    [-(bw / 2 - 0.05), -(BED_LENGTH / 2 - 0.06)],
                    [bw / 2 - 0.05, -(BED_LENGTH / 2 - 0.06)],
                    [-(bw / 2 - 0.05), BED_LENGTH / 2 - 0.06],
                    [bw / 2 - 0.05, BED_LENGTH / 2 - 0.06],
                  ].map(([lx, lz], k) => (
                    <RoundedBlock key={k} args={[0.065, 0.34, 0.065]} radius={0.01} position={[lx, 0.17, lz]} castShadow>
                      <meshStandardMaterial color={teakColor} roughness={0.5} />
                    </RoundedBlock>
                  ))}

                  {/* Beveled teakwood bed frame rails */}
                  <RoundedBlock args={[bw, 0.13, BED_LENGTH]} radius={0.018} position={[0, 0.31, 0]} castShadow>
                    <meshStandardMaterial map={woodDiff} normalMap={woodNor} roughnessMap={woodRough} color="#d4b596" roughness={0.85} />
                  </RoundedBlock>

                  {/* Rounded paneled teakwood headboard */}
                  <RoundedBlock args={[bw, 0.64, 0.06]} radius={0.018} position={[0, 0.59, BED_LENGTH / 2 - 0.03]} castShadow>
                    <meshStandardMaterial map={woodDiff} normalMap={woodNor} roughnessMap={woodRough} color="#ddbda0" roughness={0.85} />
                  </RoundedBlock>

                  {/* Tailored rounded mattress with botanical/woven cotton bedsheet */}
                  <RoundedBlock
                    args={[bw - 0.06, 0.15, BED_LENGTH - 0.08]}
                    radius={0.035}
                    segments={4}
                    position={[0, 0.44, -0.02]}
                    castShadow
                  >
                    <meshStandardMaterial
                      key={isFree ? "m-free" : "m-occ"}
                      map={isFree ? activeSheetTex : undefined}
                      normalMap={fabricNor}
                      roughnessMap={fabricRough}
                      color={isFree ? "#ffffff" : "#9ba3a0"}
                      roughness={1}
                      emissive={isFree ? "#1a8a63" : "#000000"}
                      emissiveIntensity={isFree ? 0.06 : 0}
                    />
                  </RoundedBlock>

                  {/* Softly folded blanket throw across foot of bed */}
                  <RoundedBlock
                    args={[bw - 0.04, 0.045, 0.56]}
                    radius={0.02}
                    position={[0, 0.525, -BED_LENGTH / 2 + 0.42]}
                  >
                    <meshStandardMaterial color={isFree ? bedThrowColor : "#858c8a"} roughness={0.94} />
                  </RoundedBlock>

                  {/* Plump sculpted pillow (no bricks!) */}
                  <mesh
                    position={[0, 0.555, BED_LENGTH / 2 - 0.28]}
                    scale={[0.29, 0.075, 0.19]}
                  >
                    <sphereGeometry args={[1, 16, 12]} />
                    <meshStandardMaterial
                      color={isFree ? "#faf8f4" : "#adb4b1"}
                      roughness={0.9}
                    />
                  </mesh>

                  {/* Subtle emerald/brass free-bed floor accent + floating crisp rent badge (ZERO PII) */}
                  {isFree ? (
                    <>
                      <mesh position={[0, 0.012, 0]}>
                        <boxGeometry args={[bw + 0.08, 0.012, BED_LENGTH + 0.08]} />
                        <meshStandardMaterial
                          color="#1a8a63"
                          emissive="#1a8a63"
                          emissiveIntensity={0.85}
                          transparent
                          opacity={0.55}
                        />
                      </mesh>
                      <LabelPlane
                        lines={[
                          "FREE BED",
                          rentPerBed !== null ? `${money(rentPerBed)}/mo` : "Open",
                        ]}
                        bg="#134e41"
                        fg="#faf8f3"
                        accent="#27be8b"
                        borderColor="#d0ae72"
                        size={[0.68, 0.26]}
                        position={[0, 1.0, 0.08]}
                        rotation={[0, Math.PI, 0]}
                      />
                    </>
                  ) : (
                    <LabelPlane
                      lines={["OCCUPIED"]}
                      bg="#343d3a"
                      fg="#d6dcd9"
                      borderColor="rgba(255,255,255,0.18)"
                      size={[0.52, 0.18]}
                      position={[0, 0.96, 0.08]}
                      rotation={[0, Math.PI, 0]}
                    />
                  )}

                  {/* Modular bedside white switchboard plate */}
                  <RoundedBlock args={[0.18, 0.095, 0.022]} radius={0.005} position={[bw / 2 + 0.02, 0.72, BED_LENGTH / 2 + 0.02]}>
                    <meshStandardMaterial color="#f5f4f0" roughness={0.34} />
                  </RoundedBlock>

                  {/* Floating white double-door overhead loft cabinet */}
                  <group position={[0, 1.98, BED_LENGTH / 2 - 0.16]}>
                    <RoundedBlock args={[Math.min(0.76, bw - 0.04), 0.56, 0.34]} radius={0.01} castShadow>
                      <meshStandardMaterial color="#f2efe8" roughness={0.44} />
                    </RoundedBlock>
                    {/* Crisp center door seam line */}
                    <mesh position={[0, 0, -0.173]}>
                      <boxGeometry args={[0.008, 0.52, 0.006]} />
                      <meshStandardMaterial color="#cfcac0" roughness={0.6} />
                    </mesh>
                    {/* Open lower niche on 2-sharing */}
                    {!isThreeSharing && (
                      <mesh position={[0, -0.18, -0.171]}>
                        <boxGeometry args={[0.68, 0.18, 0.01]} />
                        <meshStandardMaterial color="#d8d3c9" roughness={0.65} />
                      </mesh>
                    )}
                  </group>
                </group>
              );
            })}
          </group>
        </group>
      </group>

      {/* Self-hosted upgraded articulated male resident GLB */}
      <ResidentCharacter
        posRef={charPosRef}
        yawRef={charYawRef}
        clipRef={charClipRef}
        clipTimeRef={charClipTimeRef}
        castShadow={qualityTier === "high"}
      />
    </>
  );
}
