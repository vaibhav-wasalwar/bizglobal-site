import Link from "next/link";
import { brand } from "@/lib/content";

export default function AuthShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="auth-page">
      <div>
        <div className={`auth-card${wide ? " wide" : ""}`}>
          <Link href="/" className="auth-brand">
            <span className="logo-mark">{brand.name.charAt(0)}</span>
            <b>{brand.name}</b>
          </Link>
          {children}
        </div>
        <div style={{ textAlign: "center" }}><Link href="/" className="auth-back">← Back to {brand.name}</Link></div>
      </div>
    </div>
  );
}
