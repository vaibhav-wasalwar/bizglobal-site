import { dailyAutomations } from "@/lib/wa-auto";
import { syncAll } from "@/lib/gbp";
import { snapshotDay } from "@/lib/monitor";
import { closeExpiredEverywhere } from "@/lib/inventory";

// Runs once a day. The Render cron job (scripts/render-cron.mjs) calls it with "Authorization: Bearer <CRON_SECRET>";
// other schedulers (e.g. cron-job.org) can call /api/cron/daily?key=<CRON_SECRET>.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const key = new URL(req.url).searchParams.get("key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secret || key !== secret) return new Response("Forbidden", { status: 403 });
  const sent = await dailyAutomations();
  const googleReplies = await syncAll().catch(() => 0);
  // Team panel data monitoring: keep a per-business row for yesterday (India time).
  const snapshot = await snapshotDay().catch((e) => { console.error("snapshotDay", e); return 0; });
  // Inventory: stock past its expiry becomes wastage, also for businesses that didn't open the app today.
  const expired = await closeExpiredEverywhere().catch((e) => { console.error("closeExpired", (e as Error).message); return 0; });
  return Response.json({ ok: true, sent, googleReplies, snapshot, expired });
}
