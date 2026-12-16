import Link from "next/link";
import { redirect } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import { findInvite } from "@/lib/staff-invite";
import { staffOrNull } from "@/lib/staff-session";
import { firstName, initials } from "@/lib/portal-text";
import { Empty } from "../../bits";
import StaffLogin from "../../StaffLogin";
import Welcome from "./Welcome";

export const metadata = { title: "Staff app invite" };

export default async function Invite({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const inv = await findInvite(token);
  if (!inv && (await staffOrNull())) redirect("/staff"); // used already, by the person who is logged in here
  return (
    <div className="sa-auth"><div>
      <BrandLogo tone="dark" height={28} />
      {!inv ? <Empty icon="lock" title="This invite doesn't work any more" text="It was used already, or it is older than 24 hours. Ask your owner for a new one."><Link className="sa-btn pri" href="/staff/login">Go to staff login</Link></Empty> : (
        <Welcome name={firstName(inv.name)} text={`${inv.business} added you${inv.role ? ` as ${inv.role}` : " to their staff"}`} initials={initials(inv.name)} button={inv.needsOldPin ? "Continue" : "Set my PIN"}>
          <StaffLogin invite={{ token, phone: inv.phone, needsOldPin: inv.needsOldPin }} />
        </Welcome>
      )}
    </div></div>
  );
}
