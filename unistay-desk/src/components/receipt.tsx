"use client";
import { useState } from "react";
import { createReceiptPdf, type ReceiptData } from "@/lib/receipt-pdf";
export function ReceiptDownload({ receipt: r }: { receipt: ReceiptData }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function download() {
    setBusy(true);
    setError("");
    try {
      const pdf = await createReceiptPdf(r);
      pdf.save(r.number + ".pdf");
    } catch {
      setError("Receipt could not be generated. Try again.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <button className="button primary" disabled={busy} onClick={download}>
        {busy ? "Preparing…" : "Download PDF receipt"}
      </button>
      {error && <p role="alert">{error}</p>}
    </>
  );
}
