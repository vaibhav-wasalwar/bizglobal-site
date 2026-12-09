import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // Hide the Next.js dev-mode "N" badge.
  devIndicators: false,
  // Menu uploads (Excel/CSV) are sent through a server action; allow up to ~6 MB.
  experimental: { serverActions: { bodySizeLimit: "6mb" } },
  serverExternalPackages: ["read-excel-file", "write-excel-file"],
};

export default nextConfig;
