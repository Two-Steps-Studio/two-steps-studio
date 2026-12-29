import Link from "@/components/locale-link";
import { Scene } from "@/components/Scene";
import { Button } from "@/components/ui/button";
import { getViewerId } from "@/lib/community-data";
import { describeDbError } from "@/lib/db-error";
import { isMissingTable, type GameReport } from "@/lib/game-reports";
import type { Locale } from "@/lib/i18n";
import { formatDate } from "@/lib/journal";
import { loginHref } from "@/lib/safe-next";
import { createClient } from "@/lib/supabase-server";
import { messages } from "@/locales";
import { GameReportForm } from "./GameReportForm";

/**
 * "Report a bug / feedback" on a game page: the form for signed-in players
 * with their own reports for this game (RLS shows only theirs), a login
 * link for guests, and a plain notice while add-game-reports.sql is not run.
 */
export async function GameReportsSection({ projectId, path, lang }: { projectId: string; path: string; lang: Locale }) {
  const t = messages[lang].gameReports;
  const viewerId = await getViewerId();

  let mine: Pick<GameReport, "id" | "kind" | "body" | "status" | "created_at">[] = [];
  let unavailable = false;
  if (viewerId) {
    const supabase = await createClient();
    const { data, error } = await supabase
      .from("game_reports")
      .select("id, kind, body, status, created_at")
      .eq("project_id", projectId)
      .eq("reporter_id", viewerId)
      .order("created_at", { ascending: false })
      .limit(10);
    if (error) {
      unavailable = isMissingTable(error);
      if (!unavailable) console.error("[game-reports] list:", describeDbError(error));
    }
    mine = data ?? [];
  }

  return (
    <section aria-labelledby="game-reports" className="flex flex-col gap-4">
      <div>
        <h2 id="game-reports" className="text-2xl">{t.heading}</h2>
        <p className="text-sm text-muted-foreground">{t.lead}</p>
      </div>
      {!viewerId ? (
        <div className="flex flex-wrap items-center gap-x-8 gap-y-4">
          <Scene name="feedback" className="w-64 shrink-0" />
          <Button asChild variant="outline">
            <Link href={loginHref(path)}>{t.login}</Link>
          </Button>
        </div>
      ) : unavailable ? (
        <p className="glass rounded-[var(--radius-card)] p-4 text-sm">{t.results.unavailable}</p>
      ) : (
        <GameReportForm projectId={projectId} />
      )}
      {mine.length > 0 && (
        <div className="flex flex-col gap-2">
          <h3 className="text-lg">{t.mine}</h3>
          <ul className="glass flex flex-col divide-y divide-[var(--border-color)] rounded-[var(--radius-card)]">
            {mine.map((r) => (
              <li key={r.id} className="flex items-baseline gap-3 px-5 py-3 text-sm">
                <span className="shrink-0 font-semibold">{t.kinds[r.kind]}</span>
                <span className="min-w-0 flex-1 truncate">{r.body}</span>
                <span className="shrink-0 rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 text-xs font-semibold">
                  {t.statuses[r.status]}
                </span>
                <time dateTime={r.created_at} className="hidden shrink-0 text-xs text-muted-foreground tabular-nums sm:inline">
                  {formatDate(r.created_at, lang)}
                </time>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}
