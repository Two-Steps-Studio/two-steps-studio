import { cache } from "react";
import { connection } from "next/server";
import { createClient, createPublicClient, readAsVisitor } from "@/lib/supabase-server";
import { sharedCache } from "@/lib/shared-cache";
import {
  PROJECT_CARD_COLUMNS,
  PROJECT_PAGE_COLUMNS,
  isProjectSlug,
  type Island,
  type Project,
} from "@/lib/projects";
import type { GameWithDetails, MusicTrack, Podcast } from "@/types/games-records";
import { describeDbError } from "@/lib/db-error";
import { ilikeAny } from "@/lib/search";

// Reads go through the visitor's own session, so RLS decides what they see
// (public + unlisted for everyone, private for members). Errors are logged
// and read as "nothing there": a Supabase hiccup shows an empty island, not
// a crashed page. createClient() stays outside the try: it reads cookies(),
// and catching that signal would let Next prerender the page as static.

// Public projects look the same to every visitor, so these two lists use
// the anon client and are shared for a minute (see shared-cache.ts).
// connection() keeps the pages that call them rendered per request.

/** Public projects of one island, featured first. Unlisted ones stay out. */
export async function listIslandProjects(island: Island): Promise<Project[]> {
  await connection();
  try {
    return await sharedCache(`projects:island:${island}`, 60_000, async () => {
      const { data, error } = await createPublicClient()
        .from("projects")
        .select(PROJECT_CARD_COLUMNS)
        .eq("island", island)
        .eq("visibility", "public")
        .order("featured", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(60);
      if (error) throw error;
      return (data ?? []) as unknown as Project[];
    });
  } catch (error) {
    console.error(`[projects] list ${island} failed:`, describeDbError(error));
    return [];
  }
}

/** Discover: the newest public projects from every island, featured first. */
export async function listRecentProjects(limit = 6): Promise<Project[]> {
  await connection();
  try {
    return await sharedCache(`projects:recent:${limit}`, 60_000, async () => {
      const { data, error } = await createPublicClient()
        .from("projects")
        .select(PROJECT_CARD_COLUMNS)
        .eq("visibility", "public")
        .order("featured", { ascending: false })
        .order("updated_at", { ascending: false })
        .limit(limit);
      if (error) throw error;
      return (data ?? []) as unknown as Project[];
    });
  } catch (error) {
    console.error("[projects] list recent failed:", describeDbError(error));
    return [];
  }
}

/** Search: public projects whose title or summary contains the term (see lib/search). */
export async function searchProjects(term: string, limit = 12): Promise<Project[]> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("projects")
      .select(PROJECT_CARD_COLUMNS)
      .eq("visibility", "public")
      .or(ilikeAny(["title_pl", "title_en", "summary_pl", "summary_en"], term))
      .order("featured", { ascending: false })
      .order("updated_at", { ascending: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as unknown as Project[];
  } catch (error) {
    console.error("[projects] search failed:", describeDbError(error));
    throw error;
  }
}

/** cache(): generateMetadata and the page share one query per request. */
export const getProjectBySlug = cache(async (slug: string): Promise<Project | null> => {
  if (!isProjectSlug(slug)) return null;
  await connection();
  try {
    return await readAsVisitor(`project:${slug}`, async (db) => {
      const { data, error } = await db.from("projects").select(PROJECT_PAGE_COLUMNS).eq("slug", slug).maybeSingle();
      if (error) throw error;
      return (data as unknown as Project) ?? null;
    });
  } catch (error) {
    console.error(`[projects] get ${slug} failed:`, describeDbError(error));
    // A failed query is not "no such page": a 404 here during a database
    // outage tells search engines the page is gone. The error page answers 500.
    throw error;
  }
});

/**
 * The project's GitHub repository ("owner/name"), read on its own so project
 * pages keep working before add-content-columns.sql runs: undefined then
 * (the column is missing), null when the project has none.
 */
export const getProjectGithubRepo = cache(async (id: string): Promise<string | null | undefined> => {
  return readAsVisitor(`project-repo:${id}`, async (db) => {
    const { data, error } = await db.from("projects").select("github_repo").eq("id", id).maybeSingle();
    if (error) return undefined;
    return (data?.github_repo as string | null | undefined) ?? null;
  });
});

/** Whether projects.github_repo exists yet, for the new-project form. */
export async function hasGithubRepoColumn(): Promise<boolean> {
  const supabase = await createClient();
  const { error } = await supabase.from("projects").select("github_repo").limit(0);
  return !error;
}

export interface ProjectAuthor {
  id: string;
  handle: string | null;
  username: string | null;
  avatar_url: string | null;
  role: "owner" | "editor";
}

export async function getProjectAuthors(projectId: string): Promise<ProjectAuthor[]> {
  await connection();
  try {
    return await readAsVisitor(`project-authors:${projectId}`, async (db) => {
      const { data: members, error } = await db
        .from("project_members")
        .select("profile_id, role")
        .eq("project_id", projectId)
        .eq("status", "active")
        .order("created_at", { ascending: true });
      if (error) throw error;
      if (!members?.length) return [];
      // Two queries: public_profiles is a view, so there is no FK to embed.
      const { data: profiles } = await db
        .from("public_profiles")
        .select("id, handle, username, avatar_url")
        .in("id", members.map((m) => m.profile_id));
      const byId = new Map((profiles ?? []).map((p) => [p.id as string, p]));
      return members.map((m) => ({
        id: m.profile_id,
        handle: byId.get(m.profile_id)?.handle ?? null,
        username: byId.get(m.profile_id)?.username ?? null,
        avatar_url: byId.get(m.profile_id)?.avatar_url ?? null,
        role: m.role,
      }));
    });
  } catch (error) {
    console.error(`[projects] authors ${projectId} failed:`, describeDbError(error));
    return [];
  }
}

/** The published game behind a Games project, with screenshots and requirements. */
export async function getProjectGame(projectId: string): Promise<GameWithDetails | null> {
  await connection();
  try {
    return await readAsVisitor(`project-game:${projectId}`, async (db) => {
      const { data, error } = await db
        .from("games")
        .select("*, game_screenshots(*), game_requirements(*)")
        .eq("project_id", projectId)
        .eq("visibility", "public")
        .eq("status", "published")
        .order("id", { ascending: true })
        .limit(1)
        .maybeSingle();
      if (error) throw error;
      return (data as GameWithDetails) ?? null;
    });
  } catch (error) {
    console.error(`[projects] game for ${projectId} failed:`, describeDbError(error));
    return null;
  }
}

/** Old /games/<id> links: the slug of the project that game now belongs to. */
export async function getSlugForGameId(gameId: number): Promise<string | null> {
  const supabase = await createClient();
  try {
    const { data } = await supabase
      .from("games")
      .select("projects(slug)")
      .eq("id", gameId)
      .maybeSingle();
    const project = (data as { projects: { slug: string } | null } | null)?.projects;
    return project?.slug ?? null;
  } catch {
    return null;
  }
}

/** The project a Journal entry belongs to, for the link under the article. */
export async function getProjectById(id: string): Promise<Project | null> {
  const supabase = await createClient();
  try {
    const { data } = await supabase.from("projects").select(PROJECT_CARD_COLUMNS).eq("id", id).maybeSingle();
    return (data as unknown as Project) ?? null;
  } catch {
    return null;
  }
}

export type EditableProject = Project & { visibility: "public" | "unlisted" | "private" };
export type ProjectMemberRow = {
  profile_id: string;
  role: "owner" | "editor";
  status: "invited" | "active";
  handle: string | null;
  username: string | null;
};

/**
 * A project with every member row (invitations too) for its edit page.
 * RLS returns invited rows only to members, so a stranger gets no roles.
 */
export async function getProjectForEdit(
  id: string
): Promise<{ project: EditableProject; members: ProjectMemberRow[] } | null> {
  if (!/^[0-9a-f-]{36}$/i.test(id)) return null;
  const supabase = await createClient();
  try {
    const [{ data: project, error }, { data: rows }] = await Promise.all([
      supabase.from("projects").select(`${PROJECT_PAGE_COLUMNS}, visibility`).eq("id", id).maybeSingle(),
      supabase.from("project_members").select("profile_id, role, status").eq("project_id", id),
    ]);
    if (error) throw error;
    if (!project) return null;
    const members = (rows ?? []) as Omit<ProjectMemberRow, "handle" | "username">[];
    const { data: people } = members.length
      ? await supabase.from("public_profiles").select("id, handle, username").in("id", members.map((m) => m.profile_id))
      : { data: [] };
    const byId = new Map((people ?? []).map((p) => [p.id as string, p]));
    return {
      project: project as unknown as EditableProject,
      members: members.map((m) => ({
        ...m,
        handle: (byId.get(m.profile_id)?.handle as string | undefined) ?? null,
        username: (byId.get(m.profile_id)?.username as string | undefined) ?? null,
      })),
    };
  } catch (error) {
    console.error("[projects] edit load failed:", describeDbError(error));
    return null;
  }
}

export type ProjectTrack = Pick<MusicTrack, "id" | "title" | "artist" | "duration_seconds" | "cover_image_url" | "spotify_url">;
/** An episode: /records/podcasts/<id> is an episode page, not a series page. */
export type ProjectPodcast = Pick<Podcast, "id" | "title" | "description">;

/** Public tracks whose title, artist or album match, for /search. */
export async function searchTracks(term: string, limit = 12): Promise<ProjectTrack[]> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("music_tracks")
      .select("id, title, artist, duration_seconds, cover_image_url, spotify_url")
      .eq("visibility", "public")
      .or(ilikeAny(["title", "artist", "album"], term))
      .order("release_date", { ascending: false, nullsFirst: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as ProjectTrack[];
  } catch (error) {
    console.error("[records] track search failed:", describeDbError(error));
    throw error;
  }
}

/** Public podcast episodes whose title or description match, for /search. */
export async function searchPodcasts(term: string, limit = 8): Promise<ProjectPodcast[]> {
  const supabase = await createClient();
  try {
    const { data, error } = await supabase
      .from("podcasts")
      .select("id, title, description")
      .eq("visibility", "public")
      .or(ilikeAny(["title", "description"], term))
      .order("published_date", { ascending: false, nullsFirst: false })
      .limit(limit);
    if (error) throw error;
    return (data ?? []) as ProjectPodcast[];
  } catch (error) {
    console.error("[records] podcast search failed:", describeDbError(error));
    throw error;
  }
}

/** Music and podcasts that belong to a Records project (project_id from add-projects.sql). */
export async function getProjectRecords(
  projectId: string
): Promise<{ tracks: ProjectTrack[]; podcasts: ProjectPodcast[] }> {
  await connection();
  try {
    return await readAsVisitor(`project-records:${projectId}`, async (db) => {
      const [tracks, series] = await Promise.all([
        db
          .from("music_tracks")
          .select("id, title, artist, duration_seconds, cover_image_url, spotify_url")
          .eq("project_id", projectId)
          .eq("visibility", "public")
          .order("release_date", { ascending: false, nullsFirst: false })
          .limit(50),
        db
          .from("podcast_series")
          .select("id")
          .eq("project_id", projectId)
          .eq("visibility", "public")
          .limit(10),
      ]);
      // One missing half still shows the other; only a full failure is one.
      if (tracks.error && series.error) throw tracks.error;
      // Series belong to the project, but only episodes have a page: list the
      // newest episodes of those series (linking a series id to the episode
      // route opened an unrelated episode or a 404).
      const seriesIds = (series.data ?? []).map((s) => s.id);
      const episodes = seriesIds.length
        ? await db
            .from("podcasts")
            .select("id, title, description")
            .in("series_id", seriesIds)
            .eq("visibility", "public")
            .order("published_date", { ascending: false, nullsFirst: false })
            .limit(20)
        : { data: [] };
      return {
        tracks: (tracks.data ?? []) as ProjectTrack[],
        podcasts: (episodes.data ?? []) as ProjectPodcast[],
      };
    });
  } catch (error) {
    console.error(`[projects] records for ${projectId} failed:`, describeDbError(error));
    return { tracks: [], podcasts: [] };
  }
}

export type SeriesPage = { id: number; title: string; description: string | null; host: string | null; cover_image_url: string | null };

/** A public podcast series and its public episodes, newest first. null = no such public series; a database error throws. */
export const getPodcastSeries = cache(async (id: number): Promise<{ series: SeriesPage; episodes: ProjectPodcast[] } | null> => {
  const supabase = await createClient();
  const { data: series, error } = await supabase
    .from("podcast_series")
    .select("id, title, description, host, cover_image_url")
    .eq("id", id)
    .eq("visibility", "public")
    .maybeSingle();
  if (error) throw error;
  if (!series) return null;
  const { data: episodes, error: epError } = await supabase
    .from("podcasts")
    .select("id, title, description")
    .eq("series_id", id)
    .eq("visibility", "public")
    .order("published_date", { ascending: false, nullsFirst: false })
    .limit(200);
  if (epError) throw epError;
  return { series: series as SeriesPage, episodes: (episodes ?? []) as ProjectPodcast[] };
});

/**
 * An album is the `album` text on music_tracks (there is no album table):
 * its public tracks in release order. null = no public track with that album.
 */
export const getAlbum = cache(async (name: string): Promise<{ name: string; artist: string; cover: string | null; tracks: ProjectTrack[] } | null> => {
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("music_tracks")
    .select("id, title, artist, duration_seconds, cover_image_url, spotify_url")
    .eq("album", name)
    .eq("visibility", "public")
    .order("release_date", { ascending: true, nullsFirst: false })
    .order("id", { ascending: true })
    .limit(100);
  if (error) throw error;
  const tracks = (data ?? []) as ProjectTrack[];
  if (tracks.length === 0) return null;
  const artists = [...new Set(tracks.map((t) => t.artist).filter(Boolean))];
  return {
    name,
    artist: artists.join(", "),
    cover: tracks.find((t) => t.cover_image_url)?.cover_image_url ?? null,
    tracks,
  };
});
