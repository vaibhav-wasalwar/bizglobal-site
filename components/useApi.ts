"use client";
import { useState } from "react";

/** Tiny helper for posting JSON to our API routes with busy/error state. */
export function useApi() {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function post<T = Record<string, unknown>>(url: string, body: unknown): Promise<(T & { ok?: boolean }) | null> {
    setBusy(true);
    setError("");
    try {
      const res = await fetch(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) { setError(data.error || "Something went wrong. Please try again."); return null; }
      return data;
    } catch {
      setError("Could not reach the server. Please check your connection.");
      return null;
    } finally {
      setBusy(false);
    }
  }
  return { busy, error, setError, post };
}
