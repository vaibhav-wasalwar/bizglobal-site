import { redirect } from "next/navigation";
import { currentUser, type User } from "./users";

/** For pages under /me: the signed-in customer, or redirect. */
export async function requireCustomer(): Promise<User & { phone: string }> {
  const me = await currentUser();
  if (!me) redirect("/login");
  if (me.kind === "business") redirect("/app");
  if (me.kind !== "customer" || !me.phone) redirect("/account");
  return me as User & { phone: string };
}

/** "919876543210" -> "+91 98765 43210" */
export function prettyPhone(p: string) {
  const d = String(p || "");
  if (d.length === 12 && d.startsWith("91")) return `+91 ${d.slice(2, 7)} ${d.slice(7)}`;
  return d ? `+${d}` : "";
}
