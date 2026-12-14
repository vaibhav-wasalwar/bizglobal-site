import Link from "next/link";
import { waLink } from "@/lib/content";
import WaIcon from "./WaIcon";

export default function Floating() {
  return (
    <>
      <a className="btn btn-green float-wa" href={waLink()} target="_blank" rel="noopener"><WaIcon size={24} /> WhatsApp us</a>
      <div className="mobile-bar">
        <Link className="btn btn-primary" href="/#plans">See prices</Link>
        <a className="btn btn-green" href={waLink()} target="_blank" rel="noopener"><WaIcon size={22} /> WhatsApp us</a>
      </div>
    </>
  );
}
