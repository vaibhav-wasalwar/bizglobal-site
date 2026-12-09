import Link from "next/link";
import { brand } from "@/lib/content";

// Placeholder logo. Replace with <Image src="/logo.svg" .../> when you have one.
export default function Logo() {
  return (
    <Link href="/" className="logo" aria-label={`${brand.name} home`}>
      <span className="logo-mark">{brand.name.charAt(0)}</span>
      <span>
        <b>{brand.name}</b>
        <small>{brand.tagline}</small>
      </span>
    </Link>
  );
}
