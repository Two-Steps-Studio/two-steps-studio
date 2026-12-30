// Which colours fill a picture, in the words people search by.
import type { Color } from "../../shared/catalog.ts";

export function colorName(r: number, g: number, b: number): Color {
  const top = Math.max(r, g, b);
  const low = Math.min(r, g, b);
  const light = (top + low) / 510;
  const span = top - low;
  if (light < 0.1 || top < 38) return "black";
  if (span < 22 || span / top < 0.13) return light > 0.88 ? "white" : light < 0.17 ? "black" : "gray";
  const hue = 60 * (top === r ? ((g - b) / span + 6) % 6 : top === g ? (b - r) / span + 2 : (r - g) / span + 4);
  if (hue < 12 || hue >= 345) return light > 0.72 ? "pink" : "red";
  if (hue < 45) return light < 0.42 ? "brown" : "orange";
  if (hue < 68) return light < 0.3 ? "brown" : "yellow";
  if (hue < 160) return "green";
  if (hue < 188) return "teal";
  if (hue < 250) return "blue";
  if (hue < 290) return "purple";
  return "pink";
}

/** From RGBA pixels: up to three colours that each cover a fair part of what is not transparent. */
export function mainColors(pixels: Uint8ClampedArray): Color[] {
  const count = new Map<Color, number>();
  let all = 0;
  for (let i = 0; i < pixels.length; i += 4) {
    if (pixels[i + 3] < 128) continue;
    const name = colorName(pixels[i], pixels[i + 1], pixels[i + 2]);
    count.set(name, (count.get(name) ?? 0) + 1);
    all++;
  }
  return [...count].filter(([, n]) => n / all >= 0.12).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([name]) => name);
}
