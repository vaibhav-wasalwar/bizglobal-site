import Link from "next/link";
import { brand } from "@/lib/content";

/** Split sign-in layout: welcome text on the left, white card on the right. */
export default function AuthShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  const accent = brand.name.startsWith("Biz") ? brand.name.slice(3) : "";
  return (
    <div className="auth-page">
      <div className="auth-rings" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="auth-split">
        <div className="auth-hero">
          <Link href="/" className="auth-brand" aria-label={`${brand.name} home`}>
            <span className="logo-mark">{brand.name.charAt(0)}</span>
            <b>{accent ? <>BIZ<em>{accent.toUpperCase()}</em></> : brand.name.toUpperCase()}</b>
          </Link>
          <p className="auth-welcome">Welcome to<br />{brand.name} <em>Workspace</em></p>
          <p className="auth-powered">Powered by <b>{brand.name}</b> · Reviews, loyalty, billing &amp; daily business tools.</p>
        </div>
        <div>
          <div className={`auth-card${wide ? " wide" : ""}`}>{children}</div>
        </div>
      </div>
      <p className="auth-foot">{brand.name} Workspace · Secure sign-in for businesses, customers &amp; team. <Link href="/">← Back to site</Link></p>
    </div>
  );
}
