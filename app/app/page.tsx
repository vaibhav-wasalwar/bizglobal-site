import Link from "next/link";
import { requireSql } from "@/lib/db";
import { inr, bizId, requireBusiness } from "@/lib/biz";
import { feedbackPath } from "@/lib/public-link";
import { moduleLabel } from "@/lib/modules";
import ManagerHome from "./ManagerHome";

type R = Record<string, number | string | null>;

export default async function Dashboard({ searchParams }: { searchParams: Promise<{ off?: string }> }) {
  const off = (await searchParams).off;
  const id = await bizId();
  const sql = requireSql();
  const stats = Promise.all([
    sql`SELECT coalesce(sum(amount - discount), 0)::int AS revenue, count(*)::int AS visits,
               count(*) FILTER (WHERE reward_redeemed)::int AS rewards,
               coalesce(sum(discount) FILTER (WHERE reward_redeemed), 0)::int AS reward_discount
        FROM visits WHERE business_id = ${id} AND created_at > now() - interval '30 days'`,
    sql`SELECT count(*)::int AS customers,
               count(*) FILTER (WHERE (SELECT count(*) FROM visits v WHERE v.customer_id = c.id) > 1)::int AS returning
        FROM customers c WHERE business_id = ${id}`,
    sql`SELECT round(avg(rating)::numeric, 1)::float AS avg, count(*)::int AS n,
               count(*) FILTER (WHERE rating <= 3 AND NOT resolved)::int AS low
        FROM feedback WHERE business_id = ${id} AND created_at > now() - interval '30 days'`,
    sql`SELECT to_char(d, 'YYYY-MM-DD') AS day, to_char(d, 'DD Mon') AS label,
               coalesce((SELECT sum(amount - discount) FROM visits WHERE business_id = ${id}
                 AND (created_at AT TIME ZONE 'Asia/Kolkata')::date = d), 0)::int AS total
        FROM generate_series((now() AT TIME ZONE 'Asia/Kolkata')::date - 13, (now() AT TIME ZONE 'Asia/Kolkata')::date, interval '1 day') d`,
    sql`SELECT id, rating, comment, name FROM feedback WHERE business_id = ${id} AND rating <= 3 AND NOT resolved ORDER BY created_at DESC LIMIT 4`,
    sql`SELECT name, phone, stamps FROM customers WHERE business_id = ${id} AND stamps >= (SELECT nullif(stamps_needed, 0) FROM businesses WHERE id = ${id} AND loyalty_active AND loyalty_mode = 'stamps') ORDER BY stamps DESC LIMIT 4`,
    sql`SELECT (SELECT count(*) FROM visits WHERE business_id = ${id})::int AS visits,
               (SELECT count(*) FROM coupons WHERE business_id = ${id})::int AS coupons`,
  ]) as Promise<[R[], R[], R[], R[], R[], R[], R[]]>;
  stats.catch(() => {}); // a store manager's page doesn't wait for these
  const { me, biz } = await requireBusiness();
  if (me.role !== "owner") return <ManagerHome me={me} biz={biz} off={off} />;
  const [[v], [c], [r], days, lows, ready, [setup]] = await stats;

  const max = Math.max(1000, ...days.map((d) => Number(d.total)));
  const niceMax = Math.ceil(max / 1000) * 1000;
  const comeBack = Number(c.customers) ? Math.round((Number(c.returning) / Number(c.customers)) * 100) : 0;
  const steps = [
    { done: !!biz.google_review_url, label: "Add your Google review link", href: "/app/settings" },
    { done: Number(setup.visits) > 0, label: "Log your first visit", href: "/app/visit" },
    { done: !!biz.loyalty_active, label: "Set up your loyalty card", href: "/app/loyalty" },
    { done: Number(setup.coupons) > 0, label: "Create a coupon", href: "/app/offers" },
    { done: biz.setup_qr_printed, label: "Print your feedback QR code", href: "/app/reviews" },
  ];
  const doneCount = steps.filter((s) => s.done).length;

  return (
    <>
      <div className="app-top">
        <div>
          <h1>Hello, {biz.name}</h1>
          <p className="muted" style={{ margin: 0 }}>Log every visit. It builds your customer list, stamps loyalty cards and brings in reviews.</p>
        </div>
        <div className="btn-row">
          <Link href="/app/visit" className="app-btn pri">＋ Log a visit</Link>
          <Link href="/app/visit?scan=1" className="app-btn">▦ Scan card</Link>
          <a href={feedbackPath(biz)} target="_blank" rel="noopener" className="app-btn">☺ Feedback screen</a>
        </div>
      </div>

      {off && <div className="msg err" style={{ marginBottom: 16 }}>{moduleLabel(off)} is not switched on for your business. Contact BizGlobal support to add it.</div>}
      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Revenue logged · 30 days</div><div className="v">{inr(v.revenue)}</div><div className="s">{v.visits} visits</div></div>
        <div className="app-card stat"><div className="k">Customers</div><div className="v">{c.customers}</div><div className="s">{comeBack}% come back</div></div>
        <div className="app-card stat"><div className="k">Average rating · 30 days</div><div className="v">{r.avg ?? "–"} {r.avg ? <span className="stars">★</span> : null}</div><div className="s">{r.n} {Number(r.n) === 1 ? "rating" : "ratings"} · {r.low} need{Number(r.low) === 1 ? "s" : ""} attention</div></div>
        <div className="app-card stat"><div className="k">Loyalty rewards · 30 days</div><div className="v">{v.rewards}</div><div className="s">{inr(v.reward_discount)} discounts given</div></div>
      </div>

      <div className="dash-grid">
        <div className="app-card">
          <h2>Daily revenue, last 14 days</h2>
          <div className="chart">
            <span className="chart-max">{inr(niceMax)}</span>
            {days.map((d, i) => (
              <div key={String(d.day)} className={`bar${i === days.length - 1 ? " today" : ""}`}
                style={{ height: `${(Number(d.total) / niceMax) * 100}%` }} data-tip={`${d.label}: ${inr(d.total)}`} />
            ))}
          </div>
          <div className="chart-x"><span>{days[0]?.label}</span><span>{days[7]?.label}</span><span>Today</span></div>
        </div>
        <div className="app-card">
          <div style={{ display: "flex", justifyContent: "space-between" }}><h2>Needs your attention</h2><Link href="/app/alerts" className="muted" style={{ fontSize: 14 }}>See all</Link></div>
          {lows.length === 0 && ready.length === 0 ? (
            <p className="muted" style={{ textAlign: "center", padding: "40px 0" }}>All clear.</p>
          ) : (
            <ul className="attn">
              {lows.map((f) => <li key={String(f.id)}><b>{"★".repeat(Number(f.rating))} from {f.name || "a customer"}</b><br /><span className="muted">{String(f.comment || "No comment")}</span></li>)}
              {ready.map((c2) => <li key={String(c2.phone)}><b>{c2.name || `+${c2.phone}`}</b> has a loyalty reward ready ({c2.stamps} stamps)</li>)}
            </ul>
          )}
        </div>
      </div>

      <div className="app-card">
        <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 14 }}>
          <h2 style={{ margin: 0 }}>Get set up</h2><span className="badge">{doneCount} of {steps.length}</span>
        </div>
        <ol className="setup">
          {steps.map((s, i) => (
            <li key={s.label} className={s.done ? "done" : ""}>
              <span className="n">{s.done ? "✓" : i + 1}</span>
              {s.done ? <span>{s.label}</span> : <Link href={s.href}>{s.label}</Link>}
            </li>
          ))}
        </ol>
      </div>
    </>
  );
}
