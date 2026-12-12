import Link from "next/link";
import BrandLogo from "./BrandLogo";
import { brand } from "@/lib/content";

export default function Logo({ tone = "dark" }: { tone?: "dark" | "light" }) {
  return (
    <Link href="/" className="logo" aria-label={`${brand.name} home`}>
      <BrandLogo tone={tone} height={32} />
    </Link>
  );
}
