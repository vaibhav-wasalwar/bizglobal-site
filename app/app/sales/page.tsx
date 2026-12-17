import Link from "next/link";
import { bizId, requireModule, inr } from "@/lib/biz";
import { bestFirst, hourLabel, hourSpan, marginOf, profitOf, profitTotal, salesRange, sellingPrice, salesReport, type Dish, type SortBy } from "@/lib/sales";
import "./sales.css";

export const metadata = { title: "Sales report" };

const money = (v: number) => inr(Math.round(v));
const num = (v: number) => v.toLocaleString("en-IN", { maximumFractionDigits: 2 });
const bills = (v: number) => `${num(v)} ${v === 1 ? "bill" : "bills"}`;
const signed = (v: number) => (v < 0 ? `−${money(-v)}` : money(v));
const TOP = 10;

export default async function Sales({ searchParams }: { searchParams: Promise<{ by?: string; d?: string; sort?: string }> }) {
  const [id, sp] = await Promise.all([bizId(), searchParams]);
  const r = salesRange(sp.by, sp.d);
  const sort: SortBy = sp.sort === "amount" ? "amount" : "qty";
  const [s] = await Promise.all([salesReport(id, r), requireModule("sales")]);
  const link = (o: { by?: string; d?: string; sort?: string }) => `/app/sales?${new URLSearchParams({ by: r.by, d: r.d, sort, ...o })}`;

  const ranked = bestFirst(s.dishes, sort), total = profitTotal(s.dishes);
  const best = ranked.filter((x) => x.qty > 0).slice(0, TOP);
  // Worst sellers: only dishes on the menu now, and never one already shown as a best seller.
  const bestKeys = new Set(best.map((x) => x.key));
  const live = ranked.filter((x) => x.onMenu);
  const unsold = live.filter((x) => x.qty === 0);
  const slow = live.filter((x) => x.qty > 0 && !bestKeys.has(x.key)).reverse();

  const thisOne = { day: "this day", week: "this week", month: "this month" }[r.by];
  const last = { day: "the day before", week: "the week before", month: "the month before" }[r.by];
  const change = s.before.sales > 0 ? Math.round(((s.sales - s.before.sales) / s.before.sales) * 100) : null;
  const maxHour = Math.max(1, ...s.hours.map((h) => h.sales));
  const maxDay = Math.max(1, ...s.days.map((d) => d.sales));
  const inPeak = (h: number) => !!s.peak && h >= s.peak.from && h < s.peak.to;

  return (
    <>
      <div className="app-top">
        <div><h1>Sales report</h1><p className="muted" style={{ margin: 0 }}>See which dishes sell, which don&apos;t, and when you are busiest. Made from your paid POS bills.</p></div>
        <a className="app-btn sm" href={`/api/biz/sales?by=${r.by}&d=${r.d}`}>Export CSV</a>
      </div>

      <div className="sl-bar">
        <div className="chips" style={{ margin: 0 }}>
          {([["day", "Day"], ["week", "Week"], ["month", "Month"]] as const).map(([k, l]) => <Link key={k} href={link({ by: k })} className={r.by === k ? "on" : ""} aria-current={r.by === k ? "page" : undefined}>{l}</Link>)}
        </div>
        <div className="sl-nav">
          <Link className="app-btn sm" href={link({ d: r.prev })} aria-label={`Show ${last}`}>‹</Link>
          <b>{r.label}</b>
          {r.next ? <Link className="app-btn sm" href={link({ d: r.next })} aria-label={`Show the ${r.by} after`}>›</Link> : <span className="app-btn sm sl-off" aria-hidden="true">›</span>}
          {!r.current && <Link className="app-btn sm" href={link({ d: r.today })}>{r.by === "day" ? "Today" : `This ${r.by}`}</Link>}
        </div>
        <form className="sl-pick" key={r.d}>
          <input type="hidden" name="by" value={r.by} /><input type="hidden" name="sort" value={sort} />
          <input type="date" name="d" defaultValue={r.d} max={r.today} aria-label="Pick a date" /><button className="app-btn sm">Go</button>
        </form>
      </div>

      <div className="stat-grid">
        <div className="app-card stat"><div className="k">Sales</div><div className="v">{money(s.sales)}</div>
          <div className="s">{change === null ? `No sales ${last}${r.current ? " by this time" : ""}` : <><b className={change < 0 ? "sl-down" : "sl-up"}>{change < 0 ? "▼" : "▲"} {Math.abs(change)}%</b> vs {last}{r.current ? " by this time" : ""} ({money(s.before.sales)})</>}</div></div>
        <div className="app-card stat"><div className="k">Bills</div><div className="v">{num(s.bills)}</div><div className="s">{num(s.before.bills)} {last}{r.current ? " by this time" : ""}</div></div>
        <div className="app-card stat"><div className="k">Average bill</div><div className="v">{s.bills ? money(s.sales / s.bills) : "–"}</div><div className="s">{s.before.bills ? `${money(s.before.sales / s.before.bills)} ${last}` : "per bill"}</div></div>
        <div className="app-card stat"><div className="k">Busiest time</div><div className="v">{s.peak ? hourSpan(s.peak.from, s.peak.to) : "–"}</div><div className="s">{s.peak ? `${money(s.peak.sales)}, ${Math.round((s.peak.sales / s.sales) * 100)}% of sales, ${bills(s.peak.bills)}` : "No bills yet"}</div></div>
      </div>

      {s.bills === 0 ? (
        <div className="app-card sl-none"><b>No paid bills {thisOne}</b><p className="muted">Bills you make in <Link className="u" href="/app/pos">POS &amp; billing</Link> show up here straight away. You can also look at an earlier date.</p></div>
      ) : (
        <>
          <div className="app-card sl-gap">
            <h2>Sales by hour</h2>
            <p className="muted sl-sub">{r.by === "day" ? "Each bar is one hour." : `Each bar adds up that hour across ${thisOne}.`} Blue bars are your busiest time. Hours go by when the bill was made.</p>
            <div className="sl-scroll"><div className="sl-chart hrs" role="list">
              {s.hours.map((h) => (
                <div key={h.hour} className="sl-col" role="listitem" tabIndex={0} aria-label={`${hourSpan(h.hour, h.hour + 1)}: ${money(h.sales)}, ${bills(h.bills)}`}>
                  <div className="sl-plot">
                    <span className="sl-tip">{money(h.sales)} · {bills(h.bills)}</span>
                    <i className={inPeak(h.hour) ? "on" : ""} data-max={h.sales === maxHour ? money(h.sales) : undefined} style={{ height: `${(h.sales / maxHour) * 100}%` }} />
                  </div>
                  <span className="sl-x">{hourLabel(h.hour)}</span>
                </div>
              ))}
            </div></div>
          </div>

          {s.days.length > 0 && (
            <div className="app-card sl-gap">
              <h2>Sales by day</h2>
              <p className="muted sl-sub">Press a bar to open that day.</p>
              <div className="sl-scroll"><div className={`sl-chart${r.by === "month" ? " many" : ""}`}>
                {s.days.map((d) => {
                  const inside = <>
                    <span className="sl-plot">{!d.future && <span className="sl-tip">{d.long}: {money(d.sales)} · {bills(d.bills)}</span>}
                      <i className={d.day === r.today ? "on" : ""} data-max={d.sales === maxDay ? money(d.sales) : undefined} style={{ height: `${(d.sales / maxDay) * 100}%` }} /></span>
                    <span className="sl-x">{d.label}</span>
                  </>;
                  return d.future ? <span key={d.day} className="sl-col future">{inside}</span>
                    : <Link key={d.day} className="sl-col" href={link({ by: "day", d: d.day })} aria-label={`${d.long}: ${money(d.sales)}, ${bills(d.bills)}`}>{inside}</Link>;
                })}
              </div></div>
            </div>
          )}

          <div className="sl-bar" style={{ marginTop: 26 }}>
            <h2 style={{ margin: 0 }}>Dishes</h2>
            <div className="chips" style={{ margin: 0 }}>
              <Link href={link({ sort: "qty" })} scroll={false} className={sort === "qty" ? "on" : ""}>By quantity</Link>
              <Link href={link({ sort: "amount" })} scroll={false} className={sort === "amount" ? "on" : ""}>By amount</Link>
            </div>
          </div>
          {sort === "amount" && (total.amount > 0 || total.missing.length > 0) && (
            <div className="app-card sl-profit">
              {total.amount > 0 && <dl>
                <div><dt>Dishes sold for</dt><dd>{money(total.amount)}</dd></div>
                <div><dt>Cost to make them</dt><dd>{money(total.cost)}</dd></div>
                <div><dt>Profit</dt><dd className={total.profit < 0 ? "sl-down" : "sl-up"}>{signed(total.profit)}{total.margin !== null && <small>{Math.round(total.margin)}% margin</small>}</dd></div>
              </dl>}
              <p className="muted">Profit is the selling price minus the cost of the ingredients, before discounts, GST, rent and staff. It uses today&apos;s <Link className="u" href="/app/inventory?tab=recipes">recipes</Link> and prices.{total.guess && " Some ingredient prices are estimates until you add a purchase or correct them in Inventory."}</p>
              {total.missing.length > 0 && <p className="muted">Not counted, because the cost is not known: {total.missing.map((x) => x.name).join(", ")}.</p>}
            </div>
          )}
          <div className="sl-two">
            <div className="app-card">
              <h2>Best sellers</h2>
              <DishList dishes={best} sort={sort} max={best[0]?.[sort] || 1} />
            </div>
            <div className="app-card">
              <h2>Worst sellers</h2>
              {slow.length === 0 && unsold.length === 0 && <p className="muted">Every dish on your menu is in the best sellers list.</p>}
              {unsold.length > 0 && (
                <details className="sl-zero" open={unsold.length <= TOP}>
                  <summary><b>{unsold.length}</b> {unsold.length === 1 ? "dish" : "dishes"} not sold at all {thisOne}<span className="sl-show" /></summary>
                  <ul>{unsold.map((x) => <li key={x.key}>{x.name}</li>)}</ul>
                </details>
              )}
              {slow.length > 0 && <><p className="muted sl-sub">Sold the least {thisOne}</p><DishList dishes={slow.slice(0, TOP)} sort={sort} max={best[0]?.[sort] || 1} /></>}
            </div>
          </div>

          <details className="app-card sl-all">
            <summary>All dishes ({ranked.length})<span className="sl-show" /></summary>
            <div style={{ overflowX: "auto" }}><table>
              <thead><tr><th>Dish</th><th>Category</th><th className="r">Sold</th><th className="r">Amount</th><th className="r">Selling price</th><th className="r">Cost to make</th><th className="r">Profit on one</th><th className="r">Margin</th><th className="r">Total profit</th></tr></thead>
              <tbody>{ranked.map((x) => <tr key={x.key}><td>{x.name}{!x.onMenu && <span className="muted"> (not on the menu now)</span>}</td><td>{x.category || "—"}</td><td className="r">{num(x.qty)}</td><td className="r">{money(x.amount)}</td><td className="r">{money(sellingPrice(x))}</td>{x.cost === null ? <td className="r muted" colSpan={4}>Cost not known</td> : <><td className="r">{money(x.cost)}</td><td className="r">{signed(sellingPrice(x) - x.cost)}</td><td className="r">{Math.round(marginOf(x) ?? 0)}%</td><td className="r">{x.qty > 0 ? signed(profitOf(x)!) : "–"}</td></>}</tr>)}</tbody>
            </table></div>
          </details>
          <p className="muted" style={{ fontSize: 13.5, marginTop: 14 }}>Dish amounts are price × quantity before discounts, so they can add up to a little more or less than total sales. Cancelled bills are left out.</p>
        </>
      )}
    </>
  );
}

function DishList({ dishes, sort, max }: { dishes: Dish[]; sort: SortBy; max: number }) {
  return (
    <ol className="sl-list">
      {dishes.map((x) => (
        <li key={x.key}>
          <div className="sl-row"><span className="sl-name">{x.name}</span><b>{sort === "qty" ? `${num(x.qty)} sold` : money(x.amount)}</b><span className="muted">{sort === "qty" ? money(x.amount) : `${num(x.qty)} sold`}</span></div>
          {sort === "amount" && <Profit x={x} />}
          <div className="sl-meter"><i style={{ width: `${Math.max(1, (x[sort] / max) * 100)}%` }} /></div>
        </li>
      ))}
    </ol>
  );
}

/** One dish: what it sells for, what it costs to make, and what is left. */
function Profit({ x }: { x: Dish }) {
  const profit = profitOf(x), margin = marginOf(x);
  if (profit === null) return <div className="sl-made muted">Cost not known{x.key.startsWith("m") && <>. <Link className="u" href={`/app/inventory?tab=recipes&dish=${x.key.slice(1)}`}>Check recipe</Link></>}</div>;
  return (
    <div className="sl-made"><span className="muted">Sells {money(sellingPrice(x))} − makes {money(x.cost!)} = {signed(sellingPrice(x) - x.cost!)} each</span>
      <b className={profit < 0 ? "sl-down" : "sl-up"}>{signed(profit)} profit{margin !== null && ` (${Math.round(margin)}%)`}</b></div>
  );
}
