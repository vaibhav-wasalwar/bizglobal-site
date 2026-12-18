"use server";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { requireSql } from "@/lib/db";
import { slow } from "@/lib/api";
import { normalizePhone } from "@/lib/users";
import { checkOtp, createOtp, useOtp as spendOtp } from "@/lib/otp";
import { hashPassword, sha256 } from "@/lib/password";
import { exposeDevSecrets, orderOtpOn, sendWhatsAppOtp } from "@/lib/whatsapp";
import { checkPin, endStaffSession, pickJob, pinProblem, requireStaff, startStaffSession } from "@/lib/staff-session";
import { isDay } from "@/lib/staff";
import { advanceMonth, leaveFor, today } from "@/lib/portal";
import { addDay, daysBetween, isKind, isTime, shortDay } from "@/lib/portal-text";
import { seal } from "@/lib/secret-box";
import { findInvite } from "@/lib/staff-invite";
import { headers } from "next/headers";
import { allow, ipOf, TOO_MANY } from "@/lib/limit";

export type Result = { error?: string; step?: "pin" | "code"; phone?: string; devCode?: string; lockedMin?: number; id?: number };
const str = (f: FormData, k: string, max = 300) => String(f.get(k) ?? "").trim().slice(0, max);
const NOT_FOUND = "We can't find this number. Check it, or ask your owner to add it to your staff profile.";
const ASK_OWNER = "We can't send codes yet. Ask your owner for an invite link to the staff app.";

/** A number can log in when an active staff profile has it. */
const known = async (phone: string) => !!(await requireSql()`SELECT 1 FROM staff WHERE phone = ${phone} AND active AND NOT app_off LIMIT 1`).length;

export async function startLogin(number: string): Promise<Result> {
  const phone = normalizePhone(String(number).slice(0, 30));
  if (!phone) return { error: "Please enter your 10-digit mobile number." };
  if (!allow(`staff:${ipOf(await headers())}`, 40, 15)) return { error: TOO_MANY };
  const [l] = await requireSql()`SELECT 1 FROM staff_logins WHERE phone = ${phone} AND pin_hash IS NOT NULL`;
  if (l) return { step: "pin", phone };
  if (!(await known(phone))) { await slow(); return { error: NOT_FOUND }; }
  return sendCode(phone);
}

export async function sendCode(number: string): Promise<Result> {
  const phone = normalizePhone(String(number).slice(0, 30));
  if (!phone || !(await known(phone))) { await slow(); return { error: NOT_FOUND }; }
  if (!orderOtpOn()) return { error: ASK_OWNER };
  if (!allow(`staff-code:${ipOf(await headers())}`, 20, 60)) return { error: TOO_MANY };
  const { code, error } = await createOtp(phone, "staff");
  if (error) return { error };
  await sendWhatsAppOtp(phone, code!);
  return { step: "code", phone, ...(exposeDevSecrets() ? { devCode: code } : {}) };
}

export async function checkCode(phone: string, code: string): Promise<Result> {
  if (!/^\d{11,15}$/.test(phone) || !/^\d{6}$/.test(code)) return { error: "Please enter the 6-digit code." };
  const r = await checkOtp(phone, "staff", code, false);
  return r.ok ? {} : { error: r.error };
}

export async function setPinWithCode(phone: string, code: string, pin: string): Promise<Result> {
  const bad = pinProblem(pin);
  if (bad) return { error: bad };
  if (!/^\d{11,15}$/.test(phone) || !/^\d{6}$/.test(code)) return { error: "Please enter the 6-digit code." };
  const r = await checkOtp(phone, "staff", code, false);
  if (!r.ok || !(await spendOtp(r.id!))) return { error: r.error || "This code was already used. Please ask for a new one." };
  if (!(await known(phone))) return { error: NOT_FOUND };
  const hash = await hashPassword(pin);
  const [l] = await requireSql()`INSERT INTO staff_logins (phone, pin_hash, verified_at) VALUES (${phone}, ${hash}, now())
    ON CONFLICT (phone) DO UPDATE SET pin_hash = excluded.pin_hash, verified_at = now(), session_version = staff_logins.session_version + 1 RETURNING id`;
  await startStaffSession(Number(l.id));
  return {};
}

export async function loginWithPin(phone: string, pin: string): Promise<Result> {
  if (!/^\d{11,15}$/.test(phone) || !/^\d{4}$/.test(pin)) return { error: "Enter your 4-digit PIN." };
  const r = await checkPin(phone, pin);
  if (!r.id) { await slow(); return { error: r.error, lockedMin: r.lockedMin }; }
  await startStaffSession(r.id);
  return {};
}

export async function acceptInvite(token: string, pin: string): Promise<Result> {
  const inv = await findInvite(token);
  if (!inv) return { error: "This invite has been used or is too old. Ask your owner for a new one." };
  const sql = requireSql();
  const spend = () => sql`UPDATE staff_invites SET used_at = now() WHERE token_hash = ${sha256(token)} AND used_at IS NULL AND expires_at > now() RETURNING staff_id`;
  if (inv.needsOldPin) {
    // This number already opens a job at another business: an invite alone must not give access to that.
    const r = await checkPin(inv.phone, pin);
    if (!r.id) { await slow(); return { error: r.error, lockedMin: r.lockedMin }; }
    if (!(await spend()).length) return { error: "This invite was already used." };
    await sql`UPDATE staff SET login_id = ${r.id} WHERE id = ${inv.staff_id}`;
    await startStaffSession(r.id, inv.staff_id);
    return {};
  }
  const bad = pinProblem(pin);
  if (bad) return { error: bad };
  const hash = await hashPassword(pin);
  if (!(await spend()).length) return { error: "This invite was already used." };
  // An invite proves this job only, not the phone number: jobs at other businesses must be opened again with a code or their own invite.
  const [l] = await sql`INSERT INTO staff_logins (phone, pin_hash) VALUES (${inv.phone}, ${hash})
    ON CONFLICT (phone) DO UPDATE SET pin_hash = excluded.pin_hash, verified_at = NULL, session_version = staff_logins.session_version + 1 RETURNING id`;
  await sql.transaction([
    sql`UPDATE staff SET login_id = NULL WHERE login_id = ${l.id} AND business_id <> (SELECT business_id FROM staff WHERE id = ${inv.staff_id})`,
    sql`UPDATE staff SET login_id = ${l.id} WHERE id = ${inv.staff_id}`,
  ]);
  await startStaffSession(Number(l.id), inv.staff_id);
  return {};
}

export async function logout() { await endStaffSession(); redirect("/staff/login"); }

export async function switchJob(staffId: number) {
  const me = await requireStaff();
  if (me.jobs.some((j) => j.id === staffId)) await pickJob(staffId);
  redirect("/staff");
}

export async function changePin(f: FormData): Promise<Result> {
  const me = await requireStaff();
  const pin = str(f, "pin", 4), again = str(f, "again", 4);
  const bad = pinProblem(pin) || (pin !== again ? "The two new PINs are not the same." : "");
  if (bad) return { error: bad };
  const r = await checkPin(me.phone, str(f, "old", 4));
  if (!r.id) return { error: r.error === "Wrong PIN." || !r.lockedMin ? `Your PIN now: ${r.error}` : `${r.error} Try again in ${r.lockedMin} minutes.` };
  await requireSql()`UPDATE staff_logins SET pin_hash = ${await hashPassword(pin)}, session_version = session_version + 1 WHERE id = ${r.id}`;
  await startStaffSession(r.id, me.id); // other phones are signed out, this one stays
  return {};
}

export async function sendRequest(f: FormData): Promise<Result> {
  const me = await requireStaff();
  const kind = str(f, "kind", 20), now = today();
  if (!isKind(kind) || !me.settings.kinds[kind].on) return { error: "Your owner has switched this request off." };
  const reason = str(f, "reason", 500);
  if (kind !== "profile" && reason.length < 3) return { error: kind === "other" ? "Please write what you need." : "Please write a short reason." };
  const sql = requireSql();
  let from: string | null = null, to: string | null = null, amount: number | null = null;
  const details: Record<string, unknown> = {};

  if (kind === "leave" || kind === "half_day") {
    from = str(f, "from", 10); to = kind === "leave" ? str(f, "to", 10) : from;
    if (!isDay(from) || !isDay(to)) return { error: "Pick the date." };
    if (to < from) return { error: "The last day is before the first day." };
    if (from < addDay(now, -7)) return { error: "You can ask for days up to a week ago. For older days, talk to your owner." };
    if (to > addDay(now, 365)) return { error: "That date is too far away." };
    if (daysBetween(from, to) > 60) return { error: "One request can be up to 60 days." };
    const [clash] = await sql`
      SELECT d::date::text AS day, r.id AS req FROM generate_series(${from}::date, ${to}::date, interval '1 day') d
      LEFT JOIN attendance a ON a.staff_id = ${me.id} AND a.date = d::date AND (a.status = 'leave' OR a.request_id IS NOT NULL AND a.status IN ('absent', 'half'))
      LEFT JOIN staff_requests r ON r.staff_id = ${me.id} AND r.status = 'pending' AND r.kind IN ('leave', 'half_day') AND d::date BETWEEN r.from_date AND r.to_date
      WHERE a.id IS NOT NULL OR r.id IS NOT NULL ORDER BY d LIMIT 1`;
    if (clash) return { error: clash.req ? `You already asked for ${shortDay(String(clash.day))}. Cancel that request first.` : `You already have leave on ${shortDay(String(clash.day))}.` };
    if (kind === "leave") details.paid = f.get("paid") !== "no";
    else details.half = f.get("half") === "first" ? "first" : "second";
  } else if (kind === "advance") {
    if (!me.salaryOn) return { error: "Talk to your owner about an advance." };
    amount = Math.round(Number(str(f, "amount", 12).replace(/,/g, "")) || 0);
    if (amount < 1 || amount > 1_000_000) return { error: "Enter how much you need." };
    details.month = await advanceMonth(me.id);
  } else if (kind === "correction") {
    from = to = str(f, "from", 10);
    if (!isDay(from) || from > now) return { error: "Pick a day that has already come." };
    if (from < addDay(now, -62) || from < me.since) return { error: "That day is too old to correct here. Talk to your owner." };
    const i = str(f, "in", 5), o = str(f, "out", 5);
    if ((i && !isTime(i)) || (o && !isTime(o))) return { error: "That time doesn't look right." };
    if (!i && !o) return { error: "Enter when you came, when you left, or both." };
    if (i && i === o) return { error: "The two times are the same." };
    const [a] = await sql`SELECT status, check_in, check_out FROM attendance WHERE staff_id = ${me.id} AND date = ${from}::date`;
    Object.assign(details, { in: i, out: o, was: { status: a?.status ?? "", in: a?.check_in ?? "", out: a?.check_out ?? "" } });
  } else if (kind === "profile") {
    const [s] = await sql`SELECT phone, address, emergency_name, emergency_phone, bank_last4, bank_ifsc FROM staff WHERE id = ${me.id}`;
    const phone = normalizePhone(str(f, "phone", 30)), ePhoneIn = str(f, "emergency_phone", 30), ePhone = ePhoneIn ? normalizePhone(ePhoneIn) : "";
    if (!phone) return { error: "That mobile number doesn't look right." };
    if (ePhoneIn && !ePhone) return { error: "The emergency contact's number doesn't look right." };
    const next: Record<string, string> = { phone, address: str(f, "address", 300), emergency_name: str(f, "emergency_name", 80), emergency_phone: ePhone };
    for (const [k, v] of Object.entries(next)) if (v !== String(s[k] || "")) details[k] = v;
    const acc = str(f, "account", 30).replace(/[\s-]/g, ""), ifsc = str(f, "ifsc", 11).toUpperCase();
    if (acc || ifsc !== String(s.bank_ifsc || "")) {
      if (!/^\d{9,18}$/.test(acc)) return { error: acc ? "A bank account number has 9 to 18 digits." : "To change the IFSC code, type the full account number too." };
      if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(ifsc)) return { error: "The IFSC code has 11 letters and numbers, like SBIN0001234." };
      details.bank = { enc: seal(acc), last4: acc.slice(-4), ifsc };
    }
    if (!Object.keys(details).length) return { error: "Nothing has changed yet." };
  }
  // One waiting request of these kinds at a time (for corrections: one per day). Checked while saving, so a double tap sends only one.
  const one = kind === "advance" || kind === "profile" || kind === "correction";
  const [r] = await sql`INSERT INTO staff_requests (business_id, staff_id, kind, from_date, to_date, amount, details, reason)
    SELECT ${me.business_id}, ${me.id}, ${kind}, ${from}::date, ${to}::date, ${amount}::int, ${JSON.stringify(details)}::jsonb, ${reason}
    WHERE NOT EXISTS (SELECT 1 FROM staff_requests WHERE staff_id = ${me.id} AND kind = ${kind} AND status = 'pending' AND (
      (${one}::boolean AND from_date IS NOT DISTINCT FROM ${from}::date) OR (created_at > now() - interval '15 seconds' AND reason = ${reason} AND from_date IS NOT DISTINCT FROM ${from}::date)))
    RETURNING id`;
  if (!r) return { error: "You already have a request like this waiting. Cancel it first if you want to change it." };
  revalidatePath("/staff", "layout");
  return { id: Number(r.id) };
}

export async function cancelRequest(id: number): Promise<Result> {
  const me = await requireStaff();
  const [r] = await requireSql()`UPDATE staff_requests SET status = 'cancelled', decided_at = now(), details = details #- '{bank,enc}' WHERE id = ${Number(id) || 0} AND staff_id = ${me.id} AND status = 'pending' RETURNING id`;
  revalidatePath("/staff", "layout");
  return r ? {} : { error: "This request was already answered." };
}

/** Paid leave left in the month a date is in, for the note on the leave form. */
export async function leaveLeft(month: string): Promise<number> {
  const me = await requireStaff();
  if (!/^\d{4}-(0[1-9]|1[0-2])$/.test(month)) return 0;
  return (await leaveFor(me.id, month, me.settings, me.since)).left;
}

export async function readNotices() {
  const me = await requireStaff();
  await requireSql()`UPDATE staff_notices SET read_at = now() WHERE staff_id = ${me.id} AND read_at IS NULL`;
  revalidatePath("/staff", "layout");
}
