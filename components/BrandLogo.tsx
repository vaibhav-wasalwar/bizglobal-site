import { brand } from "@/lib/content";

/**
 * The brand logo image. tone="dark" = dark text (for light backgrounds),
 * "light" = white text (for dark backgrounds), "auto" follows the app theme
 * (white on the dark app, dark when html[data-theme=light]).
 */
export default function BrandLogo({ tone = "dark", height = 34 }: { tone?: "dark" | "light" | "auto"; height?: number }) {
  const w = Math.round((height * 1188) / 197);
  const img = (src: string, cls: string) => (
    // eslint-disable-next-line @next/next/no-img-element
    <img src={src} alt={`${brand.name} logo`} width={w} height={height} className={`brand-logo ${cls}`} style={{ height, width: "auto" }} />
  );
  if (tone === "auto") return <>{img("/logo-light.png", "bl-on-dark")}{img("/logo-dark.png", "bl-on-light")}</>;
  return img(tone === "light" ? "/logo-light.png" : "/logo-dark.png", "");
}
