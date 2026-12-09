import { NextResponse } from "next/server";

export const ok = (data: Record<string, unknown> = {}) => NextResponse.json({ ok: true, ...data });
export const fail = (error: string, status = 400) => NextResponse.json({ error }, { status });

/** Wraps a route handler: parses JSON and turns unexpected errors into a friendly 500. */
export function handler(fn: (body: Record<string, unknown>, req: Request) => Promise<Response>) {
  return async (req: Request) => {
    const body = (await req.json().catch(() => ({}))) as Record<string, unknown>;
    try {
      return await fn(body ?? {}, req);
    } catch (err) {
      const msg = (err as Error)?.message || String(err);
      console.error("[api]", req.url, msg);
      if (msg.includes("DATABASE_URL")) return fail("The database is not configured.", 503);
      if (/fetch failed|connect/i.test(msg)) return fail("Could not reach the database. Please try again.", 503);
      return fail("Something went wrong. Please try again.", 500);
    }
  };
}

export const s = (v: unknown, max = 200) => (typeof v === "string" ? v.trim().slice(0, max) : "");
export const slow = () => new Promise((r) => setTimeout(r, 500));
