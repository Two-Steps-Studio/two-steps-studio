import { supabase } from "@/lib/supabase";
import { sharedCache } from "@/lib/shared-cache";

/**
 * Avatar and name from the signed-in person's profile row. The desktop and
 * the phone header are both mounted on every page (CSS hides one), so they
 * share one query. null when there is no row or the read failed.
 */
export async function loadHeaderProfile(profileId: string): Promise<{ avatar_url: string | null; username: string | null } | null> {
  const client = supabase;
  if (!client) return null;
  return sharedCache(`header-profile:${profileId}`, 30_000, async () => {
    const { data, error } = await client.from("profiles").select("avatar_url,username").eq("id", profileId).maybeSingle();
    if (error) throw error;
    return data;
  }).catch(() => null);
}
