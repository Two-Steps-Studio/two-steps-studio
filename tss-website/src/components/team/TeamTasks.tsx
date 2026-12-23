import Link from "next/link";
import { ListChecks } from "lucide-react";
import { guidonProjectId } from "@/lib/guidon";
import { guidonConfigured, guidonOpenBoard } from "@/lib/guidon-server";
import { withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

// The team's open Guidon tasks on its hub page, read-only: work on them in
// Guidon (the header links the board), or in the panel for a lead. Nothing shows without a board.
const PER_COLUMN = 5;

export async function TeamTasks({ teamId, guidonUrl, canManage, lang }: {
  teamId: string; guidonUrl: string | null; canManage: boolean; lang: Locale;
}) {
  const projectId = guidonProjectId(guidonUrl);
  if (!projectId || !guidonConfigured()) return null;
  const t = messages[lang].team;
  const groups = await guidonOpenBoard(projectId).catch(() => null);

  return (
    <section className="flex flex-col gap-3" aria-labelledby="tasks">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h2 id="tasks" className="flex items-center gap-2 text-2xl">
          <ListChecks className="size-6" aria-hidden /> {t.tasks}
        </h2>
        {canManage && <Link href={withLocale(`/admin/tasks?team=${teamId}`, lang)} className="text-sm underline">{t.tasksManage}</Link>}
      </div>
      {!groups ? (
        <p className="glass rounded-[var(--radius-card)] p-4 text-sm text-muted-foreground">{t.tasksError}</p>
      ) : groups.every((g) => g.tasks.length === 0) ? (
        <p className="glass rounded-[var(--radius-card)] p-4 text-sm text-muted-foreground">{t.tasksEmpty}</p>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {groups.filter((g) => g.tasks.length > 0).map(({ column, tasks }) => (
            <div key={column.status} className="glass flex flex-col gap-2 rounded-[var(--radius-card)] p-4">
              <h3 className="flex items-baseline justify-between font-semibold">
                {column.label} <span className="text-sm tabular-nums text-muted-foreground">{tasks.length}</span>
              </h3>
              <ul className="flex flex-col gap-1.5 text-sm">
                {tasks.slice(0, PER_COLUMN).map((task) => (
                  <li key={task.id} className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <span>{task.title}</span>
                    {task.due_date && (
                      <span className="text-xs text-muted-foreground">
                        {t.due.replace("{date}", new Date(task.due_date).toLocaleDateString(lang === "pl" ? "pl-PL" : "en-GB"))}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
              {tasks.length > PER_COLUMN && <p className="text-xs text-muted-foreground">{t.tasksMore.replace("{n}", String(tasks.length - PER_COLUMN))}</p>}
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
