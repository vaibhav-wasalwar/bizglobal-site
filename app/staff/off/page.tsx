import { redirect } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import { staffOffAt } from "@/lib/staff-session";
import { logout } from "../actions";
import { Empty } from "../bits";

export const metadata = { title: "Login is off" };

export default async function Off() {
  const business = await staffOffAt();
  if (!business) redirect("/staff");
  return (
    <div className="sa-auth"><div><BrandLogo tone="dark" height={28} />
      <Empty icon="lock" title="Your login is off" text={`${business} has switched off your staff app, or marked that you left. For old salary slips, ask your owner.`}>
        <form action={logout} style={{ display: "contents" }}><button className="sa-btn">Use another number</button></form>
      </Empty>
    </div></div>
  );
}
