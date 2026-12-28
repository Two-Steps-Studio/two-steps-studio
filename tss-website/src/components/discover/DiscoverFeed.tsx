import Link from "next/link";
import { ArrowRight } from "lucide-react";
import type { ReactNode } from "react";
import { PostCard } from "@/components/community/PostCard";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { JournalRow } from "@/components/journal/JournalCard";
import { ProjectGrid } from "@/components/projects/ProjectGrid";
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
  const [recent, journal, posts, viewerId] = await Promise.all([
    listRecentProjects(6),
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
          <SectionTitle id="discover-projects" subtitle={t.projectsLead}>
            {t.projects}
          </SectionTitle>
          <ProjectGrid projects={projects} lang={lang} showIsland />
        </section>
      )}

      {journal.length > 0 && (
        <SplitSection id="discover-journal" title={t.journal} lead={t.journalLead} href={withLocale("/journal", lang)} more={t.journalAll}>
          <ul className="border-t-2 border-[var(--text)]">
            {journal.map((e) => (
              <li key={e.id} className="border-b border-[var(--border-color)]">
                <JournalRow entry={e} lang={lang} />
              </li>
            ))}
          </ul>
        </SplitSection>
      )}

      <SplitSection id="discover-community" title={t.community} lead={t.communityLead} href={withLocale("/community", lang)} more={t.communityAll}>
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

      <section className="flex flex-col items-start gap-6 rounded-[1.75rem] bg-dev-art p-8 text-on-accent md:flex-row md:items-end md:justify-between md:p-12">
        <div className="flex max-w-xl flex-col gap-3">
          <h2 className="headline text-4xl md:text-6xl">{t.collaborate}</h2>
          <p className="text-lg font-medium">{t.collaborateLead}</p>
        </div>
        <Button asChild size="lg" className="bg-on-accent text-white hover:bg-on-accent/85">
          <Link href={withLocale("/collaborate", lang)}>{t.collaborateCta}</Link>
        </Button>
      </section>
    </div>
  );
}

/** Title and link on the left, the list on the right: one entry looks as
 *  finished as ten. */
function SplitSection({ id, title, lead, href, more, children }: { id: string; title: string; lead: string; href: string; more: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.7fr)] lg:gap-14">
      <div className="flex flex-col items-start gap-5 self-start lg:sticky lg:top-28">
        <SectionTitle id={id} subtitle={lead}>{title}</SectionTitle>
        <Link href={href} className="group inline-flex items-center gap-2 font-semibold text-ocean-ink hover:underline">
          {more}
          <ArrowRight aria-hidden="true" className="size-5 transition-transform group-hover:translate-x-1" />
        </Link>
      </div>
      {children}
    </section>
  );
}
