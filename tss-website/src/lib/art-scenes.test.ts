import { existsSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { artSrc, SCENES } from "./art";

const root = path.resolve(import.meta.dirname, "../..");

describe("page scenes", () => {
  // A missing file is a broken picture at the top of a page.
  it.each(SCENES)("%s has a picture and a template to paint", (name) => {
    const src = artSrc(`scene-${name}`).split("?")[0];
    // public/art/web is built from the painted PNG, so look for the source.
    if (!src.startsWith("/art/web/")) expect(existsSync(path.join(root, "public", src))).toBe(true);
    expect(existsSync(path.join(root, `../do-pomalowania/line-art-svg/scene-${name}.svg`))).toBe(true);
    expect(existsSync(path.join(root, `../do-pomalowania/szablony/scene-${name}.png`))).toBe(true);
  });
});
