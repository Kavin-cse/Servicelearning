"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
export function PhotoUpload({ checklistId }: { checklistId: string }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const router = useRouter();
  return (
    <form
      className="form-stack"
      onSubmit={async (e) => {
        e.preventDefault();
        const form = e.currentTarget;
        setBusy(true);
        setMessage("");
        try {
          const r = await fetch("/api/checklist-photos", {
            method: "POST",
            body: new FormData(form),
            cache: "no-store",
          });
          const data = await r.json();
          setMessage(data.message);
          if (r.ok) {
            form.reset();
            router.refresh();
          }
        } catch {
          setMessage("Upload failed. Try again.");
        } finally {
          setBusy(false);
        }
      }}
    >
      <input type="hidden" name="checklist_id" value={checklistId} />
      <label>
        Condition photo (JPEG, PNG or WebP, max 5 MiB)
        <input
          type="file"
          name="photo"
          accept="image/jpeg,image/png,image/webp"
          required
        />
      </label>
      <button className="button secondary" disabled={busy}>
        {busy ? "Uploading…" : "Upload private photo"}
      </button>
      <p role="status">{message}</p>
    </form>
  );
}
