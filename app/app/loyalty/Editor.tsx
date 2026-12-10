"use client";
import { useState } from "react";
import ActionForm from "@/components/ActionForm";
import LoyaltyCard from "@/components/LoyaltyCard";
import { saveLoyalty } from "../actions";

type P = { active: boolean; mode: string; needed: number; minBill: number; reward: string; rewardValue: number; per100: number; pointValue: number; theme: string };
const SW: Record<string, string> = { amber: "#e08a1a", teal: "#138a8a", indigo: "#4a45c4", dark: "#1d2230" };

export default function Editor({ init, business }: { init: P; business: string }) {
  const [p, setP] = useState(init);
  const on = <K extends keyof P>(k: K) => (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement>) =>
    setP((x) => ({ ...x, [k]: e.target.type === "checkbox" ? (e.target as HTMLInputElement).checked : e.target.type === "number" ? Number(e.target.value) : e.target.value }));
  return (
    <div className="app-two">
      <div className="app-card">
        <h2>Card settings</h2>
        <ActionForm action={saveLoyalty} submit="Save loyalty card" resetOnSuccess={false}>
          <label className="check"><input type="checkbox" name="active" checked={p.active} onChange={on("active")} /> Loyalty card is on</label>
          <label>Card type
            <select name="mode" value={p.mode} onChange={on("mode")}>
              <option value="stamps">Stamps (1 per visit)</option>
              <option value="points">Points (based on the bill)</option>
            </select>
          </label>
          {p.mode === "stamps" ? (
            <>
              <div className="row">
                <label>Stamps needed (2–20)<input name="stamps_needed" type="number" min={2} max={20} value={p.needed} onChange={on("needed")} required /></label>
                <label>Minimum bill for a stamp ₹<input name="min_bill" type="number" min={0} value={p.minBill || ""} placeholder="0" onChange={on("minBill")} /></label>
              </div>
              <div className="row">
                <label>Reward when the card is full<input name="reward_text" value={p.reward} onChange={on("reward")} placeholder="Free coffee" maxLength={120} required /></label>
                <label>Reward value ₹ (taken off the bill)<input name="reward_value" type="number" min={0} value={p.rewardValue || ""} placeholder="120" onChange={on("rewardValue")} /></label>
              </div>
            </>
          ) : (
            <>
              <input type="hidden" name="stamps_needed" value={p.needed} /><input type="hidden" name="min_bill" value={p.minBill} />
              <input type="hidden" name="reward_text" value={p.reward} /><input type="hidden" name="reward_value" value={p.rewardValue} />
              <div className="row">
                <label>Points per ₹100 spent<input name="points_per_100" type="number" min={0.1} max={100} step={0.1} value={p.per100} onChange={on("per100")} required /></label>
                <label>Value of 1 point ₹<input name="point_value" type="number" min={0.01} max={100} step={0.01} value={p.pointValue} onChange={on("pointValue")} required /></label>
              </div>
              <p className="muted" style={{ margin: 0, fontSize: 13.5 }}>Customers get back about {Math.round(p.per100 * p.pointValue * 100) / 100}% of what they spend. 2–5% is typical.</p>
            </>
          )}
          {p.mode === "stamps" && <><input type="hidden" name="points_per_100" value={p.per100} /><input type="hidden" name="point_value" value={p.pointValue} /></>}
          <div>
            <div style={{ fontWeight: 600, marginBottom: 6 }}>Card colour</div>
            <div className="theme-pick">{Object.entries(SW).map(([k, c]) => (
              <label key={k}><input type="radio" name="theme" value={k} checked={p.theme === k} onChange={on("theme")} /><span className="sw" style={{ background: c }} />{k[0].toUpperCase() + k.slice(1)}</label>
            ))}</div>
          </div>
        </ActionForm>
      </div>
      <div className="app-card">
        <h2>Preview</h2>
        <LoyaltyCard business={business} mode={p.mode} needed={p.needed} stamps={2} points={240} reward={p.reward}
          per100={p.per100} pointValue={p.pointValue} theme={p.theme}
          footer={p.mode === "stamps" ? (p.minBill > 0 ? `1 stamp per visit on bills of ₹${p.minBill}+` : "1 stamp every visit") : `1 point = ₹${p.pointValue}`} />
        {!p.active && <p className="badge n" style={{ marginTop: 12 }}>Switched off: no stamps or points are given</p>}
        <p className="muted" style={{ fontSize: 13.5 }}>Staff see the customer&apos;s progress when they log a visit or make a bill. Customers see this card in their BizGlobal app (My cards) when they sign in with their mobile number.</p>
      </div>
    </div>
  );
}
