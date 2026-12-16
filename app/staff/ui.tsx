"use client";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import PIcon from "@/components/PIcon";
import type { Result } from "./actions";

/** Runs a server action. When the phone has no internet, says so and keeps what was typed. */
export function useSend() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function run(fn: () => Promise<Result>): Promise<Result | null> {
    setBusy(true); setError("");
    try {
      const r = await fn();
      if (r?.error) { setError(r.error); return r.lockedMin ? r : null; }
      return r ?? {};
    } catch (e) {
      if (String((e as { digest?: string })?.digest || "").startsWith("NEXT_REDIRECT")) return null;
      setError("Not sent. Check your internet and try again. What you typed is still here.");
      return null;
    } finally { setBusy(false); }
  }
  return { busy, error, setError, run };
}

/** Slides up on phones; a box in the middle on tablets and computers. */
export function Sheet({ title, close, children }: { title: React.ReactNode; close: () => void; children: React.ReactNode }) {
  const box = useRef<HTMLDivElement>(null), shut = useRef(close);
  useEffect(() => { shut.current = close; });
  useEffect(() => {
    const before = document.activeElement as HTMLElement | null;
    box.current?.focus();
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") shut.current(); };
    document.addEventListener("keydown", key); document.body.style.overflow = "hidden";
    return () => { document.removeEventListener("keydown", key); document.body.style.overflow = ""; before?.focus?.(); };
  }, []);
  return (
    <div className="sa-shade" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="sa-sheet" role="dialog" aria-modal="true" aria-label={typeof title === "string" ? title : undefined} ref={box} tabIndex={-1}>
        {typeof title === "string" ? <h2>{title}</h2> : title}{children}
      </div>
    </div>
  );
}

/** Boxes for a PIN or code, over one real number field so the phone's own keypad and code auto-fill work. */
export function Digits({ n, value, set, hidden, bad, label, auto }: { n: number; value: string; set: (v: string) => void; hidden?: boolean; bad?: boolean; label: string; auto?: boolean }) {
  return (
    <div className={`sa-boxes${n > 4 ? " six" : ""}${bad ? " bad" : ""}`}>
      {Array.from({ length: n }, (_, i) => <span key={i} aria-hidden="true" className={i === value.length ? "cur" : ""}>{value[i] ? (hidden ? "•" : value[i]) : ""}</span>)}
      <input aria-label={label} type={hidden ? "password" : "text"} inputMode="numeric" autoComplete={hidden ? "off" : "one-time-code"} maxLength={n} value={value} autoFocus={auto}
        onChange={(e) => set(e.target.value.replace(/\D/g, "").slice(0, n))} />
    </div>
  );
}

export function Offline() {
  const [off, setOff] = useState(false);
  useEffect(() => {
    const f = () => setOff(!navigator.onLine);
    f(); addEventListener("online", f); addEventListener("offline", f);
    return () => { removeEventListener("online", f); removeEventListener("offline", f); };
  }, []);
  return off ? <div className="sa-offline" role="status">No internet. You see the last page that loaded.</div> : null;
}

export function Back({ href }: { href: string }) {
  const r = useRouter();
  return <button type="button" className="sa-ib" aria-label="Back" onClick={() => r.push(href)}><PIcon name="left" size={24} /></button>;
}
