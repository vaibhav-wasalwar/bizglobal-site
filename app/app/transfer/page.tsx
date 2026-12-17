import Link from "next/link";
import ActionForm from "@/components/ActionForm";
import Modal from "@/components/Modal";
import { requireModule, todayIST } from "@/lib/biz";
import { levelOf, roleName } from "@/lib/access";
import { branchesOf, shiftHistory, staffByBranch, type Shift } from "@/lib/branches";
import { longDay } from "@/lib/staff";
import { saveBranch } from "./actions";
import EndShift from "./EndShift";
import StaffPicker from "./StaffPicker";
import "./transfer.css";

export const metadata = { title: "Staff transfer" };
const PAGE = 50;
const STATE: Record<Shift["state"], [string, string]> = {
  active: ["Active", "g"], upcoming: ["Not started", "b"], done: ["Done", "n"], ended: ["Ended", "n"], early: ["Ended early", "n"], cancelled: ["Cancelled", "n"],
};
const dates = (h: Shift) => (h.till ? (h.till === h.from ? longDay(h.from) : `${longDay(h.from)} to ${longDay(h.till)}`) : h.state === "done" ? "Permanent" : `Permanent from ${longDay(h.from)}`);

/** Shift staff between the branches of the business. */
export default async function Transfer({ searchParams }: { searchParams: Promise<{ tab?: string; page?: string; add?: string; rename?: string }> }) {
  const [{ me, biz }, sp] = await Promise.all([requireModule("transfer"), searchParams]);
  const owner = me.role === "owner", edit = levelOf(me, "transfer") === "full", today = todayIST();
  const history = sp.tab === "history", page = Math.min(1000, Math.max(1, Math.floor(Number(sp.page)) || 1));
  const branches = await branchesOf(biz.id), main = branches.find((b) => b.main)!.id;
  const [staff, found] = await Promise.all([
    history ? [] : staffByBranch(biz.id, main, today),
    history ? shiftHistory(biz.id, today, PAGE + 1, (page - 1) * PAGE) : [],
  ]);
  const shifts = found.slice(0, PAGE), renaming = owner ? branches.find((b) => String(b.id) === sp.rename) : undefined;
  const here = "/app/transfer", log = `${here}?tab=history`;
  return (
    <>
      <div className="app-top">
        <div><h1>Staff transfer</h1><p className="muted" style={{ margin: 0 }}>{edit ? "Select staff, then shift them to another branch." : "See who works at which branch."}</p></div>
        {owner && <Link className="app-btn" href={`${here}?add=1`} scroll={false}>+ Add branch</Link>}
      </div>
      <nav className="tr-tabs" aria-label="Staff transfer">
        <Link href={here} className={history ? "" : "on"} aria-current={history ? undefined : "page"}>Staff</Link>
        <Link href={log} className={history ? "on" : ""} aria-current={history ? "page" : undefined}>Shift history</Link>
      </nav>

      {!history && branches.length === 1 && (
        <div className="app-card tr-first"><b>You have one branch now.</b> <span className="muted">{owner ? "Add your other branch to start shifting staff." : "The owner can add another branch, then staff can be shifted."}</span></div>
      )}
      {!history && <StaffPicker branches={branches} staff={staff} edit={edit} owner={owner} today={today} />}

      {history && (
        <div className="app-card tr-hist">
          {shifts.length === 0 ? <p className="muted" style={{ margin: "14px 0" }}>{page > 1 ? "Nothing more here." : "No one has been shifted yet."}</p> : shifts.map((h) => (
            <div key={h.id} className="tr-hr">
              <div className="tr-hn"><span className="tr-av" aria-hidden="true">{[...h.name][0]?.toUpperCase()}</span><span><b>{h.name}</b><small className="muted">{h.day === today ? `Today, ${h.at}` : longDay(h.day)}</small></span></div>
              <div><b>{h.fromName} → {h.toName}</b><small className="muted">{[dates(h), h.reason].filter(Boolean).join(" · ")}</small></div>
              <div><small className="muted">Shifted by</small><span>{h.by} ({roleName(h.byRole)})</span>{h.closedBy && <small className="muted">{h.state === "cancelled" ? "Cancelled" : "Ended"} by {h.closedBy}</small>}</div>
              <div className="tr-hs"><span className={`badge ${STATE[h.state][1]}`}>{STATE[h.state][0]}</span>
                {edit && (h.state === "active" || h.state === "upcoming") && <EndShift id={h.id} running={h.state === "active"} name={h.name} to={h.fromName} />}</div>
            </div>
          ))}
          {(page > 1 || found.length > PAGE) && <div className="btn-row" style={{ margin: "14px 0" }}>{page > 1 && <Link className="app-btn sm" href={`${log}&page=${page - 1}`}>Newer</Link>}{found.length > PAGE && <Link className="app-btn sm" href={`${log}&page=${page + 1}`}>Older</Link>}</div>}
        </div>
      )}

      {owner && (sp.add || renaming) && (
        <Modal title={renaming ? `Rename ${renaming.name}` : "Add branch"} close={here} width={440}>
          <ActionForm key={renaming?.id ?? "new"} action={saveBranch} submit={renaming ? "Save name" : "Add branch"} resetOnSuccess={false} keep>
            {renaming && <input type="hidden" name="id" value={renaming.id} />}
            <label>Branch name<input name="name" required minLength={2} maxLength={60} defaultValue={renaming?.name} placeholder="Area or street, like Station Road" autoComplete="off" autoFocus /></label>
          </ActionForm>
        </Modal>
      )}
    </>
  );
}
