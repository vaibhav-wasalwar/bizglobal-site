// Render cron job: calls the site's daily automations endpoint once.
// Needs CRON_URL (https://<your-site>/api/cron/daily) and CRON_SECRET (same value as the web service).
const url = process.env.CRON_URL;
const secret = process.env.CRON_SECRET;
if (!url || !secret) {
  console.error("CRON_URL and CRON_SECRET must be set");
  process.exit(1);
}
const res = await fetch(url, { headers: { Authorization: `Bearer ${secret}` } });
const body = await res.text();
console.log(res.status, body);
if (!res.ok) process.exit(1);
