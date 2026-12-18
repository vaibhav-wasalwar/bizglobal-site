// Google Business Profile: connect, list locations, sync reviews, post replies.
// Only active when GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET are set (and Google has approved
// the Business Profile APIs for that Google Cloud project). Without them the page runs in paste mode.
import { requireSql } from "./db";
import { templateReply } from "./google";
import { planLock } from "./plan-lock";
import { aiConfigured, talksToAi, writeOwnerReply, type ReplyBiz } from "./reply-ai";

export const gbpConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET);
export const redirectUri = (origin: string) => `${(process.env.NEXT_PUBLIC_SITE_URL || origin).replace(/\/+$/, "")}/api/google/callback`;

export function authUrl(origin: string, state: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(origin), response_type: "code",
    scope: "https://www.googleapis.com/auth/business.manage", access_type: "offline", prompt: "consent", state,
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}

async function token(body: Record<string, string>) {
  const res = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({ client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, ...body }),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error_description || data.error || `Google sign-in failed (${res.status})`);
  return data as { access_token: string; refresh_token?: string };
}
export const exchangeCode = (code: string, origin: string) => token({ code, grant_type: "authorization_code", redirect_uri: redirectUri(origin) });
const accessToken = async (refresh: string) => (await token({ refresh_token: refresh, grant_type: "refresh_token" })).access_token;

async function g<T>(at: string, url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { Authorization: `Bearer ${at}`, "Content-Type": "application/json", ...(init?.headers || {}) } });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data?.error?.message || `Google API error ${res.status}`);
  return data as T;
}

export type Loc = { account: string; location: string; title: string; address: string };

/** Every location the signed-in Google user manages, across their accounts. */
export async function listLocations(refresh: string): Promise<Loc[]> {
  const at = await accessToken(refresh);
  const { accounts = [] } = await g<{ accounts?: { name: string }[] }>(at, "https://mybusinessaccountmanagement.googleapis.com/v1/accounts");
  const out: Loc[] = [];
  for (const a of accounts.slice(0, 20)) {
    let page = "";
    do {
      const r = await g<{ locations?: { name: string; title: string; storefrontAddress?: { addressLines?: string[]; locality?: string } }[]; nextPageToken?: string }>(
        at, `https://mybusinessbusinessinformation.googleapis.com/v1/${a.name}/locations?readMask=name,title,storefrontAddress&pageSize=100${page ? `&pageToken=${page}` : ""}`);
      for (const l of r.locations || []) out.push({ account: a.name, location: l.name, title: l.title, address: [...(l.storefrontAddress?.addressLines || []), l.storefrontAddress?.locality].filter(Boolean).join(", ") });
      page = r.nextPageToken || "";
    } while (page && out.length < 500);
  }
  return out;
}

const STARS: Record<string, number> = { ONE: 1, TWO: 2, THREE: 3, FOUR: 4, FIVE: 5 };
type GReview = { reviewId: string; reviewer?: { displayName?: string }; starRating: string; comment?: string; createTime: string; reviewReply?: { comment: string; updateTime: string } };
/** Adds the AI auto-reply columns if db/schema.sql hasn't been re-run yet (once per server start). */
let cols: Promise<unknown> | null = null;
export function ensureReplyColumns() {
  const sql = requireSql();
  cols ??= Promise.all([
    sql`ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS reply_style text NOT NULL DEFAULT 'ai'`,
    sql`ALTER TABLE google_settings ADD COLUMN IF NOT EXISTS auto_low boolean NOT NULL DEFAULT false`,
  ]).catch((e) => { cols = null; throw e; });
  return cols;
}

export type ReplySettings = { auto_reply: boolean; reply_style: string; auto_low: boolean; reply_5: string; reply_4: string; reply_3: string; reply_low: string };
type Settings = ReplySettings & { business_id: number; refresh_token: string; account_name: string; location_name: string };

/** Business details the AI needs. Contact = complaint WhatsApp number, else the business phone. */
export async function replyBiz(bizId: number): Promise<ReplyBiz> {
  const [b] = await requireSql()`SELECT name, category, city, phone, review_whatsapp FROM businesses WHERE id = ${bizId}`;
  return { name: String(b?.name || ""), category: String(b?.category || ""), city: String(b?.city || ""), contact: String(b?.review_whatsapp || b?.phone || "") };
}

/**
 * The reply for one review, and whether it may go out without the owner checking it.
 * AI style: Gemini writes every reply. Template style: the owner's template; an empty box means "I reply myself",
 * so an AI draft is saved for them instead. 1–2★ replies are only posted by themselves when auto_low is on.
 */
export async function replyFor(s: ReplySettings, biz: ReplyBiz, r: { rating: number; reviewer: string; comment: string }) {
  const tpl = s.reply_style === "template" ? templateReply(s, r.rating, r.reviewer) : "";
  const text = tpl || (await writeOwnerReply({ biz, ...r })).text;
  const post = (s.reply_style !== "template" || !!tpl) && (r.rating >= 3 || s.auto_low) && !talksToAi(`${r.comment} ${r.reviewer}`);
  return { text, post };
}
const reviewsPath = (s: Settings) => `https://mybusiness.googleapis.com/v4/${s.account_name}/${s.location_name}/reviews`;

/**
 * Pulls reviews from Google (up to ~500), then, with auto-reply on, replies to recent unanswered ones
 * (at most `limit` per run; the rest are picked up next run).
 */
export async function syncReviews(bizId: number, limit = 10) {
  const sql = requireSql();
  await ensureReplyColumns();
  const [s] = (await sql`SELECT * FROM google_settings WHERE business_id = ${bizId}`) as Settings[];
  if (!s?.refresh_token || !s.location_name) return { synced: 0, replied: 0 };
  try {
    const at = await accessToken(s.refresh_token);
    let page = "", synced = 0;
    do {
      const r = await g<{ reviews?: GReview[]; nextPageToken?: string }>(at, `${reviewsPath(s)}?pageSize=50${page ? `&pageToken=${page}` : ""}`);
      for (const v of r.reviews || []) {
        await sql`INSERT INTO google_reviews (business_id, review_id, reviewer, rating, comment, review_time, reply, reply_time, reply_source, posted, created_at)
          VALUES (${bizId}, ${v.reviewId}, ${v.reviewer?.displayName || ""}, ${STARS[v.starRating] || 5}, ${v.comment || ""}, ${v.createTime},
                  ${v.reviewReply?.comment || ""}, ${v.reviewReply?.updateTime || null}, ${v.reviewReply ? "google" : null}, ${!!v.reviewReply}, ${v.createTime})
          ON CONFLICT (business_id, review_id) WHERE review_id IS NOT NULL DO UPDATE SET
            reviewer = excluded.reviewer, rating = excluded.rating, comment = excluded.comment,
            reply = CASE WHEN excluded.reply <> '' THEN excluded.reply ELSE google_reviews.reply END,
            reply_source = CASE WHEN excluded.reply <> '' AND NOT google_reviews.posted THEN 'google' ELSE google_reviews.reply_source END,
            posted = google_reviews.posted OR excluded.posted`;
        synced++;
      }
      page = r.nextPageToken || "";
    } while (page && synced < 500);
    let replied = 0, failed = "";
    if (s.auto_reply) {
      // New reviews from the last 30 days with no reply yet (drafts are left for the owner).
      const todo = await sql`SELECT id, rating, reviewer, comment FROM google_reviews WHERE business_id = ${bizId} AND review_id IS NOT NULL
                             AND NOT posted AND reply = '' AND review_time > now() - interval '30 days' ORDER BY review_time LIMIT ${limit}`;
      const biz = todo.length ? await replyBiz(bizId) : null;
      for (const [i, r] of todo.entries()) {
        if (i && aiConfigured()) await new Promise((ok) => setTimeout(ok, 1500)); // stay under Gemini's per-minute limit
        try {
          const { text, post } = await replyFor(s, biz!, { rating: Number(r.rating), reviewer: String(r.reviewer), comment: String(r.comment) });
          if (!text) continue;
          if (post) { await postReply(bizId, Number(r.id), text, "auto", at); replied++; }
          else await sql`UPDATE google_reviews SET reply = ${text}, reply_source = 'draft' WHERE id = ${r.id} AND reply = ''`;
        } catch (e) { failed = `Auto-reply: ${(e as Error).message}`; } // one bad review shouldn't stop the rest
      }
    }
    await sql`UPDATE google_settings SET last_sync = now(), last_error = ${failed.slice(0, 300)} WHERE business_id = ${bizId}`;
    return { synced, replied };
  } catch (e) {
    await sql`UPDATE google_settings SET last_error = ${(e as Error).message.slice(0, 300)} WHERE business_id = ${bizId}`;
    throw e;
  }
}

/** Posts (or updates) the reply on Google and saves it here. */
export async function postReply(bizId: number, id: number, text: string, source: "auto" | "manual", at?: string) {
  text = text.trim().slice(0, 4000);
  if (!text) throw new Error("The reply is empty.");
  const sql = requireSql();
  const [s] = (await sql`SELECT * FROM google_settings WHERE business_id = ${bizId}`) as Settings[];
  const [r] = await sql`SELECT review_id FROM google_reviews WHERE id = ${id} AND business_id = ${bizId}`;
  if (!r?.review_id || !s?.refresh_token || !s.location_name) throw new Error("This review isn't linked to Google.");
  await g(at || (await accessToken(s.refresh_token)), `${reviewsPath(s)}/${r.review_id}/reply`, { method: "PUT", body: JSON.stringify({ comment: text }) });
  await sql`UPDATE google_reviews SET reply = ${text}, reply_source = ${source}, reply_time = now(), posted = true WHERE id = ${id}`;
}

/** Cron (daily, or more often via /api/cron/google): sync every connected business that has auto-reply on. */
export async function syncAll() {
  if (!gbpConfigured()) return 0;
  const sql = requireSql();
  const all = await sql`SELECT g.business_id, b.status, b.trial_ends_on::text AS trial_ends_on FROM google_settings g JOIN businesses b ON b.id = g.business_id
    WHERE g.auto_reply AND g.refresh_token IS NOT NULL AND g.location_name <> ''`;
  const list = all.filter((x) => !planLock(x));
  let n = 0;
  for (const s of list) { try { n += (await syncReviews(Number(s.business_id), 40)).replied; } catch { /* error saved on the business */ } }
  return n;
}
