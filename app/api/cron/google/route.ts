import { syncAll } from "@/lib/gbp";

// Google reviews only: pull new reviews and post auto-replies for every connected business.
// The daily job (/api/cron/daily) already does this once a day; point a second Render cron job here
// (e.g. every 2 hours) so new reviews get a reply sooner. Same CRON_SECRET as the daily job.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const key = new URL(req.url).searchParams.get("key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secret || key !== secret) return new Response("Forbidden", { status: 403 });
  const googleReplies = await syncAll().catch((e) => { console.error("google cron", e); return 0; });
  return Response.json({ ok: true, googleReplies });
}
