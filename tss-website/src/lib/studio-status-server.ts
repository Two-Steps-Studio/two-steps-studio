import type { SupabaseClient } from "@supabase/supabase-js";
import { getDesktopRelease } from "@/lib/desktop-release-server";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { servicesFromRows, type StudioOverview } from "@/lib/studio-status";

// Server half of the pulpit's Studio section. Every part fails on its own:
// GitHub down or a missing table leaves that part empty, never the page.
export async function getStudioOverview(db: SupabaseClient): Promise<StudioOverview> {
  const [status, desktop, plugins] = await Promise.all([
    db.from("studio_status").select("key, ok, detail, since, checked_at"),
    getDesktopRelease().catch(() => null),
    getAudioPlugins().catch(() => null),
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
  };
}
