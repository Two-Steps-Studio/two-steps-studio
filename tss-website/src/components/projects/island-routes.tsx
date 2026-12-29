import type { Metadata } from "next";
import { notFound, permanentRedirect } from "next/navigation";
import Link from "next/link";
import { ArrowUpRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { localizeProject, projectJsonLd, projectPath, type Island } from "@/lib/projects";
import {
  getProjectAuthors,
  getProjectGithubRepo,
  getProjectBySlug,
  getProjectGame,
  getProjectRecords,
  getSlugForGameId,
  listIslandProjects,
  listRecentProjects,
} from "@/lib/projects-data";
import { listJournal } from "@/lib/journal-data";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { getGithubUpdates } from "@/lib/github-devlog-server";
import { messages } from "@/locales";
import { localeAlternates } from "@/lib/page-metadata";
import { IslandPage } from "./IslandPage";
import { islandOgImage } from "./island-theme";
import { FollowButton } from "@/components/community/FollowButton";
import { PostsSection } from "@/components/community/PostsSection";
import { getFollowState, getViewerId } from "@/lib/community-data";
import { ProjectPage } from "./ProjectPage";
import { GameReportsSection } from "./GameReportsSection";

// The four island pages and their project pages are the same thing with a
// different island, so each route file is two lines:
//   const r = islandRoute("games"); export default r.Page; ...

type LangParams = { params: Promise<{ lang: string }> };
type SlugParams = { params: Promise<{ lang: string; slug: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);

export function islandRoute(island: Island) {
  async function generateMetadata({ params }: LangParams): Promise<Metadata> {
    const lang = langOf((await params).lang);
    const m = messages[lang].islandPage;
    const title = `${m[island].title} - Two Steps Studio`;
    const description = m.metaDescription.replace("{island}", m[island].title).replace("{lead}", m[island].lead);
    return {
      title,
      description,
      alternates: localeAlternates(`/${island}`, lang),
      openGraph: { title, description, images: [{ url: islandOgImage(island) }] },
    };
  }

  async function Page({ params }: LangParams) {
    const lang = langOf((await params).lang);
    const projects = await listIslandProjects(island);
    // The studio is behind every island: without projects of its own it shows theirs.
    const elsewhere = island === "studio" && projects.length === 0 ? await listRecentProjects(3) : [];
    // A list that fails leaves the island without it; /records/plugins says why.
    const plugins = island === "records" ? await getAudioPlugins().catch(() => null) : null;
    return <IslandPage island={island} lang={lang} projects={projects} elsewhere={elsewhere} plugins={plugins ?? []} />;
  }

  return { generateMetadata, Page };
}

export function projectRoute(island: Island) {
  async function generateMetadata({ params }: SlugParams): Promise<Metadata> {
    const { lang: raw, slug } = await params;
    const lang = langOf(raw);
    const project = await getProjectBySlug(slug);
    if (!project) return {};
    const text = localizeProject(project, lang);
    const title = `${text.title} - Two Steps Studio`;
    const image = project.cover_url ?? islandOgImage(project.island);
    return {
      title,
      description: text.summary ?? undefined,
      alternates: localeAlternates(projectPath(project), lang),
      openGraph: { title: text.title, description: text.summary ?? undefined, images: [{ url: image }] },
      twitter: { card: "summary_large_image", title: text.title },
    };
  }

  async function Page({ params }: SlugParams) {
    const { lang: raw, slug } = await params;
    const lang = langOf(raw);

    // Links from before projects existed: /games/<game id>.
    if (island === "games" && /^\d+$/.test(slug)) {
      const target = await getSlugForGameId(Number(slug));
      if (target) permanentRedirect(withLocale(`/games/${target}`, lang));
      notFound();
    }

    const project = await getProjectBySlug(slug);
    if (!project) notFound();
    // The project moved to another island: keep old links working.
    if (project.island !== island) permanentRedirect(withLocale(projectPath(project), lang));

    const [authors, game, records, devlog, follow, viewerId, githubUpdates, sameIsland, recent] = await Promise.all([
      getProjectAuthors(project.id),
      project.island === "games" ? getProjectGame(project.id) : Promise.resolve(null),
      project.island === "records" ? getProjectRecords(project.id) : Promise.resolve(undefined),
      listJournal({ projectId: project.id, limit: 6 }).catch(() => []),
      getFollowState({ projectId: project.id }),
      getViewerId(),
      getProjectGithubRepo(project.id).then((repo) => getGithubUpdates(repo ?? null)),
      listIslandProjects(project.island),
      listRecentProjects(),
    ]);
    // Its own island first, then the newest from the others.
    const more = [...new Map([...sameIsland, ...recent].map((p) => [p.id, p])).values()]
      .filter((p) => p.id !== project.id)
      .slice(0, 3);
    const release = githubUpdates.find((u) => u.kind === "release");
    const isMember = !!viewerId && authors.some((a) => a.id === viewerId);
    const jsonLd = JSON.stringify(projectJsonLd(project, lang)).replace(/</g, "\\u003c");
    return (
      <>
        {/* "<" escaped, so project text can never close the script tag. */}
        <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
        <ProjectPage
          project={project}
          authors={authors}
          game={game}
          records={records}
          devlog={devlog}
          githubUpdates={githubUpdates}
          more={more}
          lang={lang}
          actions={
            <div className="flex flex-wrap items-center gap-3">
              {release && (
                <Button asChild variant={game ? "outline" : "default"}>
                  <a href={release.url} target="_blank" rel="noopener noreferrer">
                    {messages[lang].projectPage.latestRelease}
                    <ArrowUpRight aria-hidden="true" />
                  </a>
                </Button>
              )}
              <FollowButton
                target={{ projectId: project.id }}
                initialFollowing={follow.following}
                initialCount={follow.count}
                signedIn={!!viewerId}
                quiet={!!game || !!release}
              />
              {isMember && (
                <Link
                  href={withLocale(`/projects/${project.id}/edit`, lang)}
                  className="rounded-md border border-[var(--border-color)] px-4 py-2 text-sm font-semibold hover:bg-[var(--surface-hover)]"
                >
                  {messages[lang].projectForm.edit}
                </Link>
              )}
            </div>
          }
        >
          {project.island === "games" && (
            <GameReportsSection projectId={project.id} path={projectPath(project)} lang={lang} />
          )}
          <PostsSection
            filter={{ kind: "project", projectId: project.id }}
            lang={lang}
            composerProject={isMember ? { id: project.id, title: project.title_pl } : null}
          />
        </ProjectPage>
      </>
    );
  }

  return { generateMetadata, Page };
}
