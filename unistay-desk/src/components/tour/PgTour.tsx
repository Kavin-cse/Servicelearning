"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  ArrowUpRight,
  Camera,
  Compass,
  DoorOpen,
  Lock,
  RotateCcw,
  X,
} from "lucide-react";
import {
  PgTourProvider,
  usePgTourContextOptional,
  usePgTourSelection,
} from "@/lib/tour/context";
import { money } from "@/lib/format";
import { CONCEPT_PHOTO_REFS } from "@/lib/tour/timeline";
import {
  FLOOR_NUMBERS,
  ROOMS_PER_FLOOR,
  TOUR_CHAPTERS,
  type FloorNumber,
  type PgTourProps,
  type TourChapter,
  type TourSelection,
} from "@/lib/tour/types";
import { AvailabilityTable } from "./AvailabilityTable";
import "./tour.css";

gsap.registerPlugin(ScrollTrigger);

const LITE_MODE_STORAGE_KEY = "unistay_tour_lite";

const TourCanvas = dynamic(() => import("./TourCanvas"), {
  ssr: false,
  loading: () => (
    <div className="pg-tour__loader" role="status">
      <img
        src="/tour/scenes/exterior-960.webp"
        alt="Unistay Boys PG exterior concept preview"
        className="pg-tour__poster"
      />
      <div className="pg-tour__loader-badge">
        <p>Preparing interactive 3D walkthrough…</p>
      </div>
    </div>
  ),
});

function defaultEnquireHandler(_selection: TourSelection) {
  if (typeof document === "undefined") return;
  const el = document.getElementById("enquire");
  if (el) {
    el.scrollIntoView({ behavior: "smooth", block: "start" });
  }
}

function hasWebGLSupport(): boolean {
  if (typeof document === "undefined") return true;
  try {
    const canvas = document.createElement("canvas");
    return Boolean(
      canvas.getContext("webgl2") ||
        canvas.getContext("webgl") ||
        canvas.getContext("experimental-webgl"),
    );
  } catch {
    return false;
  }
}

function detectInitialQualityTier(): "high" | "standard" {
  if (typeof navigator === "undefined") return "high";
  const nav = navigator as Navigator & {
    deviceMemory?: number;
    connection?: { effectiveType?: string; saveData?: boolean };
  };
  const lowCores =
    typeof nav.hardwareConcurrency === "number" && nav.hardwareConcurrency <= 4;
  const lowMem = typeof nav.deviceMemory === "number" && nav.deviceMemory <= 4;
  const slowConn =
    nav.connection?.effectiveType === "slow-2g" ||
    nav.connection?.effectiveType === "2g" ||
    nav.connection?.effectiveType === "3g";
  return lowCores || lowMem || slowConn ? "standard" : "high";
}

function PgTourInner({
  onEnquire,
  className = "",
}: {
  onEnquire?: (selection: TourSelection) => void;
  className?: string;
}) {
  const {
    availability,
    selection,
    selectedFloor,
    selectedRoomNumber,
    chapter,
    progress,
    announcement,
    fallbackMode,
    liteMode,
    qualityTier,
    selectFloor,
    selectRoom,
    setProgress,
    seekChapter,
    setLiteMode,
    setQualityTier,
    setFallbackMode,
    registerSeekHandler,
  } = usePgTourSelection();

  const runwayRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<number>(progress);
  const invalidateRef = useRef<(() => void) | null>(null);
  const lenisRef = useRef<Lenis | null>(null);
  const tierPinnedRef = useRef<boolean>(false);
  const walkAnimRef = useRef<number | null>(null);
  const orbitRef = useRef<{ yaw: number; pitch: number }>({ yaw: 0, pitch: 0 });
  const isSelfScrollingRef = useRef<boolean>(false);
  const dragOriginRef = useRef<{ x: number; y: number; yaw: number; pitch: number } | null>(null);

  const [jsMounted, setJsMounted] = useState(false);
  const [webGLOk, setWebGLOk] = useState(true);
  const [loadPct, setLoadPct] = useState(0);
  const [sceneReady, setSceneReady] = useState(false);
  const [liftFloorDisplay, setLiftFloorDisplay] = useState<number>(0);
  const [orbitActive, setOrbitActive] = useState(false);
  const [showRoomStrip, setShowRoomStrip] = useState(false);
  const [showPhotosModal, setShowPhotosModal] = useState(false);

  const handleEnquire = useCallback(
    (sel: TourSelection) => {
      if (onEnquire) onEnquire(sel);
      else defaultEnquireHandler(sel);
    },
    [onEnquire],
  );

  // Stop any running one-click animated walk cleanly
  const cancelAnimatedWalk = useCallback(() => {
    if (walkAnimRef.current !== null) {
      cancelAnimationFrame(walkAnimRef.current);
      walkAnimRef.current = null;
    }
  }, []);

  // Reset orbit look-around whenever leaving the room chapter
  useEffect(() => {
    if (chapter !== "room") {
      if (orbitActive) setOrbitActive(false);
      orbitRef.current = { yaw: 0, pitch: 0 };
    }
  }, [chapter, orbitActive]);

  // Detect WebGL capability, reduced-motion, save-data & device tier
  useEffect(() => {
    setJsMounted(true);
    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)");
    const nav = navigator as Navigator & {
      connection?: { saveData?: boolean };
    };
    const saveData = Boolean(nav.connection?.saveData);
    const glOk = hasWebGLSupport();
    setWebGLOk(glOk);
    if (!glOk || reduced.matches || saveData) {
      setFallbackMode(true);
    }

    try {
      const savedLite = window.sessionStorage.getItem(LITE_MODE_STORAGE_KEY);
      if (savedLite === "1") {
        tierPinnedRef.current = true;
        setLiteMode(true);
        setQualityTier("lite");
      } else {
        setQualityTier(detectInitialQualityTier());
      }
    } catch {
      setQualityTier(detectInitialQualityTier());
    }

    const onReducedChange = (e: MediaQueryListEvent) => {
      if (e.matches) setFallbackMode(true);
    };
    reduced.addEventListener("change", onReducedChange);
    return () => reduced.removeEventListener("change", onReducedChange);
  }, [setFallbackMode, setLiteMode, setQualityTier]);

  // Close photo modal on Escape
  useEffect(() => {
    if (!showPhotosModal) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setShowPhotosModal(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [showPhotosModal]);

  // Wire Lenis smooth scroll + GSAP ScrollTrigger + one-click animated walk
  useEffect(() => {
    if (fallbackMode || !jsMounted || !runwayRef.current) {
      registerSeekHandler(null);
      return;
    }

    const runwayEl = runwayRef.current;
    const lenis = new Lenis({
      duration: 1.0,
      smoothWheel: true,
    });
    lenisRef.current = lenis;

    lenis.on("scroll", ScrollTrigger.update);
    const tickerCallback = (time: number) => {
      lenis.raf(time * 1000);
    };
    gsap.ticker.add(tickerCallback);
    gsap.ticker.lagSmoothing(0);

    const trigger = ScrollTrigger.create({
      trigger: runwayEl,
      start: "top top",
      end: "bottom bottom",
      scrub: true,
      invalidateOnRefresh: true,
      onUpdate: (self) => {
        progressRef.current = self.progress;
        invalidateRef.current?.();
      },
    });

    const rafRefresh = requestAnimationFrame(() => {
      ScrollTrigger.refresh();
      progressRef.current = trigger.progress;
      setProgress(trigger.progress);
      invalidateRef.current?.();
    });

    const scrollToProgressInstant = (p: number) => {
      const clamped = Math.min(1, Math.max(0, p));
      const rect = runwayEl.getBoundingClientRect();
      const docTop = window.scrollY + rect.top;
      const span = Math.max(1, runwayEl.offsetHeight - window.innerHeight);
      const targetY = docTop + clamped * span;
      progressRef.current = clamped;
      setProgress(clamped);
      isSelfScrollingRef.current = true;
      lenis.scrollTo(targetY, { immediate: true });
      ScrollTrigger.update();
      invalidateRef.current?.();
      requestAnimationFrame(() => {
        isSelfScrollingRef.current = false;
      });
    };

    const handleSeek = (targetProgress: number) => {
      cancelAnimatedWalk();
      const from = progressRef.current;
      const to = Math.min(1, Math.max(0, targetProgress));
      const distance = Math.abs(to - from);
      // Small hops snap immediately; chapter walks animate the man smoothly along the path!
      if (distance < 0.06 || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        scrollToProgressInstant(to);
        return;
      }

      const durationMs = Math.min(1800, Math.max(650, distance * 2200));
      const started = performance.now();

      const step = (now: number) => {
        const t = Math.min(1, (now - started) / durationMs);
        // Smooth cubic ease-in-out
        const eased = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
        const nextP = from + (to - from) * eased;
        scrollToProgressInstant(nextP);
        if (t < 1) {
          walkAnimRef.current = requestAnimationFrame(step);
        } else {
          walkAnimRef.current = null;
        }
      };
      walkAnimRef.current = requestAnimationFrame(step);
    };

    registerSeekHandler(handleSeek);

    const onWheelOrTouch = () => cancelAnimatedWalk();
    const onNativeScroll = () => {
      if (!isSelfScrollingRef.current) cancelAnimatedWalk();
    };
    window.addEventListener("wheel", onWheelOrTouch, { passive: true });
    window.addEventListener("touchstart", onWheelOrTouch, { passive: true });
    window.addEventListener("scroll", onNativeScroll, { passive: true });

    const onResize = () => ScrollTrigger.refresh();
    window.addEventListener("resize", onResize);

    return () => {
      cancelAnimatedWalk();
      cancelAnimationFrame(rafRefresh);
      registerSeekHandler(null);
      window.removeEventListener("wheel", onWheelOrTouch);
      window.removeEventListener("touchstart", onWheelOrTouch);
      window.removeEventListener("scroll", onNativeScroll);
      window.removeEventListener("resize", onResize);
      trigger.kill();
      gsap.ticker.remove(tickerCallback);
      lenis.destroy();
      lenisRef.current = null;
    };
  }, [fallbackMode, jsMounted, registerSeekHandler, setProgress, cancelAnimatedWalk]);

  const effectiveTier = liteMode ? "lite" : qualityTier;
  const floorSummary =
    availability.floors.find((f) => f.floor === selectedFloor) ??
    availability.floors[0];
  const isAggregate = availability.mode === "aggregate";
  const isEmptyOrError =
    availability.mode === "empty" || availability.mode === "unavailable";
  const isRoomConfigured = isAggregate
    ? floorSummary.bedCount > 0
    : selection.bedCount > 0;

  // Bounded room orbit drag handlers
  const handleCanvasPointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitActive || chapter !== "room") return;
    dragOriginRef.current = {
      x: e.clientX,
      y: e.clientY,
      yaw: orbitRef.current.yaw,
      pitch: orbitRef.current.pitch,
    };
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };

  const handleCanvasPointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!orbitActive || !dragOriginRef.current) return;
    const dx = e.clientX - dragOriginRef.current.x;
    const dy = e.clientY - dragOriginRef.current.y;
    orbitRef.current = {
      yaw: Math.max(-0.55, Math.min(0.55, dragOriginRef.current.yaw - dx * 0.004)),
      pitch: Math.max(-0.22, Math.min(0.24, dragOriginRef.current.pitch + dy * 0.003)),
    };
    invalidateRef.current?.();
  };

  const handleCanvasPointerUp = () => {
    dragOriginRef.current = null;
  };

  const chapterLabel = useMemo(() => {
    if (chapter === "lift") {
      return `Lift · ${liftFloorDisplay === 0 ? "G" : `F${liftFloorDisplay}`}`;
    }
    if (chapter === "corridor") return `Corridor · F${selectedFloor}`;
    if (chapter === "door") {
      return isAggregate
        ? `Door · F${selectedFloor}`
        : `Door · ${selectedRoomNumber ?? ""}`;
    }
    if (chapter === "room") {
      if (isAggregate) return `Floor ${selectedFloor} Suite`;
      if (selectedRoomNumber) {
        return `Room ${selectedRoomNumber} · ${selection.sharing ?? 0}-sh`;
      }
    }
    return TOUR_CHAPTERS.find((c) => c.id === chapter)?.label ?? "Exterior";
  }, [chapter, liftFloorDisplay, selectedFloor, isAggregate, selectedRoomNumber, selection.sharing]);

  // Keyboard Left/Right navigation across rooms
  const onRoomKeyDown = (e: React.KeyboardEvent, idx: number) => {
    if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
    e.preventDefault();
    const delta = e.key === "ArrowRight" ? 1 : -1;
    const container = e.currentTarget.parentElement;
    for (let step = 1; step <= ROOMS_PER_FLOOR; step++) {
      const nextIdx = (idx + delta * step + ROOMS_PER_FLOOR) % ROOMS_PER_FLOOR;
      const candidateNum = selectedFloor * 100 + nextIdx + 1;
      if (floorSummary.rooms.some((r) => r.roomNumber === candidateNum)) {
        selectRoom(candidateNum, { jumpToChapter: !fallbackMode });
        container
          ?.querySelector<HTMLButtonElement>(`button[data-room="${candidateNum}"]`)
          ?.focus();
        break;
      }
    }
  };

  const quickChapters: readonly { id: TourChapter; label: string }[] = [
    { id: "exterior", label: "Exterior" },
    { id: "lobby", label: "Lobby" },
    { id: "lift", label: "Lift" },
    { id: "corridor", label: "Corridor" },
    { id: "room", label: "Room" },
  ];

  return (
    <div
      className={`pg-tour ${fallbackMode ? "pg-tour--fallback" : ""} ${liteMode ? "pg-tour--lite" : ""} ${className}`.trim()}
      role="region"
      aria-label="Interactive 3D PG walkthrough and room availability"
      data-js={jsMounted ? "1" : undefined}
      data-chapter={chapter}
      data-mode={availability.mode}
      data-tier={effectiveTier}
      data-progress={Math.round(progress * 100)}
    >
      <div className="pg-tour__sr-only" aria-live="polite" aria-atomic="true">
        {announcement}
      </div>

      <noscript>
        <div className="pg-tour__fallback-panel">
          <p className="pg-tour__hint">
            Interactive 3D walkthrough requires JavaScript. Full floor and room
            availability is shown below without JavaScript.
          </p>
        </div>
      </noscript>

      {fallbackMode ? (
        <div className="pg-tour__fallback-shell">
          <div className="pg-tour__fallback-card">
            <div className="pg-tour__fallback-media">
              <img
                src={
                  (selection.sharing ?? 3) === 2
                    ? "/tour/scenes/room-2sh-1600.webp"
                    : "/tour/scenes/room-3sh-1600.webp"
                }
                alt="Illustrative PG room concept render"
                width={1344}
                height={756}
              />
            </div>
            <div className="pg-tour__fallback-body">
              <div className="pg-tour__chapter-bar">
                <span className="pg-tour__chapter-pill">
                  Accessible 2D Floor &amp; Room Explorer
                </span>
                {webGLOk && (
                  <button
                    type="button"
                    className="pg-tour__control-btn"
                    onClick={() => setFallbackMode(false)}
                  >
                    <RotateCcw size={14} aria-hidden="true" />
                    <span>Open 3D walkthrough</span>
                  </button>
                )}
              </div>

              <div className="pg-tour__floor-selector" role="group" aria-label="Select floor">
                {FLOOR_NUMBERS.map((floor) => {
                  const f = availability.floors.find((x) => x.floor === floor);
                  const free = f?.freeBeds ?? 0;
                  const active = selectedFloor === floor;
                  return (
                    <button
                      key={floor}
                      type="button"
                      className={`pg-tour__floor-btn ${active ? "is-active" : ""}`}
                      onClick={() => selectFloor(floor)}
                      aria-pressed={active}
                    >
                      <span>F{floor}</span>
                      <small>{free} free</small>
                    </button>
                  );
                })}
              </div>

              {!isAggregate && !isEmptyOrError && (
                <div
                  className="pg-tour__room-selector"
                  role="group"
                  aria-label={`Rooms on floor ${selectedFloor}`}
                >
                  {Array.from({ length: ROOMS_PER_FLOOR }, (_, i) => {
                    const roomNum = selectedFloor * 100 + i + 1;
                    const info = floorSummary.rooms.find((r) => r.roomNumber === roomNum);
                    const active = selectedRoomNumber === roomNum;
                    return (
                      <button
                        key={roomNum}
                        type="button"
                        data-room={roomNum}
                        disabled={!info}
                        className={`pg-tour__room-btn ${active ? "is-active" : ""} ${!info ? "is-locked" : ""}`}
                        onClick={() => selectRoom(roomNum)}
                        onKeyDown={(e) => onRoomKeyDown(e, i)}
                        aria-pressed={active}
                      >
                        <span>{roomNum}</span>
                        <small>{info ? `${info.freeBeds}/${info.bedCount}` : "Locked"}</small>
                      </button>
                    );
                  })}
                </div>
              )}

              <div>
                <h3>
                  {isAggregate
                    ? `Floor ${selectedFloor} · ${selection.freeBeds} free beds`
                    : selectedRoomNumber
                      ? `Room ${selectedRoomNumber} · ${selection.sharing ?? 0}-sharing`
                      : `Floor ${selectedFloor}`}
                </h3>
                <p className="pg-tour__hint">
                  {isAggregate
                    ? "See the table below for prices by sharing type."
                    : selection.rentPerBed !== null
                      ? `${money(selection.rentPerBed)} / bed / month (all-inclusive)`
                      : availability.message ?? "Select a configured floor or room."}
                </p>
              </div>

              <div className="pg-tour__bed-diagram">
                {isAggregate ? (
                  floorSummary.sharingSummaries.map((summary) => (
                    <div className="pg-tour__bed-chip" key={summary.sharing}>
                      <span>{summary.sharing}-sharing</span>
                      <strong>
                        {summary.freeBeds} / {summary.bedCount} free
                      </strong>
                    </div>
                  ))
                ) : selection.bedCount > 0 ? (
                  Array.from({ length: selection.bedCount }, (_, idx) => {
                    const isFree = idx < selection.freeBeds;
                    return (
                      <div
                        key={idx}
                        className={`pg-tour__bed-chip ${isFree ? "is-free" : "is-occupied"}`}
                      >
                        <span>Bed {idx + 1}</span>
                        <strong>
                          {isFree
                            ? `Free${selection.rentPerBed ? ` · ${money(selection.rentPerBed)}` : ""}`
                            : "Occupied"}
                        </strong>
                      </div>
                    );
                  })
                ) : (
                  <p className="pg-tour__hint">
                    No configured beds in this room yet.
                  </p>
                )}
              </div>

              <button
                type="button"
                className="pg-tour__enquire-btn"
                onClick={() => handleEnquire(selection)}
              >
                Register your interest for this {isAggregate ? "floor" : "room"}
                <ArrowUpRight size={15} aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      ) : (
        <div ref={runwayRef} className="pg-tour__runway">
          <div className="pg-tour__viewport">
            <div
              className={`pg-tour__canvas-wrap ${orbitActive && chapter === "room" ? "is-orbiting" : ""}`}
              onPointerDown={handleCanvasPointerDown}
              onPointerMove={handleCanvasPointerMove}
              onPointerUp={handleCanvasPointerUp}
              onPointerCancel={handleCanvasPointerUp}
              onDoubleClick={() => {
                if (chapter === "room") {
                  orbitRef.current = { yaw: 0, pitch: 0 };
                  invalidateRef.current?.();
                }
              }}
            >
              {!sceneReady && (
                <div className="pg-tour__loader" role="status">
                  <img
                    src="/tour/scenes/exterior-960.webp"
                    alt="Unistay Boys PG exterior preview"
                    className="pg-tour__poster"
                  />
                  <div className="pg-tour__loader-badge">
                    <p>Loading 3D walkthrough… {loadPct}%</p>
                    <div className="pg-tour__progress-track">
                      <div
                        className="pg-tour__progress-fill"
                        style={{ width: `${Math.max(12, loadPct)}%` }}
                      />
                    </div>
                  </div>
                </div>
              )}
              <TourCanvas
                availability={availability}
                selectedFloor={selectedFloor}
                selectedRoomNumber={selectedRoomNumber}
                progressRef={progressRef}
                invalidateRef={invalidateRef}
                orbitRef={orbitRef}
                qualityTier={effectiveTier}
                tierPinned={tierPinnedRef.current}
                onAutoTierChange={(nextTier) => {
                  setQualityTier(nextTier);
                  if (nextTier === "lite") setLiteMode(true);
                }}
                onSelectRoom={(roomNum) =>
                  selectRoom(roomNum, { jumpToChapter: true })
                }
                onChapterSample={setProgress}
                onLiftFloorSample={setLiftFloorDisplay}
                onLoadProgress={setLoadPct}
                onSceneReady={() => setSceneReady(true)}
                onWebGLUnavailable={() => {
                  setWebGLOk(false);
                  setFallbackMode(true);
                }}
              />
              <div className="pg-tour__vignette" aria-hidden="true" />
            </div>

            {/* Locked/unconfigured room banner */}
            {(chapter === "door" || chapter === "room") &&
              !isRoomConfigured &&
              !isEmptyOrError && (
                <div className="pg-tour__locked-banner" role="status">
                  <Lock size={14} aria-hidden="true" />
                  <span>
                    Room {selectedRoomNumber} is not yet configured · select another room
                  </span>
                </div>
              )}

            {/* Room look-around toggle (only in Room chapter when open) */}
            {chapter === "room" && isRoomConfigured && (
              <div className="pg-tour__context-bar">
                <button
                  type="button"
                  className={`pg-tour__context-pill ${orbitActive ? "is-active" : ""}`}
                  onClick={() => {
                    setOrbitActive((v) => {
                      if (v) {
                        orbitRef.current = { yaw: 0, pitch: 0 };
                        invalidateRef.current?.();
                      }
                      return !v;
                    });
                  }}
                  aria-pressed={orbitActive}
                >
                  <Compass size={15} aria-hidden="true" />
                  <span>{orbitActive ? "Drag to look · Done" : "Look around"}</span>
                </button>
              </div>
            )}

            {/* Slim Floating Glass HUD */}
            <div className="pg-tour__hud">
              <div className="pg-tour__hud-top">
                <div className="pg-tour__status-pill">
                  <span className="pg-tour__live-dot" aria-hidden="true" />
                  <span className="pg-tour__chapter-label">{chapterLabel}</span>
                  <span className="pg-tour__mini-progress" aria-hidden="true">
                    <span
                      style={{
                        transform: `scaleX(${Math.max(0.03, progress).toFixed(3)})`,
                      }}
                    />
                  </span>
                </div>

                <div className="pg-tour__top-actions">
                  <span className="pg-tour__model-chip">
                    Illustrative 3D model
                  </span>
                  <button
                    type="button"
                    className="pg-tour__top-btn"
                    onClick={() => setShowPhotosModal(true)}
                  >
                    <Camera size={14} aria-hidden="true" />
                    <span className="pg-tour__hide-sm">Photos</span>
                  </button>
                  <button
                    type="button"
                    className={`pg-tour__top-btn ${liteMode ? "is-active" : ""}`}
                    onClick={() => {
                      const next = !liteMode;
                      tierPinnedRef.current = true;
                      setLiteMode(next);
                      setQualityTier(next ? "lite" : detectInitialQualityTier());
                      try {
                        window.sessionStorage.setItem(
                          LITE_MODE_STORAGE_KEY,
                          next ? "1" : "0",
                        );
                      } catch {
                        // ignore storage blocks
                      }
                    }}
                    aria-pressed={liteMode}
                  >
                    {liteMode ? "Std" : "Lite"}
                  </button>
                  <button
                    type="button"
                    className="pg-tour__top-btn is-solid"
                    onClick={() => setFallbackMode(true)}
                  >
                    Skip 3D
                  </button>
                </div>
              </div>

              <div className="pg-tour__hud-bottom">
                {/* Corridor / toggleable room selector strip */}
                {!isAggregate &&
                  !isEmptyOrError &&
                  (chapter === "corridor" || showRoomStrip) && (
                    <div className="pg-tour__room-strip-wrap">
                      <div
                        className="pg-tour__room-strip"
                        role="group"
                        aria-label={`Rooms on floor ${selectedFloor}`}
                      >
                        {Array.from({ length: ROOMS_PER_FLOOR }, (_, i) => {
                          const roomNum = selectedFloor * 100 + i + 1;
                          const info = floorSummary.rooms.find(
                            (r) => r.roomNumber === roomNum,
                          );
                          const active = selectedRoomNumber === roomNum;
                          return (
                            <button
                              key={roomNum}
                              type="button"
                              data-room={roomNum}
                              disabled={!info}
                              className={`pg-tour__room-btn ${active ? "is-active" : ""} ${
                                info && info.freeBeds > 0 ? "has-free" : ""
                              } ${!info ? "is-locked" : ""}`}
                              onClick={() => selectRoom(roomNum, { jumpToChapter: true })}
                              onKeyDown={(e) => onRoomKeyDown(e, i)}
                              aria-pressed={active}
                            >
                              <span>{roomNum}</span>
                              <small>
                                {info ? `${info.freeBeds}/${info.bedCount}` : "Closed"}
                              </small>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                {/* Single-row bottom floating glass dock (clears theme toggle on right) */}
                <div className="pg-tour__dock-wrap">
                  <div className="pg-tour__dock">
                    <div
                      className="pg-tour__dock-group"
                      role="group"
                      aria-label="Select floor"
                    >
                      {FLOOR_NUMBERS.map((floor) => {
                        const f = availability.floors.find((x) => x.floor === floor);
                        const free = f?.freeBeds ?? 0;
                        const active = selectedFloor === floor;
                        return (
                          <button
                            key={floor}
                            type="button"
                            className={`pg-tour__dock-pill ${active ? "is-active" : ""}`}
                            onClick={() =>
                              selectFloor(floor, { jumpToChapter: true })
                            }
                            aria-pressed={active}
                            aria-label={`Floor ${floor}, ${free} free bed${free === 1 ? "" : "s"}`}
                          >
                            <span>F{floor}</span>
                            <span
                              className={`pg-tour__dot ${free > 0 ? "is-free" : ""}`}
                              aria-hidden="true"
                            />
                          </button>
                        );
                      })}
                    </div>

                    <span className="pg-tour__dock-sep" aria-hidden="true" />

                    <div
                      className="pg-tour__dock-group"
                      role="group"
                      aria-label="Walk to chapter"
                    >
                      {quickChapters.map((c) => {
                        const active =
                          chapter === c.id ||
                          (c.id === "corridor" && chapter === "door");
                        return (
                          <button
                            key={c.id}
                            type="button"
                            className={`pg-tour__dock-pill ${active ? "is-active" : ""}`}
                            onClick={() => seekChapter(c.id)}
                          >
                            {c.label}
                          </button>
                        );
                      })}
                    </div>

                    {!isAggregate && !isEmptyOrError && (
                      <>
                        <span className="pg-tour__dock-sep" aria-hidden="true" />
                        <button
                          type="button"
                          className={`pg-tour__dock-pill ${showRoomStrip ? "is-active" : ""}`}
                          onClick={() => setShowRoomStrip((v) => !v)}
                          aria-pressed={showRoomStrip}
                          aria-label="Toggle floor room list"
                        >
                          <DoorOpen size={14} aria-hidden="true" />
                          <span>Rooms</span>
                        </button>
                      </>
                    )}

                    <button
                      type="button"
                      className="pg-tour__dock-cta"
                      onClick={() => handleEnquire(selection)}
                    >
                      <span>Enquire</span>
                      <ArrowUpRight size={14} aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Optional Concept Photo References Modal (never replaces 3D walkthrough) */}
      {showPhotosModal && (
        <div
          className="pg-tour__modal-backdrop"
          role="dialog"
          aria-modal="true"
          aria-label="Concept photo references"
          onClick={(e) => {
            if (e.target === e.currentTarget) setShowPhotosModal(false);
          }}
        >
          <div className="pg-tour__modal">
            <div className="pg-tour__modal-head">
              <div>
                <h3>Architectural concept references</h3>
                <p>
                  Illustrative renders matching the 3D walkthrough · actual
                  property photographs coming soon.
                </p>
              </div>
              <button
                type="button"
                className="pg-tour__control-btn"
                onClick={() => setShowPhotosModal(false)}
                aria-label="Close concept references"
              >
                <X size={16} aria-hidden="true" />
              </button>
            </div>
            <div className="pg-tour__ref-grid">
              {CONCEPT_PHOTO_REFS.map((ref) => (
                <figure key={ref.key} className="pg-tour__ref-card">
                  <img src={ref.src} alt={`${ref.label} concept render`} />
                  <figcaption>{ref.label}</figcaption>
                </figure>
              ))}
            </div>
          </div>
        </div>
      )}

      <AvailabilityTable
        availability={availability}
        selectedRoomNumber={selectedRoomNumber}
        onSelectFloor={(f) => selectFloor(f, { jumpToChapter: !fallbackMode })}
        onSelectRoom={(r) => selectRoom(r, { jumpToChapter: !fallbackMode })}
        onEnquire={handleEnquire}
      />
    </div>
  );
}

export function PgTour({ availability, onEnquire, className }: PgTourProps) {
  const existingContext = usePgTourContextOptional();
  if (existingContext) {
    return <PgTourInner onEnquire={onEnquire} className={className} />;
  }
  return (
    <PgTourProvider availability={availability}>
      <PgTourInner onEnquire={onEnquire} className={className} />
    </PgTourProvider>
  );
}
