import type { NextConfig } from "next";

// API_ORIGIN = where the API runs (e.g. https://bizglobal-api.onrender.com). Set it ONLY on Vercel:
// then every /api/* request is forwarded there, and pages, server actions and cookies stay on Vercel's domain.
// On Render (and locally) leave it empty so the API routes answer themselves.
const apiOrigin = process.env.API_ORIGIN?.trim().replace(/\/+$/, "");

const nextConfig: NextConfig = {
  // Hide the Next.js dev-mode "N" badge.
  devIndicators: false,
  // Menu uploads (Excel/CSV) are sent through a server action; allow up to ~6 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  serverExternalPackages: ["read-excel-file", "write-excel-file"],
  // Safety rules for the browser: no other site may show ours in a frame, files are never guessed to be another type,
  // and full addresses are not passed on to other sites. The camera stays allowed for our own pages (staff documents).
  async headers() {
    return [{ source: "/:path*", headers: [
      { key: "Content-Security-Policy", value: "frame-ancestors 'self'; base-uri 'self'; object-src 'none'" },
      { key: "X-Frame-Options", value: "SAMEORIGIN" },
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "Strict-Transport-Security", value: "max-age=31536000" },
      { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=()" },
    ] }];
  },
  async rewrites() {
    if (!apiOrigin) return [];
    // beforeFiles: forward even though the same routes exist in this app.
    return { beforeFiles: [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
