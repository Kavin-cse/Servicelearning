"use client";

import { useState } from "react";
import {
  FIXTURE_AVAILABILITY_AGGREGATE,
  FIXTURE_AVAILABILITY_EMPTY,
  FIXTURE_AVAILABILITY_FULL,
  FIXTURE_AVAILABILITY_ROOM,
} from "@/lib/tour/fixtures";
import {
  PgTour,
  PgTourProvider,
  usePgTourSelection,
  type PublicAvailability,
  type TourSelection,
} from "@/components/tour";

const FIXTURES: Record<string, { label: string; data: PublicAvailability }> = {
  room: { label: "Room-level (default)", data: FIXTURE_AVAILABILITY_ROOM },
  aggregate: { label: "Aggregate only (setting OFF)", data: FIXTURE_AVAILABILITY_AGGREGATE },
  full: { label: "All beds full", data: FIXTURE_AVAILABILITY_FULL },
  empty: { label: "Empty / unconfigured", data: FIXTURE_AVAILABILITY_EMPTY },
};

function ExternalSelectionInspector({
  lastEnquiry,
}: {
  lastEnquiry: TourSelection | null;
}) {
  const { selection, selectedFloor, selectedRoomNumber, chapter, progress, selectFloor } =
    usePgTourSelection();

  return (
    <aside
      style={{
        padding: "12px 16px",
        borderBottom: "1px solid var(--line)",
        background: "var(--surface)",
        display: "flex",
        flexWrap: "wrap",
        gap: "12px",
        alignItems: "center",
        justifyContent: "space-between",
        fontSize: "12px",
      }}
    >
      <div style={{ minWidth: 0, maxWidth: "100%", overflowWrap: "anywhere" }}>
        <strong>External Hook Readout:</strong> Floor {selectedFloor} · Room{" "}
        {selectedRoomNumber ?? "Aggregate"} · Chapter <code>{chapter}</code> (
        {Math.round(progress * 100)}%) · Selection{" "}
        <code>{JSON.stringify(selection)}</code>
      </div>
      <div>
        <button
          type="button"
          className="button secondary small-button"
          onClick={() => selectFloor(3, { jumpToChapter: true })}
        >
          External jump to Floor 3
        </button>
        {lastEnquiry && (
          <span style={{ marginLeft: "10px", color: "var(--green)" }}>
            Last onEnquire: Room {lastEnquiry.roomNumber ?? `Floor ${lastEnquiry.floor}`}
          </span>
        )}
      </div>
    </aside>
  );
}

export function DevTourClient() {
  const [fixtureKey, setFixtureKey] = useState<string>("room");
  const [lastEnquiry, setLastEnquiry] = useState<TourSelection | null>(null);
  const current = FIXTURES[fixtureKey].data;

  return (
    <div style={{ minHeight: "100svh", background: "var(--bg)", color: "var(--ink)" }}>
      <header
        style={{
          padding: "12px 16px",
          borderBottom: "1px solid var(--line)",
          display: "flex",
          gap: "12px",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
        }}
      >
        <div>
          <strong>/dev/tour</strong> · Development Fixture Harness (disabled in
          production)
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          {Object.entries(FIXTURES).map(([key, item]) => (
            <button
              key={key}
              type="button"
              className={`button small-button ${fixtureKey === key ? "primary" : "secondary"}`}
              onClick={() => setFixtureKey(key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>

      <PgTourProvider key={fixtureKey} availability={current}>
        <ExternalSelectionInspector lastEnquiry={lastEnquiry} />
        <main id="main">
          <PgTour
            availability={current}
            onEnquire={(sel) => {
              setLastEnquiry(sel);
              const el = document.getElementById("enquire");
              el?.scrollIntoView({ behavior: "smooth" });
            }}
          />
          <section
            id="enquire"
            style={{
              maxWidth: "840px",
              margin: "48px auto",
              padding: "24px",
              border: "1px solid var(--line)",
              borderRadius: "16px",
              background: "var(--surface)",
            }}
          >
            <h2>Enquiry anchor (#enquire)</h2>
            <p className="muted">
              Default or custom <code>onEnquire</code> target placeholder.
              {lastEnquiry
                ? ` Received selection: ${JSON.stringify(lastEnquiry)}`
                : " Click 'Register your interest' in the tour to test."}
            </p>
          </section>
        </main>
      </PgTourProvider>
    </div>
  );
}
