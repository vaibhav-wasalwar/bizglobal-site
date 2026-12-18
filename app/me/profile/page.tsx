import { requireSql } from "@/lib/db";
import { requireCustomer, prettyPhone } from "@/lib/me";
import ActionForm from "@/components/ActionForm";
import { saveProfile } from "../actions";

export default async function Profile() {
  const me = await requireCustomer();
  const sql = requireSql();
  const [row] = (await sql`SELECT to_char(max(birthday), 'YYYY-MM-DD') AS birthday FROM customers WHERE phone = ${me.phone}`) as { birthday: string | null }[];
  return (
    <>
      <h1>My profile</h1>
      <div className="app-card" style={{ maxWidth: 560 }}>
        <ActionForm action={saveProfile} submit="Save profile" resetOnSuccess={false}>
          <label>Phone number<input value={prettyPhone(me.phone)} disabled /></label>
          <label>Your name<input name="name" defaultValue={me.name} maxLength={120} placeholder="So shops know what to call you" /></label>
          <label>Birthday (optional)<input name="birthday" type="date" defaultValue={row?.birthday || ""} disabled={!!row?.birthday} /></label>
          <p className="muted" style={{ margin: 0, fontSize: 14 }}>{row?.birthday ? "To correct your birthday, ask the shop. " : "Check your birthday before saving: you can add it only once. "}Your name and birthday are shared only with shops you have visited, so they can send you birthday offers.</p>
        </ActionForm>
      </div>
    </>
  );
}
