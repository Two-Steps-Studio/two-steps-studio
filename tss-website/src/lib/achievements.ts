// Shared between the own-profile page and the public profile-viewing page
// so achievement unlock logic can't drift between the two.
import type { SupabaseClient } from "@supabase/supabase-js";

export interface Achievement {
  id: number;
  name: string;
  description: string;
  name_en?: string | null;
  description_en?: string | null;
  icon: string | null;
  image_url: string | null; // real artwork, once designed - takes priority over the emoji/lucide icon fallback
  rarity: string;
  requirement_type: "level" | "messages" | "voice_minutes" | null;
  requirement_value: number | null;
}

export const RARITY_COLOR: Record<string, string> = {
  common: "#9e9e9e",
  rare: "#2da4f3",
  epic: "#ad83f8",
  legendary: "#ffcb2f",
};

// Achievement unlock state is a pure function of profile stats vs. each
// achievement's requirement - there's nothing persisted to keep in sync
// (see db/migrations/add-achievement-tracking.sql).
export function statForRequirement(
  type: Achievement["requirement_type"],
  profile: { level?: number; total_messages?: number; total_voice_minutes?: number } | null | undefined
): number {
  if (type === "level") return profile?.level || 1;
  if (type === "messages") return profile?.total_messages || 0;
  if (type === "voice_minutes") return profile?.total_voice_minutes || 0;
  return 0;
}

const COLUMNS = "id, name, description, icon, image_url, rarity, requirement_type, requirement_value";

/** The catalog (achievements with a requirement), easiest first per kind. */
export async function fetchAchievements(supabase: SupabaseClient): Promise<Achievement[]> {
  const query = (columns: string) =>
    supabase
      .from("achievements")
      .select(columns)
      .not("requirement_type", "is", null)
      .order("requirement_type")
      .order("requirement_value");
  let { data, error } = await query(`${COLUMNS}, name_en, description_en`);
  // 42703: add-content-columns.sql hasn't run on this database yet.
  if (error?.code === "42703") ({ data, error } = await query(COLUMNS));
  return error ? [] : ((data as unknown as Achievement[]) ?? []);
}

/** English name/description on /en, the Polish one when no translation. */
export function achievementText(a: Achievement, lang: string) {
  const en = lang === "en";
  return {
    name: (en && a.name_en) || a.name,
    description: (en && a.description_en) || a.description,
  };
}
