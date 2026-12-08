// Lists the hand-coloured art in public/art/color into
// src/lib/art-manifest.json, so artSrc() (src/lib/art.ts) can serve a
// coloured file when one exists and the line art otherwise. Runs before
// every build and dev start; dropping a file in with the right name is all
// it takes.
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";

const root = path.resolve(import.meta.dirname, "../..");
const dir = path.join(root, "public/art/color");
const out = path.join(root, "src/lib/art-manifest.json");
const EXT = /\.(webp|png|svg)$/i;
// Prefer the lightest format when the same drawing exists twice.
const RANK = { webp: 0, svg: 1, png: 2 };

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
const manifest = Object.fromEntries(Object.entries(best).sort(([a], [b]) => a.localeCompare(b)));
const next = JSON.stringify(manifest, null, 2) + "\n";
let prev = "";
try {
  prev = readFileSync(out, "utf8");
} catch {}
if (prev !== next) writeFileSync(out, next);
console.log(`[art] ${Object.keys(manifest).length} coloured file(s) in public/art/color`);
