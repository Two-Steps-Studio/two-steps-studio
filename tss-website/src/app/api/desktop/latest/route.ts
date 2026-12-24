import { NextResponse } from "next/server";
import { getUpdaterManifest } from "@/lib/desktop-release-server";

export const dynamic = "force-dynamic";

// The desktop app's updater asks here (tauri.conf.json, plugins.updater).
// The address is ours, so installed apps don't care where the installers
// are. An error makes the app try its second address. The update itself is
// signed: this answer can't make the app install anything else.
export async function GET() {
  const manifest = await getUpdaterManifest().catch(() => null);
  if (!manifest) return NextResponse.json({ error: "No release" }, { status: 503 });
  return NextResponse.json(manifest);
}
