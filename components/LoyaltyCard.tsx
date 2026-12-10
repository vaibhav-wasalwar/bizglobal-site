/** The customer's loyalty card: a stamp row or a points balance, in the business's card colour. */
export default function LoyaltyCard({ business, mode, needed, stamps, points, reward, per100, pointValue, theme, footer }: {
  business: string; mode: string; needed: number; stamps: number; points: number; reward: string;
  per100: number; pointValue: number; theme: string; footer?: React.ReactNode;
}) {
  const ready = mode === "stamps" && needed > 0 && stamps >= needed;
  return (
    <div className={`lcard t-${theme}`}>
      <div className="lc-top"><b>{business}</b><span>{mode === "points" ? "Points card" : "Stamp card"}</span></div>
      {mode === "points" ? (
        <>
          <div className="lc-pts">{points.toLocaleString("en-IN")} <small>pts</small></div>
          <div className="lc-sub">Worth ₹{Math.floor(points * pointValue).toLocaleString("en-IN")} · earn {per100} points per ₹100</div>
        </>
      ) : (
        <>
          <div className="lc-stamps">
            {Array.from({ length: Math.max(needed, 1) }, (_, i) => (
              <i key={i} className={i < stamps ? "on" : ""}>{i === needed - 1 ? (i < stamps ? "🎁" : "🎁") : i < stamps ? "★" : ""}</i>
            ))}
          </div>
          <div className="lc-sub">{ready ? <>Reward ready: <b>{reward}</b></> : <>Collect {needed} stamps: {reward || "a reward"} · {Math.max(needed - stamps, 0)} to go</>}</div>
        </>
      )}
      {footer && <div className="lc-foot">{footer}</div>}
    </div>
  );
}
