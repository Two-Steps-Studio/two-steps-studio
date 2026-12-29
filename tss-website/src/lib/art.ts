// Site art: hand-coloured files in public/art/color win over the black and
// white line art in public/art/lineart, by file name. Page scenes ("scene-*",
// scripts/art/scenes.py) have a flat-coloured version until they are painted. The list comes from
// scripts/art/art-manifest.mjs (runs before build and dev).
import manifest from "./art-manifest.json";

// v = short content hash, so a repainted file gets a new URL past the cache.
// web = smaller WebP copy of a PNG in public/art/web, named by that hash.
const COLORED: Record<string, { ext: string; v: string; web?: string }> = manifest;

/** URL of a drawing by name, e.g. artSrc("island-games"). */
export function artSrc(name: string): string {
  const art = COLORED[name];
  if (!art) return `/art/${name.startsWith("scene-") ? "scenes" : "lineart"}/${name}.svg`;
  return art.web ? `/art/web/${art.web}` : `/art/color/${name}.${art.ext}?v=${art.v}`;
}

/** The small islands from scripts/art/scenes.py: one per page, and a few for sections. */
export const SCENES = [
  "music", "podcasts", "beats", "plugins",
  "library", "games-about",
  "tools", "dev-about",
  "community", "journal", "collaborate", "contact", "download", "recruitment", "search",
  "create", "build", "inspire", "voice", "cinema",
] as const;
export type SceneName = (typeof SCENES)[number];

/** Whether a hand-coloured version of a drawing exists. */
export function hasColor(name: string): boolean {
  return name in COLORED;
}
