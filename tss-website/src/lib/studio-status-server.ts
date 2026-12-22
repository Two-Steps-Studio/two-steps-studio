import type { SupabaseClient } from "@supabase/supabase-js";
import { getDesktopRelease } from "@/lib/desktop-release-server";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { servicesFromRows, type StudioOverview } from "@/lib/studio-status";
import { guidonProjectId, openTasksByColumn } from "@/lib/guidon";
import { guidonColumns, guidonConfigured, guidonTasks } from "@/lib/guidon-server";

async function guidonCounts(db: SupabaseClient): Promise<StudioOverview["guidon"]> {
  if (!guidonConfigured()) return null;
  const { data } = await db.from("teams").select("name, guidon_url").order("sort");
  const boards = (data ?? []).map((t) => ({ team: t.name as string, projectId: guidonProjectId(t.guidon_url) })).filter((t) => t.projectId);
  return Promise.all(boards.map(async ({ team, projectId }) => {
    try {
      const [columns, tasks] = await Promise.all([guidonColumns(projectId!), guidonTasks(projectId!)]);
      return { team, open: openTasksByColumn(columns, tasks).reduce((n, g) => n + g.tasks.length, 0) };
    } catch {
      return { team, open: null };
    }
  }));
}

// Server half of the pulpit's Studio section. Every part fails on its own:
// GitHub down or a missing table leaves that part empty, never the page.
export async function getStudioOverview(db: SupabaseClient): Promise<StudioOverview> {
  const [status, desktop, plugins, guidon] = await Promise.all([
    db.from("studio_status").select("key, ok, detail, since, checked_at"),
    getDesktopRelease().catch(() => null),
    getAudioPlugins().catch(() => null),
    guidonCounts(db).catch(() => null),
  ]);
  return {
    services: servicesFromRows(status.error ? [] : status.data ?? []),
    desktop: desktop ? { version: desktop.version, releasedAt: desktop.releasedAt } : null,
    plugins: plugins
      ? [...plugins]
          .sort((a, b) => b.releasedAt.localeCompare(a.releasedAt))
          .slice(0, 5)
          .map((p) => ({ name: p.name, version: p.version, releasedAt: p.releasedAt, downloads: p.totalDownloads }))
      : null,
    guidon,
  };
}
