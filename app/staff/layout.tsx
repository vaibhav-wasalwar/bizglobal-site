import type { Metadata, Viewport } from "next";
import "./staff.css";

export const metadata: Metadata = { title: { default: "Staff app", template: "%s | Staff app" }, robots: { index: false }, referrer: "no-referrer", appleWebApp: { capable: true, title: "Staff app" } };
export const viewport: Viewport = { themeColor: "#f4f6fa" };
export const dynamic = "force-dynamic";

export default function StaffRoot({ children }: { children: React.ReactNode }) {
  return <div className="sa">{children}</div>;
}
