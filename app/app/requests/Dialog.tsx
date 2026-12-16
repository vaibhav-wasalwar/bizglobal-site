"use client";
import { useEffect, useRef } from "react";
import PIcon from "@/components/PIcon";

/** A pop-up in the middle of the screen; on phones it comes up from the bottom. */
export default function Dialog({ title, close, children }: { title: string; close: () => void; children: React.ReactNode }) {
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
    <div className="modal-bg rq-bg" onClick={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div className="modal rq-dialog" role="dialog" aria-modal="true" aria-label={title} ref={box} tabIndex={-1}>
        <div className="rq-dh"><h2>{title}</h2><button className="rq-x" onClick={close} aria-label="Close"><PIcon name="x" /></button></div>
        {children}
      </div>
    </div>
  );
}
