// Guidon (our project board, its own repo) seen from /admin: a team's board
// is the Guidon project its guidon_url points at (/admin/teams). No server
// imports: the tasks page renders these types.

export interface GuidonColumn {
  status: string;
  label: string;
  is_done: boolean;
}

export interface GuidonTask {
  id: string;
  title: string;
  status: string;
  priority: string;
  due_date: string | null;
  updated_at: string;
  parent_task_id: string | null;
}

const PROJECT_IN_URL = /\/projects\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})(?:[/?#]|$)/i;

/** The Guidon project id inside a board link, or null. */
export function guidonProjectId(url: string | null | undefined): string | null {
  return url?.match(PROJECT_IN_URL)?.[1]?.toLowerCase() ?? null;
}

/** Top-level tasks that are not done, per column, in the board's order. */
export function openTasksByColumn(columns: GuidonColumn[], tasks: GuidonTask[]) {
  return columns
    .filter((c) => !c.is_done)
    .map((c) => ({ column: c, tasks: tasks.filter((t) => t.status === c.status && !t.parent_task_id) }));
}

/** Title and description of the Guidon task made from a game report. */
export function taskFromGameReport(r: { kind: "bug" | "feedback"; body: string; version: string | null; platform: string | null }, game: string, reportUrl: string) {
  const first = r.body.split("\n")[0].trim();
  const title = `${r.kind === "bug" ? "Błąd" : "Opinia"} (${game}): ${first.length > 80 ? `${first.slice(0, 77)}...` : first}`;
  const meta = [r.version && `Wersja: ${r.version}`, r.platform && `Platforma: ${r.platform}`].filter(Boolean).join(" · ");
  return { title, description: `${r.body}\n\n${meta ? `${meta}\n` : ""}Zgłoszenie: ${reportUrl}` };
}
