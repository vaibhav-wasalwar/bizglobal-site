"use client";
import { usePathname } from "next/navigation";
import Header from "./Header";
import Footer from "./Footer";
import Floating from "./Floating";

const BARE = ["/login", "/register", "/join", "/forgot", "/reset", "/admin/login", "/app", "/team", "/f", "/me", "/m", "/staff"];

/** Hides the marketing header/footer on sign-in pages. */
export default function SiteChrome({ children }: { children: React.ReactNode }) {
  const path = usePathname() || "/";
  const bare = BARE.some((p) => path === p || path.startsWith(p + "/"));
  if (bare) return <main id="main">{children}</main>;
  return (
    <>
      <Header />
      <main id="main">{children}</main>
      <Footer />
      <Floating />
    </>
  );
}
