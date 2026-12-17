"use client";
import { useState } from "react";

/** Password input with a show/hide eye button. */
export default function PasswordField({ name = "password", autoComplete = "current-password", required = true }: { name?: string; autoComplete?: string; required?: boolean }) {
  const [show, setShow] = useState(false);
  return (
    <span className="pw-wrap">
      <input name={name} type={show ? "text" : "password"} autoComplete={autoComplete} required={required} />
      <button type="button" className="pw-eye" onClick={() => setShow(!show)} aria-label={show ? "Hide password" : "Show password"} aria-pressed={show}>
        <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
          <path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" />
          {show && <path d="M3 3l18 18" />}
        </svg>
      </button>
    </span>
  );
}
