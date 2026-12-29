// Site art: hand-coloured files in public/art/color win over the black and
// white line art in public/art/lineart, by file name. Page scenes ("scene-*",
// scripts/art/scenes.py) have a flat-coloured version until they are painted. The list comes from
// scripts/art/art-manifest.mjs (runs before build and dev).
import manifest from "./art-manifest.json";

// v = short content hash, so a repainted file gets a new URL past the cache.
// web = smaller copies of a PNG in public/art/web (.avif and .webp), named by that hash.
const COLORED: Record<string, { ext: string; v: string; web?: string }> = manifest;

/**
 * URL of a drawing by name, e.g. artSrc("island-games"). A painted one is
 * AVIF; browsers that can't show it get the WebP copy from AVIF_FALLBACK.
 * Pass "webp" where nothing can fall back, like link previews.
 */
export function artSrc(name: string, format: "avif" | "webp" = "avif"): string {
  const art = COLORED[name];
  if (!art) return `/art/${name.startsWith("scene-") ? "scenes" : "lineart"}/${name}.svg`;
  return art.web ? `/art/web/${art.web}.${format}` : `/art/color/${name}.${art.ext}?v=${art.v}`;
}

/** The small islands from scripts/art/scenes.py: one per page, and a few for sections. */
export const SCENES = [
  "music", "podcasts", "beats", "plugins",
  "library", "games-about",
  "tools", "dev-about",
  "community", "journal", "collaborate", "contact", "download", "recruitment", "search",
  "create", "build", "inspire", "voice", "cinema", "welcome", "feedback",
] as const;
export type SceneName = (typeof SCENES)[number];

/** Whether a hand-coloured version of a drawing exists. */
export function hasColor(name: string): boolean {
  return name in COLORED;
}

/**
 * Inline script for <head>: a drawing whose AVIF does not load is asked for
 * again as WebP. One listener instead of <picture>, because the city map and
 * the sprites are <image> inside SVG, which has no other formats to offer.
 */
export const AVIF_FALLBACK = `addEventListener("error",function(e){var t=e.target,a=t.tagName==="IMG"?"src":"href",u=t.getAttribute&&t.getAttribute(a);if(u&&/^\\/art\\/web\\/.*\\.avif$/.test(u))t.setAttribute(a,u.replace(/avif$/,"webp"))},true)`;
