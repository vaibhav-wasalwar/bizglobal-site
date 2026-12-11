"use client";
import { useEffect, useState } from "react";

/** Dark/light switch for the dashboards. Choice is kept in localStorage ("bg_theme") and applied before paint by the script in app/layout.tsx. */
export default function ThemeToggle({ className = "theme-btn" }: { className?: string }) {
  const [light, setLight] = useState(false);
  useEffect(() => { setLight(document.documentElement.dataset.theme === "light"); }, []);
  function flip() {
    const next = !light;
    setLight(next);
    if (next) document.documentElement.dataset.theme = "light";
    else delete document.documentElement.dataset.theme;
    try { localStorage.setItem("bg_theme", next ? "light" : "dark"); } catch {}
  }
  return (
    <button type="button" className={className} onClick={flip} aria-label={light ? "Switch to dark theme" : "Switch to light theme"}>
      <span className="i" aria-hidden>{light ? "☾" : "☀"}</span>{light ? "Dark theme" : "Light theme"}
    </button>
  );
}
