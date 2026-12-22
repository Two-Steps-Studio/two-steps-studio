// /admin/releases: the desktop app and the audio plugins released from the
// panel. GitHub does the building (desktop-release.yml) and keeps the
// releases; the panel starts the build and publishes the drafts.
// No server imports: the page renders these types.

export type ReleaseRepo = "desktop" | "plugins";

export interface DraftRelease {
  id: number;
  name: string;
  tag: string;
  createdAt: string;
  url: string;
  assets: number;
}

export interface WorkflowRun {
  status: string; // queued | in_progress | completed
  conclusion: string | null; // success | failure | cancelled ...
  createdAt: string;
  url: string;
}

export interface ReleasesOverview {
  configured: boolean;
  desktop: {
    /** Version set in tss-desktop on main (tauri.conf.json). */
    mainVersion: string | null;
    published: { version: string; releasedAt: string } | null;
    /** Files changed in tss-desktop/ since the published release; null when unknown. */
    changedFiles: number | null;
    runs: WorkflowRun[];
    drafts: DraftRelease[];
  } | null;
  plugins: { repo: string; drafts: DraftRelease[] } | null;
}

/**
 * Why a desktop build can't start, or null. kenic: no release when nothing
 * in tss-desktop/ changed, and the version must be raised first (the
 * workflow refuses a version mismatch, and a second build of the same
 * version would overwrite what users already have).
 */
export function desktopBuildRefusal(d: NonNullable<ReleasesOverview["desktop"]>): string | null {
  if (d.runs.some((r) => r.status !== "completed")) return "Budowanie już trwa";
  if (!d.mainVersion) return "Nie widzę wersji w tss-desktop";
  if (d.drafts.some((r) => r.tag === `desktop-v${d.mainVersion}`)) return `Szkic v${d.mainVersion} już czeka na publikację`;
  if (d.published && d.published.version === d.mainVersion) {
    return d.changedFiles === 0
      ? "W tss-desktop nic się nie zmieniło od ostatniego wydania"
      : `Najpierw podbij wersję (v${d.mainVersion} jest już wydana)`;
  }
  return null;
}
