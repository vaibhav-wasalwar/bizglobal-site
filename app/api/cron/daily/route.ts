import { dailyAutomations } from "@/lib/wa-auto";

// Runs once a day. Vercel Cron calls it with "Authorization: Bearer <CRON_SECRET>" (see vercel.json);
// other schedulers (e.g. cron-job.org) can call /api/cron/daily?key=<CRON_SECRET>.
export async function GET(req: Request) {
  const secret = process.env.CRON_SECRET;
  const key = new URL(req.url).searchParams.get("key") || (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!secret || key !== secret) return new Response("Forbidden", { status: 403 });
  return Response.json({ ok: true, sent: await dailyAutomations() });
}
