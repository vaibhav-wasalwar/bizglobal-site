import Link from "next/link";
import { waLink } from "@/lib/content";

export default function Floating() {
  return (
    <>
      <a className="btn btn-green float-wa" href={waLink()} target="_blank" rel="noopener">💬 WhatsApp us</a>
      <div className="mobile-bar">
        <Link className="btn btn-primary" href="/#plans">See prices</Link>
        <a className="btn btn-green" href={waLink()} target="_blank" rel="noopener">WhatsApp us</a>
      </div>
    </>
  );
}
