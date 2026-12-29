// Lists the hand-coloured art in public/art/color into
// src/lib/art-manifest.json, so artSrc() (src/lib/art.ts) can serve a
// coloured file when one exists and the line art otherwise. Runs before
// every build and dev start; dropping a file in with the right name is all
// it takes. Each entry carries a short content hash that artSrc() adds to
// the URL, so a repainted file under the same name is not served from cache.
//
// PNGs straight from Krita are huge (an island is 2360 px wide, ~650 KB) and
// the site is served from kenic's home connection, so each PNG also gets
// smaller copies in public/art/web (not in git, rebuilt when the PNG
// changes): AVIF, which the site serves, and WebP, about twice as heavy, for
// browsers without AVIF and for link previews. The PNG stays the source.
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";

const root = path.resolve(import.meta.dirname, "../..");
const dir = path.join(root, "public/art/color");
const webDir = path.join(root, "public/art/web");
const out = path.join(root, "src/lib/art-manifest.json");
const EXT = /\.(webp|png|svg)$/i;
// Prefer the lightest format when the same drawing exists twice.
const RANK = { webp: 0, svg: 1, png: 2 };
// Widest the site ever draws a file (an island at 2x on a wide screen).
const MAX_WIDTH = 1100;
const FORMATS = {
  avif: { quality: 60, effort: 4 },
  webp: { quality: 80, alphaQuality: 90, effort: 5 },
};

let files = [];
try {
  files = readdirSync(dir).filter((f) => EXT.test(f));
} catch {} // no folder yet: nothing coloured
const best = {};
for (const file of files) {
  const ext = file.split(".").pop().toLowerCase();
  const name = file.slice(0, -(ext.length + 1));
  if (!(name in best) || RANK[ext] < RANK[best[name]]) best[name] = ext;
}
const version = (name, ext) =>
  createHash("sha1").update(readFileSync(path.join(dir, `${name}.${ext}`))).digest("hex").slice(0, 8);

// Copies of a PNG, named by the PNG's hash and the width, so an unchanged
// PNG is not converted again. Old copies are removed.
mkdirSync(webDir, { recursive: true });
const keep = new Set();
const manifest = {};
await Promise.all(Object.entries(best).sort(([a], [b]) => a.localeCompare(b)).map(async ([name, ext]) => {
  const v = version(name, ext);
  if (ext !== "png") {
    manifest[name] = { ext, v };
    return;
  }
  manifest[name] = { ext, v, web: `${name}-${v}-${MAX_WIDTH}` };
  for (const [format, options] of Object.entries(FORMATS)) {
    const file = `${manifest[name].web}.${format}`;
    keep.add(file);
    if (existsSync(path.join(webDir, file))) continue;
    await sharp(path.join(dir, `${name}.png`))
      .resize({ width: MAX_WIDTH, withoutEnlargement: true })
      .toFormat(format, options)
      .toFile(path.join(webDir, file));
  }
}));
for (const file of readdirSync(webDir)) if (!keep.has(file)) rmSync(path.join(webDir, file));

const next = JSON.stringify(manifest, null, 2) + "\n";
let prev = "";
try {
  prev = readFileSync(out, "utf8");
} catch {}
if (prev !== next) writeFileSync(out, next);
console.log(`[art] ${Object.keys(manifest).length} coloured file(s) in public/art/color`);
