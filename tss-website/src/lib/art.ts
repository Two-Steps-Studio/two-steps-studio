// Site art: hand-coloured files in public/art/color win over the black and
// white line art in public/art/lineart, by file name. The list comes from
// scripts/art/art-manifest.mjs (runs before build and dev).
import manifest from "./art-manifest.json";

const COLORED: Record<string, string> = manifest;

/** URL of a drawing by name, e.g. artSrc("island-games"). */
export function artSrc(name: string): string {
  const ext = COLORED[name];
  return ext ? `/art/color/${name}.${ext}` : `/art/lineart/${name}.svg`;
}

/** Whether a hand-coloured version of a drawing exists. */
export function hasColor(name: string): boolean {
  return name in COLORED;
}
