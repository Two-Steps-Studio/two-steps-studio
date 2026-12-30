import type { SupabaseClient } from "@supabase/supabase-js";
import { discordRoleLabels } from "@/lib/auth-helpers";
import { adminIds } from "@/lib/members-server";
import type { ModeratedProfile } from "@/lib/profile-moderation";

// Server side of /api/moderation/profiles (service role, after its role check).

const COLUMNS = "id, username, handle, avatar_url, nick_locked_until, avatar_locked_until";

/** One person, a search, or (with neither) everyone who has a lock right now. */
export async function listProfiles(db: SupabaseClient, { id, search }: { id?: string; search?: string }): Promise<ModeratedProfile[]> {
  let query = db.from("profiles").select(COLUMNS);
  if (id) query = query.eq("id", id);
  else if (search) {
    // Characters that mean something in a PostgREST filter are dropped.
    const q = search.replace(/[%_,()"\\*:]/g, "");
    query = query.or(`username.ilike.%${q}%,handle.ilike.%${q}%${/^\d{15,20}$/.test(q) ? `,id.eq.${q}` : ""}`);
  } else {
    const now = new Date().toISOString();
    query = query.or(`nick_locked_until.gt.${now},avatar_locked_until.gt.${now}`);
  }
  const { data, error } = await query.order("username").limit(id ? 1 : search ? 10 : 50);
  if (error) throw error;
  return (data ?? []) as ModeratedProfile[];
}

/** Admins and the Owner, however they got the role: only the Owner may moderate them. */
export async function isStaffProfile(db: SupabaseClient, id: string): Promise<boolean> {
  const [admins, { data, error }] = await Promise.all([
    adminIds(db, [id]),
    db.from("profiles").select("discord_roles").eq("id", id).maybeSingle(),
  ]);
  if (error) throw error;
  if (admins.has(id)) return true;
  const { labels, isOwner } = discordRoleLabels(Array.isArray(data?.discord_roles) ? data.discord_roles : []);
  if (isOwner) return true;
  if (!labels.length) return false;
  const { data: grants, error: grantsError } = await db.from("user_roles").select("role")
    .in("discord_role_name", labels).in("role", ["ADMIN", "OWNER"]).limit(1);
  if (grantsError) throw grantsError;
  return !!grants?.length;
}
