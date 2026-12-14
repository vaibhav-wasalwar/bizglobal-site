import Link from "next/link";
import BrandLogo from "./BrandLogo";
import { brand } from "@/lib/content";

/** Split sign-in layout: welcome text on the left, white card on the right. */
export default function AuthShell({ children, wide }: { children: React.ReactNode; wide?: boolean }) {
  return (
    <div className="auth-page">
      <div className="auth-rings" aria-hidden="true"><i /><i /><i /><i /><i /></div>
      <div className="auth-split">
        <div className="auth-hero">
          <Link href="/" className="auth-brand" aria-label={`${brand.name} home`}>
            <BrandLogo tone="dark" height={44} />
          </Link>
          <p className="auth-welcome">Welcome to<br />{brand.name} <em>Workspace</em></p>
          <p className="auth-powered">Powered by <b>{brand.name}</b> · Reviews, loyalty, billing &amp; daily business tools.</p>
        </div>
        <div>
          <div className={`auth-card${wide ? " wide" : ""}`}>
            <Link href="/" className="auth-back-btn" aria-label={`Back to ${brand.name} website`} title="Back to website">
              <svg viewBox="0 0 24 24" width="40" height="40" aria-hidden="true">
                <rect width="24" height="24" rx="7" fill="#0b0c0f" />
                <path d="M13.6 7.6 9.2 12l4.4 4.4" fill="none" stroke="#fff" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </Link>
            {children}
          </div>
        </div>
      </div>
      <p className="auth-foot">{brand.name} Workspace · Secure sign-in for businesses, customers &amp; team.</p>
    </div>
  );
}
