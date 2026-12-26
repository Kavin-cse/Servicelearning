"use client";
import { useState } from "react";
import { ActionForm } from "@/components/forms";
import { configureBedsAction } from "@/app/actions/operations";
export function BedEditor({
  roomId,
  initial,
  occupied,
}: {
  roomId: number;
  initial: { label: string; cupboard_number: string }[];
  occupied: boolean;
}) {
  const [beds, setBeds] = useState(initial);
  function resize(n: number) {
    if (!Number.isInteger(n) || n < 0 || n > 12) return;
    setBeds((old) =>
      Array.from(
        { length: n },
        (_, i) =>
          old[i] ?? {
            label: String.fromCharCode(65 + i),
            cupboard_number: `${roomId}-${String.fromCharCode(65 + i)}`,
          },
      ),
    );
  }
  function edit(i: number, key: "label" | "cupboard_number", value: string) {
    setBeds((old) => old.map((b, j) => (i === j ? { ...b, [key]: value } : b)));
  }
  return (
    <ActionForm action={configureBedsAction} submit="Save bed configuration">
      <input type="hidden" name="roomId" value={roomId} />
      <input type="hidden" name="beds" value={JSON.stringify(beds)} />
      <div className="field">
        <label htmlFor="bedCount">Number of beds</label>
        <input
          id="bedCount"
          type="number"
          min={1}
          max={12}
          value={beds.length || ""}
          placeholder="Enter bed count"
          onChange={(e) => resize(Number(e.target.value))}
          disabled={occupied}
          required
        />
        <p className="hint">
          Sharing type is derived from this count.{" "}
          {occupied
            ? "Move occupants out before changing capacity."
            : "No bed count is assumed."}
        </p>
      </div>
      {beds.map((bed, i) => (
        <div className="bed-edit-row" key={i}>
          <span className="bed-index">{String(i + 1).padStart(2, "0")}</span>
          <div className="field">
            <label htmlFor={`label-${i}`}>Bed label</label>
            <input
              id={`label-${i}`}
              value={bed.label}
              onChange={(e) => edit(i, "label", e.target.value)}
              maxLength={20}
              required
              readOnly={occupied}
            />
          </div>
          <div className="field">
            <label htmlFor={`cupboard-${i}`}>Cupboard number</label>
            <input
              id={`cupboard-${i}`}
              value={bed.cupboard_number}
              onChange={(e) => edit(i, "cupboard_number", e.target.value)}
              maxLength={30}
              required
            />
          </div>
        </div>
      ))}
      {beds.length === 0 && (
        <p className="message info">
          Set a bed count to start configuring this room.
        </p>
      )}
    </ActionForm>
  );
}
