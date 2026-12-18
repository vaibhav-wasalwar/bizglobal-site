import Link from "next/link";
import { redirect } from "next/navigation";
import { openBusiness } from "@/lib/biz";
import { planLock } from "@/lib/plan-lock";
import { waLink } from "@/lib/content";
import { razorpayReady } from "@/lib/razorpay";
import { NavIcon } from "../icons";

export const metadata = { title: "Your plan" };

const TITLE = { trial: "Your free trial has ended", paused: "Your account is paused", cancelled: "Your account is closed" };

/** The only page, with Help, that opens when the trial is over or the account is paused. Nothing is deleted meanwhile. */
export default async function PlanPage() {
  const { me, biz } = await openBusiness();
  const lock = planLock(biz);
  if (!lock) redirect("/app");
  return (
    <div className="app-card na-card">
      <span className="na-icon"><NavIcon name="shield" /></span>
      <h1>{TITLE[lock]}</h1>
      <p className="muted">{me.role === "owner" ? <>Your bills, customers and menu are safe. Pay online or talk to us to choose a plan, and {biz.name} opens again straight away.</> : <>Ask the owner of {biz.name} to contact BizGlobal. Nothing has been deleted.</>}</p>
      <div className="btn-row" style={{ gap: 10, justifyContent: "center" }}>
        {me.role === "owner" && lock !== "cancelled" && razorpayReady() && <Link className="app-btn pri" href="/app/billing">Pay online &amp; continue</Link>}
        <a className={`app-btn${me.role === "owner" && lock !== "cancelled" && razorpayReady() ? "" : " pri"}`} href={waLink(`Hi! I want to continue using BizGlobal for ${biz.name}.`)} target="_blank" rel="noreferrer">Message us on WhatsApp</a>
        <Link className="app-btn" href="/app/help">Help &amp; support</Link>
      </div>
    </div>
  );
}
