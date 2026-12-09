import { NextResponse } from "next/server";
import { getViewerId } from "@/lib/community-data";
import { getNickColor } from "@/lib/profiles-data";
import { ISLANDS } from "@/lib/projects";
import { createClient } from "@/lib/supabase-server";

// The signed-in visitor's sprite for the Discover city: their profile
// island picks the sprite, their shop nick colour tints the name, their avatar frame rings the feet.
export async function GET() {
  const viewerId = await getViewerId();
  // Guests get a plain null (not 401): every guest opens Discover, and a
  // 401 would print a console error for each of them.
  if (!viewerId) return NextResponse.json(null);
  const supabase = await createClient();
  const { data } = await supabase
    .from("public_profiles")
    .select("username, handle, profile_island, equipped_nick_color, equipped_frame")
    .eq("id", viewerId)
    .maybeSingle();
  if (!data) return NextResponse.json(null);
  const island = (ISLANDS as readonly string[]).includes(data.profile_island) ? data.profile_island : "plain";
  return NextResponse.json(
    {
      look: island,
      name: String(data.username || data.handle || "").slice(0, 24),
      color: await getNickColor(data.equipped_nick_color),
      frame: typeof data.equipped_frame === "string" ? data.equipped_frame : null,
    },
    { headers: { "Cache-Control": "private, max-age=60" } }
  );
}
