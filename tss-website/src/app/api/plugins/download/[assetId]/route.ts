import { NextResponse } from "next/server";
import { pluginDownloadUrl } from "@/lib/audio-plugins-server";

// Free for now (kenic, 2026-12-10), so no login. The general /api rate
// limit in proxy.ts covers this route; each hit is one GitHub API call.
export async function GET(_request: Request, { params }: { params: Promise<{ assetId: string }> }) {
  const { assetId } = await params;
  if (!/^\d{1,15}$/.test(assetId)) return NextResponse.json({ error: "Not found" }, { status: 404 });
  try {
    const url = await pluginDownloadUrl(Number(assetId));
    if (!url) return NextResponse.json({ error: "Not found" }, { status: 404 });
    return NextResponse.redirect(url, { status: 302, headers: { "Cache-Control": "no-store" } });
  } catch (error) {
    console.error("[plugins] download failed:", error instanceof Error ? error.message : error);
    return NextResponse.json({ error: "Download unavailable" }, { status: 502 });
  }
}
