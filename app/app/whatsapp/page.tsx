import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireSql } from "@/lib/db";
import { bizId, requireModule, fmtDate } from "@/lib/biz";
import { AUDIENCES, audience, connected, waLink } from "@/lib/wa";
import { addStarters, deleteTemplate, draftTemplate, saveAuto, saveConnection, saveTemplate, sendBroadcast } from "./actions";
import LinkList from "./LinkList";
import Picker from "./Picker";
import { ConfirmButton } from "../qr-menu/ui";

export const metadata = { title: "WhatsApp" };
type R = Record<string, string | number | boolean | Date | null>;

export default async function WhatsApp({ searchParams }: { searchParams: Promise<{ tab?: string; b?: string; edit?: string; draft?: string; goal?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const tab = ["send", "templates", "auto", "connect"].includes(sp.tab || "") ? sp.tab! : "send";
  const sql = requireSql();
  const bId = /^\d+$/.test(sp.b || "") ? Number(sp.b) : 0;
  // Everything this page needs, fetched at the same time.
  const [, templates, broadcasts, [settings], [stats], [cust], counts, bcMsgs] = (await Promise.all([
    requireModule("whatsapp"),
    sql`SELECT * FROM wa_templates WHERE business_id = ${id} ORDER BY title`,
    sql`SELECT b.*, t.title FROM broadcasts b LEFT JOIN wa_templates t ON t.id = b.template_id WHERE b.business_id = ${id} ORDER BY b.created_at DESC LIMIT 30`,
    sql`SELECT * FROM wa_settings WHERE business_id = ${id}`,
    sql`SELECT count(*) AS total, count(*) FILTER (WHERE status IN ('sent','delivered','read','opened')) AS ok,
               count(*) FILTER (WHERE status IN ('delivered','read')) AS seen, count(*) FILTER (WHERE status = 'failed') AS failed
        FROM wa_messages WHERE business_id = ${id} AND created_at > now() - interval '30 days' AND status <> 'pending'`,
    sql`SELECT count(*) AS n FROM customers WHERE business_id = ${id}`,
    tab === "send" ? Promise.all(AUDIENCES.map(async (a) => ({ ...a, n: (await audience(id, a.key)).length }))) : Promise.resolve([]),
    bId ? sql`SELECT m.id, m.phone, m.body, m.status, m.error, c.name FROM wa_messages m LEFT JOIN customers c ON c.id = m.customer_id
              WHERE m.broadcast_id = ${bId} AND m.business_id = ${id} ORDER BY m.id` : Promise.resolve([]),
  ])) as [unknown, R[], R[], R[], R[], R[], ((typeof AUDIENCES)[number] & { n: number })[], R[]];
  const isConnected = connected(settings as never);
  const bc = bId ? broadcasts.find((x) => Number(x.id) === bId) : undefined;
  const msgs = bc ? bcMsgs : [];
  const ed = sp.edit ? templates.find((t) => String(t.id) === sp.edit) : undefined;
  const tabs = [["send", "Send a broadcast"], ["templates", "Templates"], ["auto", "Automatic messages"], ["connect", isConnected ? "Connected ✓" : "Connect WhatsApp"]];

  return (
    <>
      <div className="app-top"><div><h1>WhatsApp</h1><p className="muted" style={{ margin: 0 }}>Send offers and reminders to groups of customers.{isConnected ? " Sending through your WhatsApp Business API number." : " Until you connect the WhatsApp Business API, you send each message from your own WhatsApp with one tap."}</p></div></div>
      <p style={{ margin: "0 0 14px" }}><span className={`badge ${isConnected ? "g" : ""}`}>{isConnected ? "Connected to WhatsApp Cloud API" : "Tap-to-send mode"}</span>{!isConnected && <> <Link className="u muted" style={{ fontSize: 13.5 }} href="/app/whatsapp?tab=connect">Connect the API</Link></>}</p>
      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Customers</div><div className="v">{Number(cust.n)}</div></div>
        <div className="app-card stat"><div className="k">Messages · 30 days</div><div className="v">{Number(stats.ok)}</div></div>
        <div className="app-card stat"><div className="k">Delivered / read</div><div className="v">{Number(stats.seen)}</div><div className="s">{isConnected ? "from Meta receipts" : "needs Cloud API"}</div></div>
        <div className="app-card stat"><div className="k">Failed</div><div className="v">{Number(stats.failed)}</div></div>
      </div>
      <div className="chips">{tabs.map(([k, l]) => <Link key={k} href={`/app/whatsapp?tab=${k}`}><button className={tab === k && !bc ? "on" : ""}>{l}</button></Link>)}</div>

      {bc && (
        <div className="app-card" style={{ marginBottom: 18 }}>
          <div className="app-top" style={{ marginBottom: 8 }}>
            <h2 style={{ margin: 0 }}>{String(bc.title || "Broadcast")} · {AUDIENCES.find((a) => a.key === bc.audience)?.label}</h2>
            <Link className="app-btn sm" href="/app/whatsapp">Done</Link>
          </div>
          {bc.mode === "links" ? (
            <>
              <p className="muted" style={{ marginTop: 0 }}>Tap Send for each customer. WhatsApp opens with the message filled in. Just press send there. {Number(bc.sent)} of {Number(bc.total)} opened.</p>
              <LinkList rows={msgs.map((m) => ({ id: Number(m.id), name: String(m.name || ""), phone: String(m.phone), status: String(m.status), url: waLink(String(m.phone), String(m.body)) }))} />
            </>
          ) : (
            <>
              <p className="muted" style={{ marginTop: 0 }}>Sending through the WhatsApp Cloud API: {Number(bc.sent)} sent, {Number(bc.failed)} failed of {Number(bc.total)}. Refresh to update.</p>
              <table><tbody>{msgs.slice(0, 300).map((m) => <tr key={String(m.id)}><td>{String(m.name || "")} +{String(m.phone)}</td><td>{String(m.status)}{m.error ? ` · ${m.error}` : ""}</td></tr>)}</tbody></table>
            </>
          )}
        </div>
      )}

      {tab === "send" && !bc && (
        <div className="app-two">
          <div className="app-card">
            <h2>Send a broadcast</h2>
            {templates.length === 0 ? (
              <>
                <p className="muted">You need a message template first. Start with our ready-made ones (birthday, we miss you, thank you, festival offer, review request) and edit them as you like.</p>
                <form action={addStarters}><button className="app-btn pri">Add 5 ready-made templates</button></form>
              </>
            ) : (
              <ActionForm action={sendBroadcast} submit="Prepare messages" busyText="Preparing…">
                <Picker cloud={isConnected} templates={templates.map((t) => ({ id: Number(t.id), title: String(t.title), body: String(t.body), meta: !!t.meta_name }))} />
                <label>Send to<select name="audience">{counts.map((a) => <option key={a.key} value={a.key}>{a.label} · {a.n}</option>)}</select></label>
              </ActionForm>
            )}
          </div>
          <div className="app-card" style={{ overflowX: "auto" }}>
            <h2>Recent broadcasts</h2>
            {broadcasts.length === 0 ? <p className="muted">Nothing sent yet.</p> : (
              <table>
                <thead><tr><th>When</th><th>Message</th><th>To</th><th>Sent</th><th></th></tr></thead>
                <tbody>{broadcasts.map((b) => (
                  <tr key={String(b.id)}><td>{fmtDate(b.created_at)}</td><td>{String(b.title || "—")}</td><td>{AUDIENCES.find((a) => a.key === b.audience)?.label.split(" (")[0]}</td>
                    <td>{Number(b.sent)}/{Number(b.total)}{Number(b.failed) ? <span style={{ color: "var(--a-erf)" }}> · {Number(b.failed)} failed</span> : null}<br /><span className="muted" style={{ fontSize: 12.5 }}>{b.mode === "cloud" ? "automatic" : "tap-to-send"}</span></td><td><Link className="app-btn sm" href={`/app/whatsapp?b=${b.id}`}>Open</Link></td></tr>
                ))}</tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {tab === "templates" && (
        <div className="app-two">
          <div className="app-card">
            <h2>{ed ? "Edit template" : "New template"}</h2>
            <form action={draftTemplate} style={{ display: "flex", gap: 8, marginBottom: 14 }}>
              <input name="goal" placeholder="What's it for? e.g. Diwali offer, we miss you" defaultValue={sp.goal || ""} maxLength={200} />
              <button className="app-btn sm">Draft for me</button>
            </form>
            <ActionForm action={saveTemplate} submit="Save template" key={String(ed?.id ?? sp.draft ?? "new")}>
              {ed && <input type="hidden" name="id" value={String(ed.id)} />}
              <label>Title (for you)<input name="title" placeholder="Weekend offer" required maxLength={80} defaultValue={String(ed?.title ?? sp.goal ?? "")} /></label>
              <label>Message · {"{{1}}"} = customer&apos;s first name<textarea name="body" rows={5} required maxLength={1000} defaultValue={String(ed?.body ?? sp.draft ?? "Hi {{1}}, ")} /></label>
              <div className="row">
                <label>Meta template name (for Cloud API)<input name="meta_name" placeholder="weekend_offer" maxLength={80} defaultValue={String(ed?.meta_name ?? "")} /></label>
                <label>Language code<input name="language" defaultValue={String(ed?.language ?? "en")} maxLength={10} /></label>
              </div>
            </ActionForm>
            {ed && <p style={{ marginTop: 10 }}><Link className="u" href="/app/whatsapp?tab=templates">Cancel editing</Link></p>}
          </div>
          <div className="app-card">
            <h2>Your templates ({templates.length})</h2>
            {templates.length === 0 && <><p className="muted">No templates yet.</p><form action={addStarters}><button className="app-btn sm">Add 5 ready-made templates</button></form></>}
            <ul className="attn">{templates.map((t) => (
              <li key={String(t.id)}>
                <div style={{ display: "flex", justifyContent: "space-between", gap: 10 }}>
                  <b>{String(t.title)}</b>
                  <span style={{ whiteSpace: "nowrap" }}>
                    <Link className="app-btn sm" href={`/app/whatsapp?tab=templates&edit=${t.id}`}>Edit</Link>{" "}
                    <form action={deleteTemplate} style={{ display: "inline" }}><input type="hidden" name="id" value={String(t.id)} /><ConfirmButton label="✕" confirmLabel="Delete?" /></form>
                  </span>
                </div>
                <div className="muted" style={{ whiteSpace: "pre-wrap", marginTop: 6 }}>{String(t.body)}</div>
                {t.meta_name ? <span className="badge g" style={{ marginTop: 6 }}>Meta name: {String(t.meta_name)} ({String(t.language)})</span> : <span className="badge n" style={{ marginTop: 6 }}>Tap-to-send only</span>}
              </li>
            ))}</ul>
          </div>
        </div>
      )}

      {tab === "auto" && (
        <div className="app-card" style={{ maxWidth: 720 }}>
          <h2>Automatic messages</h2>
          <p className="muted" style={{ marginTop: 0 }}>These go out by themselves, so they need the WhatsApp Cloud API connected and a template with a Meta template name.{!isConnected && <> <Link className="u" href="/app/whatsapp?tab=connect">Connect WhatsApp first</Link>.</>}</p>
          <ActionForm action={saveAuto} submit="Save" resetOnSuccess={false}>
            {[["auto_birthday", "Birthday wish", "sent on the morning of their birthday"], ["auto_lapsed", "We miss you", "regulars, 45 days after their last visit"], ["auto_thanks", "Thank you", "right after a visit or bill, at most once a week"]].map(([k, l, d]) => (
              <div key={k} className="row" style={{ alignItems: "end" }}>
                <label className="check"><input type="checkbox" name={`${k}_on`} defaultChecked={!!settings?.[k]} /> <span><b>{l}</b><br /><span className="muted" style={{ fontSize: 13 }}>{d}</span></span></label>
                <label>Template<select name={k} defaultValue={String(settings?.[k] ?? "")}><option value="">Pick a template</option>{templates.filter((t) => t.meta_name).map((t) => <option key={String(t.id)} value={String(t.id)}>{String(t.title)}</option>)}</select></label>
              </div>
            ))}
          </ActionForm>
          <p className="muted" style={{ fontSize: 13.5 }}>Want a coupon in these messages? Put {"{{2}}"} in the template and pick the coupon in <Link className="u" href="/app/offers">Offers → Automatic offers</Link>.</p>
        </div>
      )}

      {tab === "connect" && (
        <div className="app-two">
          <div className="app-card">
            <h2>Connect the WhatsApp Business API</h2>
            <ActionForm action={saveConnection} submit={isConnected ? "Update" : "Connect"} resetOnSuccess={false}>
              <label>Phone number ID<input name="phone_number_id" defaultValue={String(settings?.phone_number_id ?? "")} inputMode="numeric" /></label>
              <label>Permanent access token<input name="access_token" type="password" autoComplete="off" defaultValue={settings?.access_token ? `••••${String(settings.access_token).slice(-4)}` : ""} /></label>
              <label>WhatsApp Business Account ID (optional)<input name="waba_id" defaultValue={String(settings?.waba_id ?? "")} /></label>
            </ActionForm>
            {isConnected && <ActionForm action={saveConnection} submit="Disconnect"><input type="hidden" name="disconnect" value="1" /></ActionForm>}
          </div>
          <div className="app-card">
            <h2>What you need</h2>
            <ol className="muted" style={{ paddingLeft: 18, lineHeight: 1.7 }}>
              <li>A Meta Business account and a WhatsApp Business API number (from Meta directly, or a provider like Gupshup, Interakt or AiSensy).</li>
              <li>In Meta Business Manager → WhatsApp → API setup, copy the <b>Phone number ID</b> and create a <b>permanent access token</b> (System user).</li>
              <li>Create message templates in Meta and wait for approval, then put the same name in &quot;Meta template name&quot; here.</li>
              <li>For delivery ticks, set the webhook to <code>/api/wa/webhook</code> on your live site with WA_VERIFY_TOKEN and WA_APP_SECRET.</li>
            </ol>
            <p className="muted">Without this, everything still works in tap-to-send mode from your own WhatsApp.</p>
          </div>
        </div>
      )}
    </>
  );
}
