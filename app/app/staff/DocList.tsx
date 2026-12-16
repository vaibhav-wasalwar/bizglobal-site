import ActionForm from "@/components/ActionForm";
import type { DocType } from "@/lib/staff";
import { addDocType, removeDocType } from "./actions";

/** The business's own list of documents it collects from each staff member. */
export default function DocList({ types }: { types: DocType[] }) {
  return (
    <>
      <p className="muted" style={{ marginTop: 0 }}>Every staff profile shows which of these are uploaded and which are missing.</p>
      {types.length === 0 ? <p className="muted">The list is empty. Add the first document below.</p> : (
        <ul className="sp-types">{types.map((t) => (
          <li key={t.id}><b>{t.name}</b><span className={`badge ${t.required ? "b" : "n"}`}>{t.required ? "Required" : "Optional"}</span>
            <form action={removeDocType}><input type="hidden" name="id" value={t.id} /><button className="app-btn sm" title={`Remove ${t.name} from the list`}>✕</button></form></li>
        ))}</ul>
      )}
      <ActionForm action={addDocType} submit="Add to list">
        <label>Document name<input name="name" maxLength={60} required placeholder="e.g. Food handler certificate" /></label>
        <label className="check"><input type="checkbox" name="required" defaultChecked /> Required for every staff member</label>
      </ActionForm>
      <p className="muted" style={{ fontSize: 13.5, marginBottom: 0 }}>Removing a document from the list doesn&apos;t delete files you already uploaded.</p>
    </>
  );
}
