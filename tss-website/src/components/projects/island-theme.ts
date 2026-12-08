import { artSrc } from "@/lib/art";
import type { Island } from "@/lib/projects";

// Static class strings per island so Tailwind sees them at build time.
// Studio uses the Ocean colour (the general / studio colour).
// `accent` sets --accent to the department's full-strength art colour, for
// title shadows and doodles (decoration only, never text on its own).
export const ISLAND_THEME: Record<Island, { bg: string; ink: string; hoverInk: string; ring: string; accent: string }> = {
  studio: { bg: "bg-ocean-bg", ink: "text-ocean-ink", hoverInk: "group-hover:text-ocean-ink", ring: "hover:border-ocean-ink/40 focus-visible:ring-ocean-ink", accent: "[--accent:var(--color-ocean-art)]" },
  games: { bg: "bg-games-bg", ink: "text-games-ink", hoverInk: "group-hover:text-games-ink", ring: "hover:border-games-ink/40 focus-visible:ring-games-ink", accent: "[--accent:var(--color-games-art)]" },
  records: { bg: "bg-records-bg", ink: "text-records-ink", hoverInk: "group-hover:text-records-ink", ring: "hover:border-records-ink/40 focus-visible:ring-records-ink", accent: "[--accent:var(--color-records-art)]" },
  films: { bg: "bg-films-bg", ink: "text-films-ink", hoverInk: "group-hover:text-films-ink", ring: "hover:border-films-ink/40 focus-visible:ring-films-ink", accent: "[--accent:var(--color-films-art)]" },
  dev: { bg: "bg-dev-bg", ink: "text-dev-ink", hoverInk: "group-hover:text-dev-ink", ring: "hover:border-dev-ink/40 focus-visible:ring-dev-ink", accent: "[--accent:var(--color-dev-art)]" },
};

export const islandArt = (island: Island) => artSrc(`island-${island}`);

/** Link-preview image: social sites don't render SVG, so until an island is
 *  painted (PNG/WebP in public/art/color) use its 1200x630 PNG card from
 *  public/og/ (line art on the island colour). */
export function islandOgImage(island: Island): string {
  const art = islandArt(island);
  return art.endsWith(".svg") ? `/og/island-${island}.png` : art;
}
