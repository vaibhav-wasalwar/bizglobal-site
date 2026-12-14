"use client";
import { useState } from "react";
import { money, type Addon, type Plan } from "@/lib/content";
import SignupModal from "./SignupModal";

export default function Plans({ plans, addons }: { plans: Plan[]; addons: Addon[] }) {
  const [yearly, setYearly] = useState(false);
  const [picked, setPicked] = useState<Plan | null>(null);
  return (
    <>
      <div className="toggle" role="group" aria-label="Billing period">
        <button className={!yearly ? "on" : ""} onClick={() => setYearly(false)} aria-pressed={!yearly}>Monthly</button>
        <button className={yearly ? "on" : ""} onClick={() => setYearly(true)} aria-pressed={yearly}>Yearly <em>2 months free</em></button>
      </div>
      <div><span className="trial"><b>Try it free for 3 days.</b> Sign up and use everything now, no payment needed to start.</span></div>
      <div className="plan-grid">
        {plans.map((p) => {
          const save = p.bought_separately - p.price_monthly;
          return (
            <div key={p.slug} className={`plan${p.popular ? " pop" : ""}`}>
              {p.popular && <span className="badge">Most popular</span>}
              <h3>{p.name}</h3>
              <p className="muted" style={{ margin: 0 }}>{p.tagline}</p>
              <div className="amt">
                {money(yearly ? p.price_yearly : p.price_monthly)}
                <small>/{yearly ? "year" : "month"}</small>
              </div>
              {save > 0 && !yearly && (
                <div className="save">Bought separately {money(p.bought_separately)}. You save {money(save)}/month.</div>
              )}
              {yearly && (
                <div className="save">That&apos;s {money(Math.round(p.price_yearly / 12))}/month. You save {money(p.price_monthly * 12 - p.price_yearly)}/year.</div>
              )}
              <div className="chips">{p.includes.map((i) => <span key={i} className="chip">{i}</span>)}</div>
              <ul className="ticks">{p.features.map((f) => <li key={f}>{f}</li>)}</ul>
              <button type="button" onClick={() => setPicked(p)} className={`btn ${p.popular ? "btn-primary" : "btn-dark"}`}>Get {p.name}</button>
            </div>
          );
        })}
      </div>
      {picked && <SignupModal plan={picked} startYearly={yearly} onClose={() => setPicked(null)} />}
      {addons.length > 0 && (
        <div className="addons">
          <h3>Add anything to your plan</h3>
          <p className="muted">Every tool can also be added on its own, from your dashboard.</p>
          <div className="addon-grid">
            {addons.map((a) => (
              <div key={a.slug} className="addon">
                <span className="emo">{a.icon}</span>
                <div>
                  <b>{a.name}</b>
                  <p className="muted">{a.description}</p>
                  <span className="p">{money(a.price_monthly)}/month</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </>
  );
}
