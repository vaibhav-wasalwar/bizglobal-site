"use client";
import { useEffect, useRef, useState } from "react";

/** Filters the menu cards on the page as you type (by item name or description). */
export function MenuSearch() {
  const [q, setQ] = useState("");
  useEffect(() => {
    const t = q.trim().toLowerCase();
    document.querySelectorAll<HTMLElement>("[data-q]").forEach((el) => { el.style.display = !t || el.dataset.q!.includes(t) ? "" : "none"; });
    document.querySelectorAll<HTMLElement>("[data-cat]").forEach((sec) => {
      const any = [...sec.querySelectorAll<HTMLElement>("[data-q]")].some((el) => el.style.display !== "none");
      sec.style.display = !t || any ? "" : "none";
    });
  }, [q]);
  return <input className="qm-search" placeholder="Search items" value={q} onChange={(e) => setQ(e.target.value)} />;
}

/** "Available" checkbox that saves as soon as it is ticked. */
export function AvailToggle({ id, on, action }: { id: number; on: boolean; action: (f: FormData) => Promise<void> }) {
  const ref = useRef<HTMLFormElement>(null);
  const [checked, setChecked] = useState(on);
  useEffect(() => setChecked(on), [on]);
  return (
    <form ref={ref} action={action} className="qm-avail">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="available" value={checked ? "on" : ""} />
      <label className="check"><input type="checkbox" checked={checked} onChange={(e) => { setChecked(e.target.checked); setTimeout(() => ref.current?.requestSubmit()); }} /> Available</label>
    </form>
  );
}

export function CopyLink({ url }: { url: string }) {
  const [done, setDone] = useState(false);
  return (
    <button type="button" className="linkbtn" onClick={async () => {
      try { await navigator.clipboard.writeText(url); } catch { window.prompt("Copy this link", url); return; }
      setDone(true); setTimeout(() => setDone(false), 1500);
    }}>{done ? "Copied" : "Copy link"}</button>
  );
}

export function PrintButton({ auto = false }: { auto?: boolean }) {
  useEffect(() => { if (auto) setTimeout(() => window.print(), 400); }, [auto]);
  return <button type="button" className="app-btn pri" onClick={() => window.print()}>Print</button>;
}

/** Asks before a destructive form submit, without a browser pop-up: first click arms, second click confirms. */
export function ConfirmButton({ label, confirmLabel, className = "app-btn sm" }: { label: string; confirmLabel: string; className?: string }) {
  const [armed, setArmed] = useState(false);
  return (
    <button className={className} style={armed ? { borderColor: "#c0392b", color: "var(--a-erf)" } : undefined}
      onClick={(e) => { if (!armed) { e.preventDefault(); setArmed(true); setTimeout(() => setArmed(false), 4000); } }}>
      {armed ? confirmLabel : label}
    </button>
  );
}
