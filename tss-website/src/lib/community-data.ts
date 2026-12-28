import { cache } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { createClient, readAsVisitor } from "@/lib/supabase-server";
import { getProfileId } from "@/lib/profile-id";
import {
  COMMENT_COLUMNS,
  POST_COLUMNS,
  emptyReactions,
  type Author,
  type Comment,
  type Post,
  type PostProject,
  type ReactionKind,
} from "@/lib/community";
import { describeDbError } from "@/lib/db-error";

// Community reads (add-community.sql) through the visitor's own session:
// RLS hides hidden posts (except from their author) and posts about
// projects the visitor cannot see. A failed read of the feed throws: the page
// it fills answers with the error page, a side section drops out.
// createClient() stays outside the try, see projects-data.ts.

const PAGE = 20;

/** profiles.id of the signed-in visitor, or null for a guest. */
export const getViewerId = cache(async (): Promise<string | null> => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  return data.user ? getProfileId(data.user) : null;
});

type PostRow = Omit<Post, "author" | "project" | "reactions" | "mine" | "comment_count">;

async function authorsById(supabase: SupabaseClient, ids: string[]) {
  const map = new Map<string, Author>();
  if (ids.length === 0) return map;
  const { data } = await supabase
    .from("public_profiles")
    .select("id, handle, username, avatar_url")
    .in("id", [...new Set(ids)]);
  for (const a of (data ?? []) as Author[]) map.set(a.id, a);
  return map;
}

// shortcut: counts reactions and comments by reading their rows for the
// page of posts (20). Fine at community scale; a counter column or a view
// with GROUP BY replaces it when a post routinely gets thousands.
async function hydrate(supabase: SupabaseClient, rows: PostRow[], viewerId: string | null): Promise<Post[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);
  const projectIds = [...new Set(rows.map((r) => r.project_id).filter((x): x is string => !!x))];
  const [authors, projects, reactions, comments] = await Promise.all([
    authorsById(supabase, rows.map((r) => r.author_id)),
    projectIds.length
      ? supabase.from("projects").select("id, slug, island, title_pl, title_en").in("id", projectIds)
      : Promise.resolve({ data: [] }),
    supabase.from("post_reactions").select("post_id, kind, profile_id").in("post_id", ids),
    supabase.from("post_comments").select("post_id").in("post_id", ids).is("hidden_at", null),
  ]);
  const projectMap = new Map(((projects.data ?? []) as PostProject[]).map((p) => [p.id, p]));
  return rows.map((row) => {
    const counts = emptyReactions();
    const mine: ReactionKind[] = [];
    for (const r of (reactions.data ?? []) as { post_id: string; kind: ReactionKind; profile_id: string }[]) {
      if (r.post_id !== row.id) continue;
      counts[r.kind] += 1;
      if (r.profile_id === viewerId) mine.push(r.kind);
    }
    return {
      ...row,
      author: authors.get(row.author_id) ?? null,
      project: row.project_id ? projectMap.get(row.project_id) ?? null : null,
      reactions: counts,
      mine,
      comment_count: (comments.data ?? []).filter((c) => c.post_id === row.id).length,
    };
  });
}

export type FeedFilter =
  | { kind: "all" }
  | { kind: "following"; viewerId: string }
  | { kind: "author"; profileId: string }
  | { kind: "project"; projectId: string };

async function readPosts(supabase: SupabaseClient, filter: FeedFilter, viewerId: string | null, before?: string): Promise<Post[]> {
  let query = supabase.from("posts").select(POST_COLUMNS).is("hidden_at", null);
  if (filter.kind === "author") query = query.eq("author_id", filter.profileId);
  if (filter.kind === "project") query = query.eq("project_id", filter.projectId);
  if (filter.kind === "following") {
    const { data: follows, error } = await supabase
      .from("follows")
      .select("profile_id, project_id")
      .eq("follower_id", filter.viewerId);
    if (error) throw error;
    const people = (follows ?? []).flatMap((f) => (f.profile_id ? [f.profile_id] : []));
    const projects = (follows ?? []).flatMap((f) => (f.project_id ? [f.project_id] : []));
    if (people.length === 0 && projects.length === 0) return [];
    const parts = [
      people.length ? `author_id.in.(${people.join(",")})` : null,
      projects.length ? `project_id.in.(${projects.join(",")})` : null,
    ].filter(Boolean);
    query = query.or(parts.join(","));
  }
  if (before) query = query.lt("created_at", before);
  const { data, error } = await query.order("created_at", { ascending: false }).limit(PAGE);
  if (error) throw error;
  return hydrate(supabase, (data ?? []) as PostRow[], viewerId);
}

/** Newest first, PAGE at a time; `before` is the created_at of the last post shown. */
export async function listPosts(filter: FeedFilter, before?: string): Promise<Post[]> {
  const viewerId = await getViewerId();
  try {
    return await readAsVisitor(`posts:${JSON.stringify(filter)}:${before ?? ""}`, (db) => readPosts(db, filter, viewerId, before));
  } catch (error) {
    console.error("[community] list posts failed:", describeDbError(error));
    throw error;
  }
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** One post, including a hidden one for its own author (RLS decides). */
export const getPost = cache(async (id: string): Promise<Post | null> => {
  if (!UUID_RE.test(id)) return null;
  const supabase = await createClient();
  try {
    const { data, error } = await supabase.from("posts").select(POST_COLUMNS).eq("id", id).maybeSingle();
    if (error) throw error;
    if (!data) return null;
    const [post] = await hydrate(supabase, [data as PostRow], await getViewerId());
    return post;
  } catch (error) {
    console.error("[community] get post failed:", describeDbError(error));
    throw error; // an outage is a 500, not "this post does not exist"
  }
});

/** Oldest first; null when they could not be read, so the post still shows. */
export async function listComments(postId: string): Promise<Comment[] | null> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("post_comments")
      .select(COMMENT_COLUMNS)
      .eq("post_id", postId)
      .order("created_at", { ascending: true })
      .limit(500);
    if (error) throw error;
    const rows = (data ?? []) as Omit<Comment, "author">[];
    const authors = await authorsById(supabase, rows.map((r) => r.author_id));
    return rows.map((r) => ({ ...r, author: authors.get(r.author_id) ?? null }));
  } catch (error) {
    console.error("[community] list comments failed:", describeDbError(error));
    return null;
  }
}

export type FollowTarget = { profileId: string } | { projectId: string };

/** Follower count and whether the visitor follows the target. */
export async function getFollowState(target: FollowTarget): Promise<{ count: number; following: boolean }> {
  const column = "profileId" in target ? "profile_id" : "project_id";
  const value = "profileId" in target ? target.profileId : target.projectId;
  const viewerId = await getViewerId();
  try {
    return await readAsVisitor(`follows:${column}:${value}`, async (db) => {
      const [{ count, error }, mine] = await Promise.all([
        db.from("follows").select("id", { count: "exact", head: true }).eq(column, value),
        viewerId
          ? db.from("follows").select("id").eq(column, value).eq("follower_id", viewerId).maybeSingle()
          : Promise.resolve({ data: null }),
      ]);
      if (error) throw error;
      return { count: count ?? 0, following: !!mine.data };
    });
  } catch (error) {
    console.error("[community] follow state failed:", describeDbError(error));
    return { count: 0, following: false };
  }
}

/** Who and what the visitor follows, newest first; null when it could not be read. */
export async function listFollowing(viewerId: string): Promise<{ people: Author[]; projects: PostProject[] } | null> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("follows")
      .select("profile_id, project_id")
      .eq("follower_id", viewerId)
      .order("created_at", { ascending: false });
    if (error) throw error;
    const people = (data ?? []).flatMap((f) => (f.profile_id ? [f.profile_id as string] : []));
    const projects = (data ?? []).flatMap((f) => (f.project_id ? [f.project_id as string] : []));
    const [authors, projectRows] = await Promise.all([
      authorsById(supabase, people),
      projects.length
        ? supabase.from("projects").select("id, slug, island, title_pl, title_en").in("id", projects)
        : Promise.resolve({ data: [], error: null }),
    ]);
    if (projectRows.error) throw projectRows.error;
    const projectMap = new Map(((projectRows.data ?? []) as PostProject[]).map((p) => [p.id, p]));
    return {
      people: people.flatMap((id) => authors.get(id) ?? []),
      projects: projects.flatMap((id) => projectMap.get(id) ?? []),
    };
  } catch (error) {
    console.error("[community] list following failed:", describeDbError(error));
    return null;
  }
}

/** Projects the visitor is an active member of: the composer's "about a project" list. */
export async function listMyProjects(viewerId: string): Promise<{ id: string; title: string }[]> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("project_members")
      .select("projects(id, title_pl)")
      .eq("profile_id", viewerId)
      .eq("status", "active");
    if (error) throw error;
    return (data ?? []).flatMap((m) => {
      const p = m.projects as unknown as { id: string; title_pl: string } | null;
      return p ? [{ id: p.id, title: p.title_pl }] : [];
    });
  } catch (error) {
    console.error("[community] my projects failed:", describeDbError(error));
    return [];
  }
}
