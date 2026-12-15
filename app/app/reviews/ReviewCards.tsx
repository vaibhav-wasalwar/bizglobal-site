import { resolveFeedback } from "../actions";
import { fmtDate } from "@/lib/biz";
import ReviewText from "./ReviewText";
import "./reviews.css";

type R = Record<string, string | number | boolean | Date | null>;

const AVATARS = ["#2f6bc4", "#7b3fa8", "#128c5e", "#c2571a", "#b8336a", "#0f7c8a", "#5a55c9", "#8a5a2b"];
const STAR = "M12 1.8l3.1 6.6 7.1.9-5.2 5 1.3 7.1L12 17.9l-6.3 3.5L7 14.3l-5.2-5 7.1-.9z";

const colourFor = (key: string) => AVATARS[[...key].reduce((h, c) => (h * 31 + c.charCodeAt(0)) >>> 0, 7) % AVATARS.length];

const initials = (name: string) => {
  const w = name.split(/\s+/).filter(Boolean);
  return ([...w[0]][0] + (w.length > 1 ? [...w[w.length - 1]][0] : "")).toUpperCase();
};

function ago(d: unknown) {
  if (!(d instanceof Date)) return fmtDate(d);
  const mins = Math.floor((Date.now() - d.getTime()) / 60000);
  if (mins < 1) return "just now";
  const say = (n: number, unit: string) => `${n} ${unit}${n === 1 ? "" : "s"} ago`;
  if (mins < 60) return say(mins, "minute");
  if (mins < 1440) return say(Math.floor(mins / 60), "hour");
  const days = Math.floor(mins / 1440);
  if (days < 7) return say(days, "day");
  if (days < 30) return say(Math.floor(days / 7), "week");
  if (days < 365) return say(Math.floor(days / 30), "month");
  return say(Math.floor(days / 365), "year");
}

/** Five stars, partly filled for averages: gold for 4-5, orange for 3, red for 1-2. */
function Stars({ value, size }: { value: number; size: number }) {
  const tone = value >= 3.5 ? "" : value >= 2.5 ? " mid" : " low";
  return (
    <span className={`rv-stars${tone}`} role="img" aria-label={`${value} out of 5 stars`}>
      {[0, 1, 2, 3, 4].map((i) => {
        const fill = Math.min(1, Math.max(0, value - i));
        return (
          <svg key={i} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true">
            <path d={STAR} fill="var(--rv-off)" />
            {fill > 0 && <path d={STAR} fill="currentColor" style={fill < 1 ? { clipPath: `inset(0 ${(1 - fill) * 100}% 0 0)` } : undefined} />}
          </svg>
        );
      })}
    </span>
  );
}

function Card({ f }: { f: R }) {
  const rating = Number(f.rating);
  const name = String(f.name || "").trim();
  const phone = f.phone ? `+${f.phone}` : "";
  const comment = String(f.comment || "").trim();
  return (
    <article className={`rv-card${f.resolved ? " done" : ""}`}>
      <div className="rv-who">
        <span className="rv-av" aria-hidden="true" style={{ background: colourFor(name || phone || String(f.id)) }}>
          {name ? initials(name) : (
            <svg width="24" height="24" viewBox="0 0 24 24" fill="currentColor"><circle cx="12" cy="8" r="4" /><path d="M4 20c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5z" /></svg>
          )}
        </span>
        <div>
          <b>{name || phone || "Guest"}</b>
          {name && phone && <small>{phone}</small>}
          <small title={fmtDate(f.created_at)}>{ago(f.created_at)}</small>
        </div>
      </div>
      <Stars value={rating} size={24} />
      {comment ? <ReviewText text={comment} /> : <p className="rv-text none">No comment, rating only</p>}
      {rating <= 3 && (
        <div className="rv-foot">
          {f.resolved ? <span className="badge g">Handled</span> : (
            <form action={resolveFeedback}><input type="hidden" name="id" value={String(f.id)} /><button className="app-btn sm">Mark handled</button></form>
          )}
        </div>
      )}
    </article>
  );
}

export default function ReviewCards({ rows, total, average }: { rows: R[]; total: number; average: number }) {
  const avg = Math.round(average * 10) / 10;
  return (
    <div className="app-card rv">
      <h2>All feedback</h2>
      {rows.length === 0 ? (
        <p className="muted">No feedback yet. Put the QR code on your counter or open the feedback screen on a tablet.</p>
      ) : (
        <>
          <div className="rv-sum">
            <span className="rv-avg">{avg.toFixed(1)}</span>
            <div>
              <Stars value={avg} size={26} />
              <p>Average from {total} {total === 1 ? "rating" : "ratings"}</p>
            </div>
          </div>
          <div className="rv-grid">{rows.map((f) => <Card key={String(f.id)} f={f} />)}</div>
        </>
      )}
    </div>
  );
}
