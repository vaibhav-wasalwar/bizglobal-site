import ActionForm from "@/components/ActionForm";
import PasswordField from "@/components/PasswordField";
import { ACCESS, LEVELS, levelOf, switchOf, type Access } from "@/lib/access";
import { isOn } from "@/lib/modules";
import type { ActionState } from "../actions";

type Person = { id: number; name: string; email: string; phone: string; active: boolean; access: Access };

/** Add a store manager, or change the login and access of one. */
export default function AccessForm({ person, off, action }: { person?: Person; off: string[]; action: (s: ActionState, f: FormData) => Promise<ActionState> }) {
  const who = { role: "manager", access: person?.access };
  const group = (title: string, start: boolean) => (
    <fieldset className="ac-set">
      <legend>{title}</legend>
      {ACCESS.filter((a) => (a.start === "full") === start).map((a) => (
        <div key={a.key} className="ac-row">
          <div><b>{a.label}</b>{a.note && <span className="muted">{a.note}</span>}</div>
          {!isOn(off, switchOf(a.key)) ? <span className="muted">Not on for your business</span> : (
            <div className="seg3" role="radiogroup" aria-label={a.label}>
              {LEVELS.filter((l) => !a.onOff || l.key !== "view").map((l) => <label key={l.key} className={l.key}><input type="radio" name={`m_${a.key}`} value={l.key} defaultChecked={levelOf(who, a.key) === l.key} /><span>{a.onOff ? (l.key === "full" ? "Allowed" : "Not allowed") : l.label}</span></label>)}
            </div>
          )}
        </div>
      ))}
    </fieldset>
  );
  return (
    <div className="ac-form">
      <ActionForm action={action} submit={person ? "Save changes" : "Create login"} resetOnSuccess={false} keep>
        {person && <input type="hidden" name="id" value={person.id} />}
        <div className="ac-grid">
          <div className="ac-col">
            <div className="app-card">
              <h2>Login details</h2>
              <div className="form">
                <label>Name<input name="name" required maxLength={120} defaultValue={person?.name} autoComplete="off" /></label>
                <label>Email<input name="email" type="email" required maxLength={200} defaultValue={person?.email} autoComplete="off" /></label>
                <label>Mobile number<input name="phone" inputMode="tel" maxLength={30} defaultValue={person?.phone ? `+${person.phone}` : ""} autoComplete="off" /></label>
                <label>{person ? "New password (leave empty to keep the old one)" : "Starting password (8 characters or more)"}<PasswordField autoComplete="new-password" required={!person} /></label>
                <label className="ac-check"><input type="checkbox" name="active" defaultChecked={person?.active ?? true} /> Can sign in</label>
              </div>
            </div>
            <div className="app-card"><h2>Only you, always</h2><p className="muted" style={{ margin: 0, fontSize: 14.5 }}>Business settings, adding store managers, changing access, the activity log, and connecting Google or WhatsApp.</p></div>
          </div>
          <div className="app-card">
            <h2>What can they open?</h2>
            {group("On by default", true)}
            {group("Off until you allow", false)}
          </div>
        </div>
      </ActionForm>
    </div>
  );
}
