import { artSrc } from "@/lib/art";
import type { Island } from "@/lib/projects";

// Static class strings per island so Tailwind sees them at build time.
// Studio uses the Ocean colour (the general / studio colour).
// `accent` sets --accent to the department's full-strength art colour, for
// doodles (decoration only, never text on its own). `poster` is a flat field
// of that colour with the text colour that reads on it (4.5:1).
export const ISLAND_THEME: Record<Island, { bg: string; ink: string; hoverInk: string; ring: string; accent: string; poster: string; doorHover: string }> = {
  studio: { bg: "bg-ocean-bg", ink: "text-ocean-ink", hoverInk: "group-hover:text-ocean-ink", ring: "hover:border-ocean-ink/40 focus-visible:ring-ocean-ink", accent: "[--accent:var(--color-ocean-art)]", poster: "bg-ocean-art text-on-accent", doorHover: "hover:bg-ocean-art hover:text-on-accent" },
  games: { bg: "bg-games-bg", ink: "text-games-ink", hoverInk: "group-hover:text-games-ink", ring: "hover:border-games-ink/40 focus-visible:ring-games-ink", accent: "[--accent:var(--color-games-art)]", poster: "bg-games-art text-white", doorHover: "hover:bg-games-art hover:text-white" },
  records: { bg: "bg-records-bg", ink: "text-records-ink", hoverInk: "group-hover:text-records-ink", ring: "hover:border-records-ink/40 focus-visible:ring-records-ink", accent: "[--accent:var(--color-records-art)]", poster: "bg-records-art text-on-accent", doorHover: "hover:bg-records-art hover:text-on-accent" },
  films: { bg: "bg-films-bg", ink: "text-films-ink", hoverInk: "group-hover:text-films-ink", ring: "hover:border-films-ink/40 focus-visible:ring-films-ink", accent: "[--accent:var(--color-films-art)]", poster: "bg-films-art text-on-accent", doorHover: "hover:bg-films-art hover:text-on-accent" },
  dev: { bg: "bg-dev-bg", ink: "text-dev-ink", hoverInk: "group-hover:text-dev-ink", ring: "hover:border-dev-ink/40 focus-visible:ring-dev-ink", accent: "[--accent:var(--color-dev-art)]", poster: "bg-dev-art text-on-accent", doorHover: "hover:bg-dev-art hover:text-on-accent" },
};

export const islandArt = (island: Island) => artSrc(`island-${island}`);

/** Link-preview image: social sites don't render SVG or AVIF, so until an island is
 *  painted (PNG/WebP in public/art/color) use its 1200x630 PNG card from
 *  public/og/ (line art on the island colour). */
export function islandOgImage(island: Island): string {
  const art = artSrc(`island-${island}`, "webp");
  return art.endsWith(".svg") ? `/og/island-${island}.png` : art;
}
