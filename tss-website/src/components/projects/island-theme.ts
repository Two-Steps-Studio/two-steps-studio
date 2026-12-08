import { artSrc } from "@/lib/art";
import type { Island } from "@/lib/projects";

// Static class strings per island so Tailwind sees them at build time.
// Studio uses the Ocean colour (the general / studio colour).
export const ISLAND_THEME: Record<Island, { bg: string; ink: string; hoverInk: string; ring: string }> = {
  studio: { bg: "bg-ocean-bg", ink: "text-ocean-ink", hoverInk: "group-hover:text-ocean-ink", ring: "hover:border-ocean-ink/40 focus-visible:ring-ocean-ink" },
  games: { bg: "bg-games-bg", ink: "text-games-ink", hoverInk: "group-hover:text-games-ink", ring: "hover:border-games-ink/40 focus-visible:ring-games-ink" },
  records: { bg: "bg-records-bg", ink: "text-records-ink", hoverInk: "group-hover:text-records-ink", ring: "hover:border-records-ink/40 focus-visible:ring-records-ink" },
  films: { bg: "bg-films-bg", ink: "text-films-ink", hoverInk: "group-hover:text-films-ink", ring: "hover:border-films-ink/40 focus-visible:ring-films-ink" },
  dev: { bg: "bg-dev-bg", ink: "text-dev-ink", hoverInk: "group-hover:text-dev-ink", ring: "hover:border-dev-ink/40 focus-visible:ring-dev-ink" },
};

export const islandArt = (island: Island) => artSrc(`island-${island}`);
