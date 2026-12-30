import type { SupabaseClient } from "@supabase/supabase-js";
import { REACTIONS, type Author, type PostProject } from "@/lib/community";
import type { Locale } from "@/lib/i18n";
import { pickText } from "@/lib/localized-text";
import type { LocaleMessages } from "@/locales";

// A person's notifications (add-notifications.sql), read the same way by the
// notifications page and by the desktop app's window in the tray. RLS limits
// rows to their own; actors and projects are read the same way as posts.

export type NotificationKind = "comment" | "reaction" | "follow" | "project_post" | "invite" | "moderation";

export interface Notification {
  id: number;
  kind: NotificationKind;
  actor: Author | null;
  post_id: string | null;
  project: PostProject | null;
  data: { excerpt?: string; reaction?: string; action?: "hidden" | "restored" | "nick_changed" | "avatar_removed"; role?: string; reason?: string; note?: string };
  read_at: string | null;
  created_at: string;
}

type Row = Omit<Notification, "actor" | "project"> & { actor_id: string | null; project_id: string | null };

/** The newest first. `unreadSince`: only the unread ones that came after it. Throws when the database does not answer. */
export async function readNotifications(
  supabase: SupabaseClient, recipientId: string, { limit, unreadSince }: { limit: number; unreadSince?: string }
): Promise<Notification[]> {
  let query = supabase
    .from("notifications")
    .select("id, kind, actor_id, post_id, project_id, data, read_at, created_at")
    .eq("recipient_id", recipientId);
  if (unreadSince) query = query.is("read_at", null).gt("created_at", unreadSince);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(limit);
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
}

/** What a notification says and the page it is about, without the language in the address. */
export function describeNotification(n: Notification, t: LocaleMessages["inbox"], lang: Locale): { text: string; href: string | null } {
  const actor = n.actor?.username || n.actor?.handle || t.someone;
  const project = (n.project && pickText(n.project.title_pl, n.project.title_en, lang).value) || "?";
  const reaction = REACTIONS.find((r) => r.kind === n.data.reaction)?.emoji ?? "";
  const post = n.post_id ? `/community/${n.post_id}` : null;
  switch (n.kind) {
    case "comment":
      return { text: t.kinds.comment.replace("{actor}", actor), href: post };
    case "reaction":
      return { text: t.kinds.reaction.replace("{actor}", actor).replace("{reaction}", reaction), href: post };
    case "follow":
      return { text: t.kinds.follow.replace("{actor}", actor), href: n.actor?.handle ? `/u/${n.actor.handle}` : null };
    case "project_post":
      return { text: t.kinds.project_post.replace("{actor}", actor).replace("{project}", project), href: post };
    case "invite":
      return { text: t.kinds.invite.replace("{actor}", actor).replace("{project}", project), href: "/profile" };
    case "moderation":
      if (n.data.action === "nick_changed" || n.data.action === "avatar_removed") {
        const reasons = t.moderationReasons;
        const reason = reasons[n.data.reason as keyof typeof reasons] ?? reasons.other;
        const text = n.data.action === "nick_changed" ? t.kinds.moderationNick : t.kinds.moderationAvatar;
        // A function, so "$&" in a moderator's note stays as written.
        return { text: text.replace("{reason}", () => (n.data.note ? `${reason} (${n.data.note})` : reason)), href: "/profile" };
      }
      return {
        text: n.data.action === "restored" ? t.kinds.moderationRestored : t.kinds.moderationHidden,
        href: post,
      };
  }
}
