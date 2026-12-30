import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { NextResponse } from "next/server";

export const dynamic = "force-dynamic";

// Liveness check for the Docker HEALTHCHECK and uptime monitors. Touches
// nothing external on purpose: it answers "is the Node server up".
// `build` changes with each deploy: the desktop app's page watches it
// (hooks/use-fresh-site.ts). It is in every page's HTML anyway.
const build = readFile(join(process.cwd(), ".next", "BUILD_ID"), "utf8").then((id) => id.trim(), () => null);

export async function GET() {
  return NextResponse.json({ ok: true, build: await build });
}
