import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBusiness } from "@/lib/biz";
import { accessLabel, isAccessKey, levelOf } from "@/lib/access";
import { logBlocked } from "@/lib/activity";
import { NavIcon } from "../icons";

export const metadata = { title: "No access" };

/** Where a store manager lands after opening, or trying to change, something the owner didn't allow. */
export default async function NoAccess({ searchParams }: { searchParams: Promise<{ m?: string; view?: string }> }) {
  const [{ me, biz }, { m = "", view }] = await Promise.all([requireBusiness(), searchParams]);
  if (me.role === "owner") redirect("/app");
  const label = accessLabel(m);
  const level = isAccessKey(m) ? levelOf(me, m) : "none";
  const viewOnly = view === "1" && level === "view";
  if (level === "none" && label !== "this page") logBlocked(me, m, label);
  return (
    <div className="app-card na-card">
      <span className="na-icon"><NavIcon name="shield" /></span>
      <h1>{viewOnly ? <>You can only view {label}</> : <>You don&apos;t have access to {label}</>}</h1>
      <p className="muted">{viewOnly ? <>Nothing was changed. Ask the owner of {biz.name} if you need to make changes here.</> : <>Ask the owner of {biz.name} if you need this page. They can turn it on for you.</>}</p>
      <Link className="app-btn pri" href="/app">Back to dashboard</Link>
    </div>
  );
}
