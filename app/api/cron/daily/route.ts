import { dailyAutomations } from "@/lib/wa-auto";
import { syncAll } from "@/lib/gbp";

// Runs once a day. The Render cron job (scripts/render-cron.mjs) calls it with "Authorization: Bearer <CRON_SECRET>";
// other schedulers (e.g. cron-job.org) can call /api/cron/daily?key=<CRON_SECRET>.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const key = new URL(req.url).searchParams.get("key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secret || key !== secret) return new Response("Forbidden", { status: 403 });
  const sent = await dailyAutomations();
  const googleReplies = await syncAll().catch(() => 0);
  return Response.json({ ok: true, sent, googleReplies });
}
