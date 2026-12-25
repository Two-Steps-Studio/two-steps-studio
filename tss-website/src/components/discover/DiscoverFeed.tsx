import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { PostCard } from "@/components/community/PostCard";
import { JournalCard } from "@/components/journal/JournalCard";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { Button } from "@/components/ui/button";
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
  const [projects, journal, posts, viewerId] = await Promise.all([
    listRecentProjects(6),
    listJournal({ limit: 3 }).catch(() => []),
    listPosts({ kind: "all" }).catch(() => []),
    getViewerId(),
  ]);

  return (
    <div className="flex flex-col gap-16 md:gap-24">
      {projects.length > 0 && (
        <section aria-labelledby="discover-projects" className="flex flex-col gap-8">
          <SectionTitle id="discover-projects" subtitle={t.projectsLead} sprite="games" tone="text-games-ink" accent={ISLAND_THEME.games.accent}>
            {t.projects}
          </SectionTitle>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} lang={lang} showIsland />
            ))}
          </div>
        </section>
      )}

      {journal.length > 0 && (
        <section aria-labelledby="discover-journal" className="flex flex-col gap-8">
          <SectionTitle
            id="discover-journal"
            subtitle={t.journalLead}
            sprite="studio"
            action={<MoreLink href={withLocale("/journal", lang)}>{t.journalAll}</MoreLink>}
          >
            {t.journal}
          </SectionTitle>
          <div className="grid gap-5 md:grid-cols-3">
            {journal.map((e) => (
              <JournalCard key={e.id} entry={e} lang={lang} />
            ))}
          </div>
        </section>
      )}

      <section aria-labelledby="discover-community" className="flex flex-col gap-8">
        <SectionTitle
          id="discover-community"
          subtitle={t.communityLead}
          sprite="records"
          tone="text-records-ink"
          accent={ISLAND_THEME.records.accent}
          action={<MoreLink href={withLocale("/community", lang)}>{t.communityAll}</MoreLink>}
        >
          {t.community}
        </SectionTitle>
        {posts.length > 0 ? (
          <div className="grid gap-4 lg:grid-cols-3">
            {posts.slice(0, 3).map((p) => (
              <PostCard key={p.id} post={p} lang={lang} viewerId={viewerId} />
            ))}
          </div>
        ) : (
          <p className="rounded-[var(--radius-card)] border-2 border-dashed border-records-art bg-records-bg p-6">{t.communityEmpty}</p>
        )}
      </section>

      <section className={`relative flex flex-col items-start gap-4 overflow-hidden rounded-[var(--radius-card)] border-2 border-[var(--text)] bg-dev-bg p-6 md:flex-row md:items-center md:justify-between md:p-10 ${ISLAND_THEME.dev.accent}`}>
        <div className="flex max-w-xl flex-col gap-2">
          <h2 className="title-pop text-3xl md:text-4xl">{t.collaborate}</h2>
          <p className="text-muted-foreground">{t.collaborateLead}</p>
        </div>
        <Button asChild size="lg">
          <Link href={withLocale("/collaborate", lang)}>{t.collaborateCta}</Link>
        </Button>
      </section>
    </div>
  );
}

function MoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="group inline-flex items-center gap-2 font-bold text-ocean-ink hover:underline">
      {children}
      <ArrowRight aria-hidden="true" className="h-5 w-5 transition-transform group-hover:translate-x-1" />
    </Link>
  );
}
