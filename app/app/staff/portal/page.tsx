import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import { requireModule } from "@/lib/biz";
import { settingsFor } from "@/lib/portal";
import { KIND, KINDS } from "@/lib/portal-text";
import { saveSettings } from "../app/actions";
import "../../requests/portal.css";

export const metadata = { title: "Staff portal settings" };
const Switch = ({ name, on, label }: { name: string; on: boolean; label: string }) => <label className="sw"><input type="checkbox" role="switch" name={name} defaultChecked={on} aria-label={label} /><i /></label>;

export default async function PortalSettings() {
  const { me, biz } = await requireModule("staff");
  const s = await settingsFor(biz.id);
  return (
    <>
      <div className="app-top"><div><h1>Staff portal settings</h1><p className="muted" style={{ margin: 0 }}>What staff can do in the staff app, and who can answer them.</p></div><Link className="app-btn" href="/app/staff/app">Back to staff app</Link></div>
      {me.role !== "owner" ? <div className="app-card"><p className="muted" style={{ margin: 0 }}>Only the owner can change these settings.</p></div> : (
        <ActionForm action={saveSettings} submit="Save settings" resetOnSuccess={false}>
          <div className="ps-grid">
            <div className="app-card"><h2>What staff can ask for</h2>
              <div className="ps-k h"><span>Request</span><span>Allowed</span><span>Manager can approve</span></div>
              {KINDS.map((k) => <div className="ps-k" key={k}><b>{KIND[k].label}</b><Switch name={`on_${k}`} on={s.kinds[k].on} label={`Staff can ask for: ${KIND[k].label}`} /><Switch name={`mg_${k}`} on={s.kinds[k].manager} label={`Managers can approve: ${KIND[k].label}`} /></div>)}
              <p className="muted" style={{ fontSize: 14, margin: "14px 0 0" }}>When a manager can&apos;t approve a type, only the owner can. Advances and changes of details are shown only to managers you allow under Team &amp; invites to see salaries and documents.</p>
            </div>
            <div className="ps-col">
              <div className="app-card"><h2>Leave</h2><label className="ps-row"><span>Paid leaves each month</span><input name="paidLeaves" type="number" min={0} max={31} defaultValue={s.paidLeaves} required /></label>
                <div className="ps-row"><span>Unused leave moves to next month</span><Switch name="carry" on={s.carry} label="Unused leave moves to next month" /></div></div>
              <div className="app-card"><h2>Salary advance</h2><label className="ps-row"><span>Warn me above this % of earned salary</span><input name="warnPct" type="number" min={0} max={100} defaultValue={s.warnPct} required /></label></div>
              <div className="app-card"><h2>Salary</h2><div className="ps-row"><span>Staff can see their salary and slips</span><Switch name="slips" on={s.slips} label="Staff can see their salary and slips" /></div></div>
            </div>
          </div>
        </ActionForm>
      )}
    </>
  );
}
