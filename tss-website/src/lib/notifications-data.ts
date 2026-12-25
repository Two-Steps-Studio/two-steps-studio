import { createClient } from "@/lib/supabase-server";
import type { Author, PostProject } from "@/lib/community";
import { getViewerId } from "@/lib/community-data";
import { describeDbError } from "@/lib/db-error";

// The signed-in person's notifications (add-notifications.sql). RLS limits
// rows to their own; actors and projects are read the same way as posts.

export type NotificationKind = "comment" | "reaction" | "follow" | "project_post" | "invite" | "moderation";

export interface Notification {
  id: number;
  kind: NotificationKind;
  actor: Author | null;
  post_id: string | null;
  project: PostProject | null;
  data: { excerpt?: string; reaction?: string; action?: "hidden" | "restored"; role?: string };
  read_at: string | null;
  created_at: string;
}

type Row = Omit<Notification, "actor" | "project"> & { actor_id: string | null; project_id: string | null };

export async function listNotifications(): Promise<Notification[]> {
  const viewerId = await getViewerId();
  if (!viewerId) return [];
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("notifications")
      .select("id, kind, actor_id, post_id, project_id, data, read_at, created_at")
      .eq("recipient_id", viewerId)
      .order("created_at", { ascending: false })
      .limit(60);
    if (error) throw error;
    const rows = (data ?? []) as Row[];
    const actorIds = [...new Set(rows.flatMap((r) => (r.actor_id ? [r.actor_id] : [])))];
    const projectIds = [...new Set(rows.flatMap((r) => (r.project_id ? [r.project_id] : [])))];
    const [actors, projects] = await Promise.all([
      actorIds.length
        ? supabase.from("public_profiles").select("id, handle, username, avatar_url").in("id", actorIds)
        : Promise.resolve({ data: [] }),
      projectIds.length
        ? supabase.from("projects").select("id, slug, island, title_pl, title_en").in("id", projectIds)
        : Promise.resolve({ data: [] }),
    ]);
    const actorMap = new Map(((actors.data ?? []) as Author[]).map((a) => [a.id, a]));
    const projectMap = new Map(((projects.data ?? []) as PostProject[]).map((p) => [p.id, p]));
    return rows.map(({ actor_id, project_id, ...r }) => ({
      ...r,
      actor: actor_id ? actorMap.get(actor_id) ?? null : null,
      project: project_id ? projectMap.get(project_id) ?? null : null,
    }));
  } catch (error) {
    console.error("[notifications] list failed:", describeDbError(error));
    throw error; // the error page, not "nothing new"
  }
}
