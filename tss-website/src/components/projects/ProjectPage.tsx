import { smallAvatarUrl } from "@/lib/discord-avatar";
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
import { ProjectCard } from "./ProjectCard";
import { ProjectCover } from "./ProjectCover";

export function ProjectPage({
  project,
  authors,
  game,
  records,
  devlog,
  githubUpdates = [],
  more = [],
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
  /** Other projects to go on to, at the bottom. */
  more?: Project[];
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
  const islandName = m.islandPage[project.island].title;
  // Many projects have one sentence, saved in both fields.
  const body = text.body?.trim() !== text.summary?.trim() ? text.body : null;
  // A game with nothing to read yet: playing takes the wide side of the page.
  const playFirst =
    !!game && !body && !game.changelog && !game.game_screenshots?.length && !game.game_requirements?.length &&
    devlog.length === 0 && githubUpdates.length === 0;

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
          {authors.length > 0 && (
            <ul aria-label={t.authors} className="flex flex-wrap gap-x-5 gap-y-2">
              {authors.map((a) => (
                <li key={a.id}>
                  <Author author={a} lang={lang} />
                </li>
              ))}
            </ul>
          )}
          {actions}
        </div>
        <div className="h-60 overflow-hidden md:h-auto md:max-h-[26rem] md:min-h-80">
          <ProjectCover project={project} />
        </div>
      </header>

      <div className={cn("grid gap-8 lg:gap-x-12", playFirst ? "lg:grid-cols-2" : game && "lg:grid-cols-[1fr_20rem]")}>
        {/* On a phone playing comes right after the header. */}
        {game && (
          <div className={playFirst ? undefined : "lg:col-start-2"}>
            <GamePlay game={game} lang={lang} />
          </div>
        )}
        <div className={cn("flex min-w-0 flex-col gap-10", !playFirst && "lg:col-start-1 lg:row-start-1")}>
          {body && (
            // Plain text for now: line breaks kept, nothing rendered as HTML.
            <p className="max-w-[42rem] whitespace-pre-line text-pretty text-lg leading-relaxed">{body}</p>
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
      </div>

      {more.length > 0 && (
        <section aria-labelledby="project-more" className="mt-8 flex flex-col gap-6">
          <h2 id="project-more" className="headline text-3xl md:text-4xl">{t.more}</h2>
          <div className={cn("grid gap-5 sm:grid-cols-2", more.length > 2 && "lg:grid-cols-3")}>
            {more.map((p) => <ProjectCard key={p.id} project={p} lang={lang} showIsland />)}
          </div>
        </section>
      )}
    </article>
  );
}

function Author({ author, lang }: { author: ProjectAuthor; lang: Locale }) {
  const name = author.username ?? author.handle ?? author.id;
  const body = (
    <>
      <span className="flex size-8 shrink-0 items-center justify-center overflow-hidden rounded-full bg-[var(--surface-hover)] text-sm font-bold" aria-hidden="true">
        {author.avatar_url ? <img src={smallAvatarUrl(author.avatar_url)} alt="" loading="lazy" className="size-full object-cover" /> : name.charAt(0).toUpperCase()}
      </span>
      <span className="text-sm">
        <span className="font-semibold">{name}</span>
        <span className="text-muted-foreground">, {messages[lang].projectPage[author.role].toLowerCase()}</span>
      </span>
    </>
  );
  if (!author.handle) return <span className="flex items-center gap-2.5">{body}</span>;
  return (
    <Link href={withLocale(`/u/${author.handle}`, lang)} className="flex items-center gap-2.5 rounded-xl underline-offset-4 hover:underline focus-visible:outline-2 focus-visible:outline-[var(--color-ring)]">
      {body}
    </Link>
  );
}
