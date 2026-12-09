import { cache } from "react";
import { createClient } from "@/lib/supabase-server";
import type { Achievement } from "@/lib/achievements";
import { PROJECT_CARD_COLUMNS, type Island, type Project } from "@/lib/projects";

// Public profile reads (migration add-profile-handles.sql). Only
// public_profiles, never profiles: balance, VIP and email stay private.
// createClient() stays outside the try: see projects-data.ts.

export interface PublicProfile {
  id: string;
  handle: string;
  username: string | null;
  avatar_url: string | null;
  xp: number | null;
  equipped_frame: string | null;
  equipped_nick_color: string | null;
  background: string | null;
  discord_roles: string[] | null;
  total_messages: number | null;
  total_voice_minutes: number | null;
  joined_at: string | null;
  profile_island: Island;
  show_projects: boolean;
  show_achievements: boolean;
  show_stats: boolean;
}

const PROFILE_COLUMNS =
  "id, handle, username, avatar_url, xp, equipped_frame, equipped_nick_color, background, discord_roles, total_messages, total_voice_minutes, joined_at, profile_island, show_projects, show_achievements, show_stats";

export const isHandle = (value: string) => /^[a-z0-9_]{3,30}$/.test(value);

export const getProfileByHandle = cache(async (handle: string): Promise<PublicProfile | null> => {
  if (!isHandle(handle)) return null;
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("public_profiles")
      .select(PROFILE_COLUMNS)
      .eq("handle", handle)
      .maybeSingle();
    if (error) throw error;
    return (data as unknown as PublicProfile) ?? null;
  } catch (error) {
    console.error(`[profiles] get ${handle} failed:`, error);
    // A failed query is not "no such page": a 404 here during a database
    // outage tells search engines the page is gone. The error page answers 500.
    throw error;
  }
});

/** Old /profile/<id> links: that profile's handle. */
export async function getHandleById(id: string): Promise<string | null> {
  const supabase = await createClient();
  try {
    const { data } = await supabase.from("public_profiles").select("handle").eq("id", id).maybeSingle();
    return (data?.handle as string | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Public projects this person is an active member of. */
export async function listProfileProjects(profileId: string): Promise<Project[]> {
  const supabase = await createClient();
  try {
    const { data: rows, error } = await supabase
      .from("project_members")
      .select("project_id")
      .eq("profile_id", profileId)
      .eq("status", "active");
    if (error) throw error;
    if (!rows?.length) return [];
    const { data, error: err2 } = await supabase
      .from("projects")
      .select(PROJECT_CARD_COLUMNS)
      .in("id", rows.map((r) => r.project_id))
      .eq("visibility", "public")
      .order("updated_at", { ascending: false });
    if (err2) throw err2;
    return (data ?? []) as unknown as Project[];
  } catch (error) {
    console.error(`[profiles] projects of ${profileId} failed:`, error);
    return [];
  }
}

export async function getNickColor(itemId: string | null): Promise<string | null> {
  if (!itemId) return null;
  const supabase = await createClient();
  try {
    const { data } = await supabase.from("shop_items").select("value").eq("id", itemId).maybeSingle();
    const value = data?.value as string | undefined;
    // Only a plain colour goes into a style attribute.
    return value && /^#[0-9a-f]{3,8}$/i.test(value) ? value : null;
  } catch {
    return null;
  }
}

export const listAchievements = cache(async (): Promise<Achievement[]> => {
  const supabase = await createClient();
  try {
    const { data } = await supabase
      .from("achievements")
      .select("id, name, description, icon, image_url, rarity, requirement_type, requirement_value")
      .not("requirement_type", "is", null)
      .order("requirement_type")
      .order("requirement_value");
    return (data as Achievement[]) ?? [];
  } catch {
    return [];
  }
});
