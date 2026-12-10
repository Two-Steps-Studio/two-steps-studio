// Renders SVG files to PNG at 2x (next to the SVG) with the Playwright
// Chromium from devDependencies. Usage: node scripts/art/render-svg.mjs a.svg b.svg
import { chromium } from "playwright";
import { readFileSync } from "node:fs";

// PW_CHROMIUM_PATH (as in the e2e tests): use an already-installed Chromium instead of the pinned one.
const browser = await chromium.launch({ executablePath: process.env.PW_CHROMIUM_PATH || undefined });
const page = await browser.newPage({ deviceScaleFactor: 2 });
for (const file of process.argv.slice(2)) {
  const [, w, h] = readFileSync(file, "utf8").match(/width="(\d+)" height="(\d+)"/);
  await page.setViewportSize({ width: Number(w), height: Number(h) });
  await page.goto(`file://${file}`);
  await page.screenshot({ path: file.replace(/\.svg$/, ".png") });
}
await browser.close();
