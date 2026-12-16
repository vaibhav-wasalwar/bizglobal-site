"use client";
import { useState } from "react";
import type { StandeeSize } from "@/lib/standee";

/** "Download PDF" for the standee sheet on this page (cards inside #std-sheet), at the chosen size. */
export default function StandeeDownload({ size, filename }: { size: StandeeSize; filename: string }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState("");
  async function run() {
    setBusy(true); setErr("");
    try {
      const cards = [...document.querySelectorAll<HTMLElement>("#std-sheet .std")];
      const { standeePdf } = await import("@/lib/standee-pdf");
      const blob = await standeePdf(cards, size);
      const a = document.createElement("a");
      a.href = URL.createObjectURL(blob); a.download = filename;
      document.body.appendChild(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 5000);
    } catch {
      setErr("Couldn't make the PDF. Try again, or use Print and choose \"Save as PDF\".");
    } finally { setBusy(false); }
  }
  return (
    <>
      <button type="button" className="app-btn pri" onClick={run} disabled={busy}>{busy ? "Making PDF…" : "⬇ Download PDF"}</button>
      {err && <span className="msg err" style={{ margin: 0 }}>{err}</span>}
    </>
  );
}
