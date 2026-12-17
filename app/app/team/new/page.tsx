import Link from "next/link";
import { requireOwner } from "@/lib/biz";
import AccessForm from "../AccessForm";
import { saveManager } from "../actions";

export const metadata = { title: "Add store manager" };

export default async function NewManager() {
  const { biz } = await requireOwner("team");
  return (
    <>
      <div className="app-top"><div><h1>Add store manager</h1><p className="muted" style={{ margin: 0 }}>Create their login and choose what they can open. You can change this any time.</p></div><Link className="app-btn" href="/app/team">Cancel</Link></div>
      <AccessForm off={biz.off_modules} action={saveManager} />
    </>
  );
}
