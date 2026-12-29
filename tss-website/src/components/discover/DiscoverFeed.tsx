import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { PostCard } from "@/components/community/PostCard";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { JournalRow } from "@/components/journal/JournalCard";
import { Scene } from "@/components/Scene";
import { SplitSection } from "@/components/SplitSection";
import { IslandPlugins } from "@/components/projects/IslandPlugins";
import { ProjectGrid } from "@/components/projects/ProjectGrid";
import { Button } from "@/components/ui/button";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { getViewerId, listPosts } from "@/lib/community-data";
import { withLocale, type Locale } from "@/lib/i18n";
import { listJournal } from "@/lib/journal-data";
import { listRecentProjects } from "@/lib/projects-data";
import { messages } from "@/locales";

// Discover under the island city: what is new on every island, in the
// Journal and in Społeczność, then the way in for collaborators. Server-
// rendered; each list reads through the visitor's session, so RLS decides
// what shows. An empty list hides its section rather than showing a hole.
export async function DiscoverFeed({ lang }: { lang: Locale }) {
  const t = messages[lang].discover;
  const [recent, plugins, journal, posts, viewerId] = await Promise.all([
    listRecentProjects(6),
    getAudioPlugins().catch(() => null),
    listJournal({ limit: 4 }).catch(() => []),
    listPosts({ kind: "all" }).catch(() => []),
    getViewerId(),
  ]);
  // Three or six fill the grid; four or five would leave a hole in it.
  const projects = recent.length > 3 && recent.length < 6 ? recent.slice(0, 3) : recent;

  return (
    <div className="flex flex-col gap-20 md:gap-28">
      {projects.length > 0 && (
        <section aria-labelledby="discover-projects" className="flex flex-col gap-8">
          <SectionTitle id="discover-projects">{t.projects}</SectionTitle>
          <ProjectGrid projects={projects} lang={lang} showIsland />
        </section>
      )}

      {!!plugins?.length && <IslandPlugins plugins={plugins.slice(0, 2)} lang={lang} title={t.plugins} />}

      {journal.length > 0 && (
        <SplitSection id="discover-journal" title={t.journal} action={<MoreLink href={withLocale("/journal", lang)}>{t.journalAll}</MoreLink>}>
          <ul className="border-t-2 border-[var(--text)]">
            {journal.map((e) => (
              <li key={e.id} className="border-b border-[var(--border-color)]">
                <JournalRow entry={e} lang={lang} />
              </li>
            ))}
          </ul>
        </SplitSection>
      )}

      <SplitSection id="discover-community" title={t.community} action={<>
        <MoreLink href={withLocale("/community", lang)}>{t.communityAll}</MoreLink>
        <Scene name="community" className="mt-6 w-full max-w-80 max-xl:hidden" />
      </>}>
        {posts.length > 0 ? (
          <div className="flex flex-col gap-4">
            {posts.slice(0, 3).map((p) => (
              <PostCard key={p.id} post={p} lang={lang} viewerId={viewerId} />
            ))}
          </div>
        ) : (
          <p className="border-y-2 border-[var(--text)] py-6 text-lg">{t.communityEmpty}</p>
        )}
      </SplitSection>

      <section className="flex flex-col items-start gap-6 rounded-[1.75rem] bg-dev-art p-8 text-on-accent md:flex-row md:items-center md:justify-between md:px-12 md:py-8">
        <div className="flex flex-col items-start gap-6">
          <h2 className="headline text-4xl md:text-6xl">{t.collaborate}</h2>
          <Button asChild size="lg" className="bg-on-accent text-white hover:bg-on-accent/85">
            <Link href={withLocale("/collaborate", lang)}>{t.collaborateCta}</Link>
          </Button>
        </div>
        <Scene name="collaborate" className="w-60 shrink-0 max-md:self-center md:w-72 xl:w-96" />
      </section>
    </div>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2 font-semibold text-ocean-ink hover:underline">
      {children}
      <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}
