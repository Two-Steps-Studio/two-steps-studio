import { NextResponse } from "next/server";
import { getViewerId } from "@/lib/community-data";
import { getNickColor } from "@/lib/profiles-data";
import { ISLANDS } from "@/lib/projects";
import { createClient } from "@/lib/supabase-server";

// The signed-in visitor's sprite for the Discover city: their profile
// island picks the sprite, their shop nick colour tints the name.
export async function GET() {
  const viewerId = await getViewerId();
  if (!viewerId) return NextResponse.json(null, { status: 401 });
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_profiles")
    .select("username, handle, profile_island, equipped_nick_color")
    .eq("id", viewerId)
    .maybeSingle();
  if (!data) return NextResponse.json(null, { status: 404 });
  const island = (ISLANDS as readonly string[]).includes(data.profile_island) ? data.profile_island : "plain";
  return NextResponse.json(
    {
      look: island,
      name: String(data.username || data.handle || "").slice(0, 24),
      color: await getNickColor(data.equipped_nick_color),
    },
    { headers: { "Cache-Control": "private, max-age=60" } }
  );
}
