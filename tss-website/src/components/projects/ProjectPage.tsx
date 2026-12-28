import type { ReactNode } from "react";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { StatusBadge } from "@/components/ui/status-badge";
import { withLocale, type Locale } from "@/lib/i18n";
import { localizeProject, type Project } from "@/lib/projects";
import type { ProjectAuthor, ProjectPodcast, ProjectTrack } from "@/lib/projects-data";
import type { GameWithDetails } from "@/types/games-records";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { JournalCard } from "@/components/journal/JournalCard";
import { formatDate, type JournalEntry } from "@/lib/journal";
import type { GithubUpdate } from "@/lib/github-devlog";
import { GamePlay, GameSection } from "./GameSection";
import { RecordsSection } from "./RecordsSection";
import { ISLAND_THEME } from "./island-theme";
import { ProjectCover } from "./ProjectCover";

export function ProjectPage({
  project,
  authors,
  game,
  records,
  devlog,
  githubUpdates = [],
  lang,
  actions,
  children,
}: {
  project: Project;
  authors: ProjectAuthor[];
  game: GameWithDetails | null;
  records?: { tracks: ProjectTrack[]; podcasts: ProjectPodcast[] };
  devlog: JournalEntry[];
  /** Releases or commits from the project's GitHub repository. */
  githubUpdates?: GithubUpdate[];
  lang: Locale;
  /** Header buttons for the visitor (follow, edit). */
  actions?: ReactNode;
  /** Community posts about the project, below the devlog. */
  children?: ReactNode;
}) {
  const m = messages[lang];
  const t = m.projectPage;
  const text = localizeProject(project, lang);
  const theme = ISLAND_THEME[project.island];
  const hasAside = authors.length > 0 || !!game;
  const islandName = m.islandPage[project.island].title;

  return (
    <article className="flex flex-col gap-8">
      <Link
        href={withLocale(`/${project.island}`, lang)}
        className={cn("inline-flex w-fit items-center gap-2 text-sm font-semibold hover:underline", theme.ink)}
      >
        <ArrowLeft size={16} aria-hidden="true" />
        {t.back.replace("{island}", islandName)}
      </Link>

      <header className="glass grid overflow-hidden rounded-[var(--radius-card)] md:grid-cols-[1.2fr_1fr]">
        <div className="flex flex-col justify-center gap-4 p-6 md:p-10">
          <div className="flex flex-wrap items-center gap-2">
            <StatusBadge status={project.status} label={m.projectStatus[project.status]} />
            <span className="text-xs font-medium text-muted-foreground">{t.relation[project.relation]}</span>
          </div>
          <h1 className="headline text-4xl md:text-6xl">{text.title}</h1>
          {text.summary && <p className="text-base text-muted-foreground md:text-lg">{text.summary}</p>}
          {text.fallback && (
            <p className="text-xs text-muted-foreground">
              {t.plOnly}
            </p>
          )}
          {actions}
        </div>
        <div className="h-60 overflow-hidden md:h-auto md:max-h-[26rem] md:min-h-80">
          <ProjectCover project={project} />
        </div>
      </header>

      <div className={cn("grid gap-8 lg:gap-x-12", hasAside && "lg:grid-cols-[1fr_20rem] lg:grid-rows-[auto_1fr]")}>
        {/* On a phone playing comes right after the header, the authors last. */}
        {game && (
          <div className="lg:col-start-2">
            <GamePlay game={game} lang={lang} />
          </div>
        )}
        <div className="flex min-w-0 flex-col gap-10 lg:col-start-1 lg:row-span-2 lg:row-start-1">
          {text.body && (
            // Plain text for now: line breaks kept, nothing rendered as HTML.
            <p className="max-w-[42rem] whitespace-pre-line text-pretty text-lg leading-relaxed">{text.body}</p>
          )}
          {game && <GameSection game={game} lang={lang} />}
          {records && <RecordsSection tracks={records.tracks} podcasts={records.podcasts} lang={lang} />}
          {devlog.length > 0 && (
            <section aria-labelledby="project-devlog" className="flex flex-col gap-4">
              <h2 id="project-devlog" className="text-2xl">{m.journal.devlogHeading}</h2>
              <div className="grid gap-4 sm:grid-cols-2">
                {devlog.map((e) => (
                  <JournalCard key={e.id} entry={e} lang={lang} />
                ))}
              </div>
            </section>
          )}
          {githubUpdates.length > 0 && (
            <section aria-labelledby="project-github" className="flex flex-col gap-4">
              <h2 id="project-github" className="text-2xl">{t.github}</h2>
              <ul className="glass flex flex-col divide-y divide-[var(--border-color)] rounded-[var(--radius-card)]">
                {githubUpdates.map((u) => (
                  <li key={u.url}>
                    <a
                      href={u.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="flex items-baseline gap-3 px-5 py-3 hover:bg-[var(--surface-hover)]"
                    >
                      <span className={cn("shrink-0 text-xs font-semibold", theme.ink)}>
                        {u.kind === "release" ? t.githubRelease : t.githubCommit}
                      </span>
                      <span className="min-w-0 flex-1 truncate text-sm font-medium">{u.title}</span>
                      <time dateTime={u.date} className="shrink-0 text-xs text-muted-foreground tabular-nums">
                        {formatDate(u.date, lang)}
                      </time>
                    </a>
                  </li>
                ))}
              </ul>
            </section>
          )}
          {children}
        </div>

        {authors.length > 0 && (
          <aside className="glass h-fit rounded-[var(--radius-card)] p-6 lg:col-start-2">
            <h2 className="mb-4 text-lg">{t.authors}</h2>
            <ul className="flex flex-col gap-3">
              {authors.map((a) => {
                const body = (
                  <>
                    {a.avatar_url ? (
                      <img src={a.avatar_url} alt="" className="h-9 w-9 rounded-full object-cover" />
                    ) : (
                      <span className={cn("flex h-9 w-9 items-center justify-center rounded-full text-sm font-bold", theme.bg, theme.ink)} aria-hidden="true">
                        {(a.username ?? a.handle ?? "?").charAt(0).toUpperCase()}
                      </span>
                    )}
                    <span className="flex flex-col">
                      <span className="text-sm font-semibold">{a.username ?? a.handle ?? a.id}</span>
                      <span className="text-xs text-muted-foreground">{t[a.role]}</span>
                    </span>
                  </>
                );
                return (
                  <li key={a.id}>
                    {a.handle ? (
                      <Link
                        href={withLocale(`/u/${a.handle}`, lang)}
                        className="flex items-center gap-3 rounded-xl p-1 hover:bg-[var(--surface-hover)]"
                      >
                        {body}
                      </Link>
                    ) : (
                      <div className="flex items-center gap-3 p-1">{body}</div>
                    )}
                  </li>
                );
              })}
            </ul>
          </aside>
        )}
      </div>
    </article>
  );
}
