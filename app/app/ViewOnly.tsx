"use client";
import { useEffect, useState } from "react";

/**
 * Shown on pages the owner set to "View only". Stops forms before they are sent, so nothing typed is lost to an error page.
 * This is only for convenience: the server refuses the change as well.
 */
export default function ViewOnly({ label }: { label: string }) {
  const [tried, setTried] = useState(0);
  useEffect(() => {
    const stop = (e: Event) => {
      const f = e.target as HTMLFormElement;
      const action = f.getAttribute("action"), post = f.getAttribute("method")?.toLowerCase() === "post";
      // Search and date filters (no action, not a "form" card, not marked data-save) only open a page, and signing out is always fine.
      if (action === "/api/auth/logout" || f.getAttribute("role") === "search" || (action === null && !post && !f.classList.contains("form") && !f.hasAttribute("data-save"))) return;
      e.preventDefault(); e.stopPropagation();
      setTried(Date.now());
    };
    document.addEventListener("submit", stop, true);
    return () => document.removeEventListener("submit", stop, true);
  }, []);
  useEffect(() => { if (!tried) return; const t = setTimeout(() => setTried(0), 5000); return () => clearTimeout(t); }, [tried]);
  return (
    <>
      <div className="vo-bar"><span className="badge">View only</span> You can look at {label}, but not change it. Ask the owner if you need more.</div>
      {tried > 0 && <div className="vo-toast" role="alert">Nothing was changed. You can only view {label}.</div>}
    </>
  );
}
