import { NextResponse } from "next/server";
import { createServiceClient } from "@/lib/supabase-server";
import { requireAuth, requireRole, isAuthError } from "@/lib/auth-helpers";
import { getProfileId } from "@/lib/profile-id";
import {
  MODERATION_ACTIONS,
  groupReports,
  isHideable,
  type ModerationAction,
  type QueueItem,
  type ReportRow,
} from "@/lib/moderation";
import type { ReportTarget } from "@/lib/community";

// The moderation queue for community reports (add-community.sql). Readers
// and writers here are MODERATOR and up, checked the same way as the rest
// of the admin panel; the service client is used because reports and
// hidden_at are deliberately out of reach of the browser roles.

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TARGETS: ReportTarget[] = ["post", "comment", "project", "profile"];

async function moderator() {
  const auth = await requireAuth();
  if (isAuthError(auth)) return { error: auth };
  const forbidden = requireRole(auth, "MODERATOR");
  if (forbidden) return { error: forbidden };
  return { id: getProfileId(auth.user) };
}

type Db = ReturnType<typeof createServiceClient>;

async function addPreviews(db: Db, queue: QueueItem[]) {
  const ids = (type: ReportTarget) =>
    queue.filter((q) => q.target_type === type).map((q) => q.target_id);
  const postIds = ids("post").filter((id) => UUID_RE.test(id));
  const commentIds = ids("comment").filter((id) => UUID_RE.test(id));
  const projectIds = ids("project").filter((id) => UUID_RE.test(id));
  const profileIds = ids("profile");
  const none = Promise.resolve({ data: [] as Record<string, unknown>[] });
  const [posts, comments, projects, profiles] = await Promise.all([
    postIds.length ? db.from("posts").select("id, body, author_id, hidden_at").in("id", postIds) : none,
    commentIds.length
      ? db.from("post_comments").select("id, post_id, body, author_id, hidden_at").in("id", commentIds)
      : none,
    projectIds.length ? db.from("projects").select("id, slug, island, title_pl, created_by").in("id", projectIds) : none,
    profileIds.length ? db.from("public_profiles").select("id, handle, username").in("id", profileIds) : none,
  ]);
  const find = (rows: Record<string, unknown>[] | null, id: string) => (rows ?? []).find((r) => r.id === id);
  for (const item of queue) {
    const id = item.target_id;
    if (item.target_type === "post") {
      const p = find(posts.data, id);
      item.preview = p && { text: String(p.body), author_id: p.author_id as string, hidden: !!p.hidden_at, href: `/community/${id}` };
    } else if (item.target_type === "comment") {
      const c = find(comments.data, id);
      item.preview = c && { text: String(c.body), author_id: c.author_id as string, hidden: !!c.hidden_at, href: `/community/${c.post_id}` };
    } else if (item.target_type === "project") {
      const p = find(projects.data, id);
      item.preview = p && { text: String(p.title_pl), author_id: p.created_by as string, hidden: false, href: `/${p.island}/${p.slug}` };
    } else {
      const p = find(profiles.data, id);
      item.preview = p && { text: String(p.username ?? p.handle), author_id: id, hidden: false, href: p.handle ? `/u/${p.handle}` : null };
    }
    item.preview ??= null; // deleted since it was reported
  }
}

export async function GET() {
  const who = await moderator();
  if ("error" in who) return who.error;
  const db = createServiceClient();
  const { data, error } = await db
    .from("reports")
    .select("id, target_type, target_id, reason, note, created_at")
    .eq("status", "open")
    .order("created_at", { ascending: true })
    .limit(500);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  const queue = groupReports((data ?? []) as ReportRow[]);
  await addPreviews(db, queue);
  return NextResponse.json({ queue });
}

export async function POST(request: Request) {
  const who = await moderator();
  if ("error" in who) return who.error;
  const body = (await request.json().catch(() => null)) as
    | { action?: string; target_type?: string; target_id?: string }
    | null;
  const action = body?.action as ModerationAction;
  const type = body?.target_type as ReportTarget;
  const id = body?.target_id ?? "";
  if (!MODERATION_ACTIONS.includes(action) || !TARGETS.includes(type) || !id || id.length > 64) {
    return NextResponse.json({ error: "Bad request" }, { status: 400 });
  }
  if (action !== "dismiss" && (!isHideable(type) || !UUID_RE.test(id))) {
    return NextResponse.json({ error: "Only posts and comments can be hidden" }, { status: 400 });
  }

  const db = createServiceClient();
  if (action !== "dismiss") {
    const table = type === "post" ? "posts" : "post_comments";
    const patch =
      action === "hide"
        ? { hidden_at: new Date().toISOString(), hidden_reason: "moderator" }
        : { hidden_at: null, hidden_reason: null };
    const { data, error } = await db.from(table).update(patch).eq("id", id).select("id");
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    if (!data?.length) return NextResponse.json({ error: "Not found" }, { status: 404 });
  }

  // Hiding upholds the reports; restoring or dismissing rejects them.
  const { error } = await db
    .from("reports")
    .update({
      status: action === "hide" ? "resolved" : "dismissed",
      closed_at: new Date().toISOString(),
      closed_by: who.id,
    })
    .eq("target_type", type)
    .eq("target_id", id)
    .eq("status", "open");
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ ok: true });
}
