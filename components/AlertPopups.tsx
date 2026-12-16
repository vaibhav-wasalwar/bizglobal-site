"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import type { Popup } from "@/app/api/biz/alerts/route";

const CHECK_EVERY = 2 * 60e3, SHOW = 3, STORE = "bg-alerts-closed", SCREEN = "bg-alerts-screen";
/** Alerts closed today, on this device. A problem that is still there tomorrow pops up again. */
function closedToday(day: string): string[] {
  try { const v = JSON.parse(localStorage.getItem(STORE) || "{}"); return v.day === day && Array.isArray(v.keys) ? v.keys : []; } catch { return []; }
}
const screenOn = () => { try { return typeof Notification !== "undefined" && Notification.permission === "granted" && localStorage.getItem(SCREEN) === "1"; } catch { return false; } };

/** Pops up important alerts on every page of the business app. */
export default function AlertPopups() {
  const path = usePathname();
  const [all, setList] = useState<Popup[]>([]);
  const list = all.filter((a) => a.href.split("?")[0] !== path); // the page that is open already shows these
  const day = useRef("");
  const told = useRef(new Set<string>()); // already shown as a screen notification
  const pos = path === "/app/pos";

  const check = useCallback(async () => {
    try {
      const r = await fetch("/api/biz/alerts", { cache: "no-store" });
      if (!r.ok) return;
      const d = (await r.json()) as { today: string; alerts: Popup[] };
      day.current = d.today;
      const closed = closedToday(d.today);
      const open = d.alerts.filter((a) => !closed.includes(a.key));
      setList(open);
      const fresh = open.filter((a) => !told.current.has(a.key));
      fresh.forEach((a) => told.current.add(a.key));
      if (document.hidden && fresh.length && screenOn()) {
        const n = new Notification(fresh.length === 1 ? `${fresh[0].tag}: ${fresh[0].title}` : `${fresh.length} alerts need you`, { body: fresh.length === 1 ? fresh[0].detail : fresh.map((a) => a.title).slice(0, 4).join("\n"), tag: "bizglobal-alerts" });
        n.onclick = () => { window.focus(); n.close(); };
      }
    } catch { /* offline: try again next time */ }
  }, []);

  useEffect(() => {
    const first = setTimeout(check, 1500), t = setInterval(check, CHECK_EVERY);
    return () => { clearTimeout(first); clearInterval(t); };
  }, [check]);

  const close = (keys: string[]) => {
    try { localStorage.setItem(STORE, JSON.stringify({ day: day.current, keys: [...new Set([...closedToday(day.current), ...keys])] })); } catch { /* private mode */ }
    setList((l) => l.filter((a) => !keys.includes(a.key)));
  };

  // The Alerts page already lists them all.
  if (!list.length || path === "/app/alerts") return null;
  return (
    <div className={`apop${pos ? " pos" : ""}`} role="region" aria-label="Important alerts" aria-live="polite">
      {list.slice(0, pos ? 1 : SHOW).map((a) => (
        <div key={a.key} className={`apop-card ${a.tone}`}>
          <Link href={a.href} onClick={() => close([a.key])}>
            <span className={`al-tag ${a.tone}`}>{a.tag}</span><b>{a.title}</b><span className="apop-d">{a.detail}</span>
          </Link>
          <button type="button" onClick={() => close([a.key])} aria-label={`Close: ${a.title}`}>✕</button>
        </div>
      ))}
      {list.length > 1 && <div className="apop-foot">
        <Link href="/app/alerts">{list.length > (pos ? 1 : SHOW) ? `See all ${list.length} alerts` : "See all alerts"}</Link>
        <button type="button" onClick={() => close(list.map((a) => a.key))}>Close all</button>
      </div>}
    </div>
  );
}

const noop = () => () => {};
/** Alerts page: also show a computer notification while BizGlobal is open in another tab. Hidden where browsers don't allow it (phones). */
export function ScreenAlerts() {
  const can = useSyncExternalStore(noop, () => typeof Notification !== "undefined" && !/Android|iPhone|iPad/i.test(navigator.userAgent), () => false);
  const saved = useSyncExternalStore(noop, screenOn, () => false);
  const [now, setNow] = useState<boolean | null>(null);
  const [blocked, setBlocked] = useState(false);
  if (!can) return null;
  const on = now ?? saved;
  async function flip() {
    if (on) { try { localStorage.setItem(SCREEN, "0"); } catch { /* */ } setNow(false); return; }
    const ok = (await Notification.requestPermission()) === "granted";
    setBlocked(!ok);
    if (ok) { try { localStorage.setItem(SCREEN, "1"); } catch { /* */ } setNow(true); }
  }
  return (
    <div style={{ textAlign: "right" }}>
      <button type="button" className="app-btn sm" onClick={flip} aria-pressed={on}>{on ? "Computer notifications: on" : "Turn on computer notifications"}</button>
      <div className="muted" style={{ fontSize: 13, marginTop: 4 }}>{blocked ? "Your browser blocked them. Allow notifications for this site in its settings." : "For when BizGlobal is open in another tab."}</div>
    </div>
  );
}
