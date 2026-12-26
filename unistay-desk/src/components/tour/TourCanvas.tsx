"use client";

import { useEffect, useRef, useState, type MutableRefObject } from "react";
import { Canvas, useFrame } from "@react-three/fiber";
import * as THREE from "three";
import { TourWorldScene } from "./scenes/TourWorldScene";
import type {
  FloorNumber,
  PublicAvailability,
  QualityTier,
} from "@/lib/tour/types";

/**
 * Demand-aware frame monitor: measures contiguous active frame gaps (< 120ms)
 * so idle pauses while `frameloop="demand"` sleeps never trigger false downgrades.
 */
function DemandPerformanceMonitor({
  qualityTier,
  tierPinned,
  onDowngrade,
}: {
  qualityTier: QualityTier;
  tierPinned: boolean;
  onDowngrade: (nextTier: QualityTier) => void;
}) {
  const lastFrameTs = useRef<number>(0);
  const activeGaps = useRef<number[]>([]);
  const lastDowngradeTs = useRef<number>(0);

  useFrame(() => {
    if (tierPinned || qualityTier === "lite") return;
    const now = performance.now();
    if (lastFrameTs.current > 0) {
      const gap = now - lastFrameTs.current;
      if (gap >= 8 && gap <= 120) {
        activeGaps.current.push(gap);
        if (activeGaps.current.length >= 12) {
          const avg =
            activeGaps.current.reduce((s, v) => s + v, 0) /
            activeGaps.current.length;
          activeGaps.current = [];
          if (avg > 42 && now - lastDowngradeTs.current > 4000) {
            lastDowngradeTs.current = now;
            onDowngrade(qualityTier === "high" ? "standard" : "lite");
          }
        }
      } else if (gap > 120) {
        activeGaps.current = [];
      }
    }
    lastFrameTs.current = now;
  });

  return null;
}

export default function TourCanvas({
  availability,
  selectedFloor,
  selectedRoomNumber,
  progressRef,
  invalidateRef,
  orbitRef,
  qualityTier,
  tierPinned = false,
  onAutoTierChange,
  onSelectRoom,
  onChapterSample,
  onLiftFloorSample,
  onLoadProgress,
  onSceneReady,
  onWebGLUnavailable,
}: {
  availability: PublicAvailability;
  selectedFloor: FloorNumber;
  selectedRoomNumber: number | null;
  progressRef: MutableRefObject<number>;
  invalidateRef: MutableRefObject<(() => void) | null>;
  orbitRef: MutableRefObject<{ yaw: number; pitch: number }>;
  qualityTier: QualityTier;
  tierPinned?: boolean;
  onAutoTierChange?: (nextTier: QualityTier) => void;
  onSelectRoom: (roomNumber: number) => void;
  onChapterSample: (progress: number) => void;
  onLiftFloorSample?: (floor: number) => void;
  onLoadProgress?: (pct: number) => void;
  onSceneReady?: () => void;
  onWebGLUnavailable: () => void;
}) {
  const [isMobile, setIsMobile] = useState(false);

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 768px)");
    setIsMobile(mq.matches);
    const fn = (e: MediaQueryListEvent) => setIsMobile(e.matches);
    mq.addEventListener("change", fn);
    return () => mq.removeEventListener("change", fn);
  }, []);

  useEffect(() => {
    const manager = THREE.DefaultLoadingManager;
    const prevProgress = manager.onProgress;
    const prevLoad = manager.onLoad;
    manager.onProgress = (_url, loaded, total) => {
      if (total > 0) onLoadProgress?.(Math.round((loaded / total) * 100));
    };
    manager.onLoad = () => {
      onLoadProgress?.(100);
      onSceneReady?.();
    };
    return () => {
      manager.onProgress = prevProgress;
      manager.onLoad = prevLoad;
    };
  }, [onLoadProgress, onSceneReady]);

  const maxDpr =
    qualityTier === "lite"
      ? 1
      : qualityTier === "standard"
        ? isMobile
          ? 1.25
          : 1.5
        : isMobile
          ? 1.5
          : 2;

  return (
    <Canvas
      className="pg-tour__canvas"
      dpr={[1, maxDpr]}
      frameloop="demand"
      shadows={
        qualityTier === "high" && !isMobile
          ? { type: THREE.PCFShadowMap }
          : false
      }
      camera={{
        position: [3.1, 2.15, -21.2],
        fov: isMobile ? 76 : 48,
        near: 0.1,
        far: 130,
      }}
      gl={{
        antialias: true,
        powerPreference: "default",
        toneMapping: THREE.ACESFilmicToneMapping,
        toneMappingExposure: 1.06,
      }}
      onCreated={({ gl }) => {
        if (!gl.getContext()) {
          onWebGLUnavailable();
        }
      }}
    >
      <DemandPerformanceMonitor
        qualityTier={qualityTier}
        tierPinned={tierPinned}
        onDowngrade={(next) => onAutoTierChange?.(next)}
      />
      <TourWorldScene
        availability={availability}
        selectedFloor={selectedFloor}
        selectedRoomNumber={selectedRoomNumber}
        progressRef={progressRef}
        invalidateRef={invalidateRef}
        orbitRef={orbitRef}
        qualityTier={qualityTier}
        onSelectRoom={onSelectRoom}
        onChapterSample={onChapterSample}
        onLiftFloorSample={onLiftFloorSample}
        onSceneReady={onSceneReady}
      />
    </Canvas>
  );
}
