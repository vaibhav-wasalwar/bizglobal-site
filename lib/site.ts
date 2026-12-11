/**
 * Public address of the website (the pages on Vercel). API routes can run on another host
 * (Render) behind a rewrite, so redirects and links must use this, not the address the
 * request arrived on. Set NEXT_PUBLIC_SITE_URL on every host; falls back to the request's own origin.
 */
export function publicOrigin(req: Request) {
  const fixed = process.env.NEXT_PUBLIC_SITE_URL?.trim().replace(/\/+$/, "");
  return fixed || new URL(req.url).origin;
}

/** Absolute URL on the public website, e.g. publicUrl("/login", req). */
export const publicUrl = (path: string, req: Request) => new URL(path, publicOrigin(req) + "/");
