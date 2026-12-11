// Site art: hand-coloured files in public/art/color win over the black and
// white line art in public/art/lineart, by file name. The list comes from
// scripts/art/art-manifest.mjs (runs before build and dev).
import manifest from "./art-manifest.json";

// v = short content hash, so a repainted file gets a new URL past the cache.
const COLORED: Record<string, { ext: string; v: string }> = manifest;

/** URL of a drawing by name, e.g. artSrc("island-games"). */
export function artSrc(name: string): string {
  const art = COLORED[name];
  return art ? `/art/color/${name}.${art.ext}?v=${art.v}` : `/art/lineart/${name}.svg`;
}

/** Whether a hand-coloured version of a drawing exists. */
export function hasColor(name: string): boolean {
  return name in COLORED;
}
