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
  async rewrites() {
    if (!apiOrigin) return [];
    // beforeFiles: forward even though the same routes exist in this app.
    return { beforeFiles: [{ source: "/api/:path*", destination: `${apiOrigin}/api/:path*` }], afterFiles: [], fallback: [] };
  },
};

export default nextConfig;
