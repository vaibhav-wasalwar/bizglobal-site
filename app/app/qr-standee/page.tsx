import Link from "next/link";
import { redirect } from "next/navigation";
import { requireBusiness } from "@/lib/biz";
import { canOpen } from "@/lib/access";
import { feedbackPath, menuPath } from "@/lib/public-link";
import { qrDataUrl, siteOrigin } from "@/lib/qr";
import { loadStandee } from "@/lib/standee-db";
import Editor from "./Editor";

export const metadata = { title: "QR standee design" };

/** Design the printed QR standee once (logo, brand colours, tagline, call-to-action); both QR print pages use it. */
export default async function StandeePage() {
  const [{ me, biz }, origin] = await Promise.all([requireBusiness(), siteOrigin()]);
  const menu = canOpen(me, biz.off_modules, "qr_menu"), reviews = canOpen(me, biz.off_modules, "reviews");
  if (me.role !== "owner" && !menu && !reviews) redirect("/app/no-access?m=qr_menu");
  const [{ s, logo }, menuQr, reviewQr] = await Promise.all([
    loadStandee(biz.id),
    qrDataUrl(`${origin}${menuPath(biz)}`, 500),
    qrDataUrl(`${origin}${feedbackPath(biz)}`, 500),
  ]);
  return (
    <>
      <div className="app-top">
        <div>
          <h1>QR standee design</h1>
          <p className="muted" style={{ margin: 0 }}>Upload your logo and the standee takes your brand colours. Used for your menu QR and review QR prints.</p>
        </div>
        <div style={{ display: "flex", gap: 10, flexWrap: "wrap" }}>
          {menu && <Link className="app-btn" href="/app/qr-menu/print">Print menu QR</Link>}
          {reviews && <Link className="app-btn" href="/app/reviews/print">Print review QR</Link>}
        </div>
      </div>
      <Editor initial={s} initialLogo={logo} name={biz.name} menuQr={menuQr} reviewQr={reviewQr} canEdit={me.role === "owner"} />
    </>
  );
}
