"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import BrandLogo from "@/components/BrandLogo";
import PIcon from "@/components/PIcon";

const ITEMS = [["/staff", "Home", "home"], ["/staff/attendance", "Attendance", "calendar"], ["/staff/requests", "Requests", "send"], ["/staff/salary", "Salary", "rupee"], ["/staff/documents", "Documents", "file"]];

export default function Nav({ business, salary }: { business: string; salary: boolean }) {
  const path = usePathname();
  return (
    <nav className="sa-nav" aria-label="Staff app">
      <Link href="/staff" className="brand"><BrandLogo tone="dark" height={26} /><small>{business}</small></Link>
      {ITEMS.filter(([h]) => salary || h !== "/staff/salary").map(([h, l, i]) => {
        const on = h === "/staff" ? path === h : path.startsWith(h);
        return <Link key={h} href={h} className={on ? "on" : ""} aria-current={on ? "page" : undefined}><PIcon name={i} size={23} />{l}</Link>;
      })}
    </nav>
  );
}
