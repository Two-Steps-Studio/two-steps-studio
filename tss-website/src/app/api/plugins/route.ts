import { NextResponse } from "next/server";
import { apiSuccess } from "@/lib/api-response";
import { windowsInstaller } from "@/lib/audio-plugins";
import { getAudioPlugins } from "@/lib/audio-plugins-server";

export const dynamic = "force-dynamic";

// The desktop app's plugin manager asks here for the newest version and its
// installer (tss-desktop/src-tauri/src/plugins.rs, struct Listed). Installed
// apps depend on this shape: add fields, don't rename them.
export async function GET() {
  try {
    const plugins = (await getAudioPlugins()) ?? [];
    return apiSuccess(plugins.map((p) => ({ slug: p.slug, version: p.version, installer: windowsInstaller(p) })));
  } catch (error) {
    console.error("[plugins] list failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Plugins unavailable" }, { status: 502 });
  }
}
