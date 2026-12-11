import type { Metadata } from "next";
import { Bricolage_Grotesque, Figtree } from "next/font/google";
import SiteChrome from "@/components/SiteChrome";
import { brand } from "@/lib/content";
import "./globals.css";

const body = Figtree({ subsets: ["latin"], variable: "--f-body" });
const head = Bricolage_Grotesque({ subsets: ["latin"], variable: "--f-head", weight: ["700", "800"] });

export const metadata: Metadata = {
  title: { default: `${brand.name} | More Google reviews, loyalty cards & QR menus`, template: `%s | ${brand.name}` },
  description: "Simple growth tools for local businesses: Google reviews, digital loyalty cards, staff attendance and QR menus. Buy one or get a plan.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${body.variable} ${head.variable}`} suppressHydrationWarning>
      <head>
        <script dangerouslySetInnerHTML={{ __html: "try{if(localStorage.getItem('bg_theme')==='light')document.documentElement.dataset.theme='light'}catch(e){}" }} />
      </head>
      <body>
        <SiteChrome>{children}</SiteChrome>
      </body>
    </html>
  );
}
