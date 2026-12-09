import Form from "next/form";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { SEARCH_MAX_LENGTH, searchTerm } from "@/lib/search";
import { searchPodcasts, searchProjects, searchTracks } from "@/lib/projects-data";
import { searchJournal } from "@/lib/journal-data";
import { messages } from "@/locales";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { ProjectCard } from "@/components/projects/ProjectCard";
import { JournalCard } from "@/components/journal/JournalCard";
import { RecordsSection } from "@/components/projects/RecordsSection";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { Button } from "@/components/ui/button";

// Results change with every query, so search pages stay out of the index.
export const generateMetadata = pageMetadata("search", "/search", { robots: { index: false } });

type Props = {
  params: Promise<{ lang: string }>;
  searchParams: Promise<{ q?: string | string[] }>;
};

export default async function SearchPage({ params, searchParams }: Props) {
  const raw = (await params).lang;
  const lang: Locale = isLocale(raw) ? raw : DEFAULT_LOCALE;
  const t = messages[lang].searchPage;
  const term = searchTerm((await searchParams).q);

  const [projects, tracks, podcasts, entries] = term
    ? await Promise.all([searchProjects(term), searchTracks(term), searchPodcasts(term), searchJournal(term)])
    : [[], [], [], []];
  const found = projects.length + tracks.length + podcasts.length + entries.length > 0;

  return (
    <div className="flex flex-col gap-8">
      <header className="flex flex-col gap-3 pt-4 md:pt-8">
        <SectionTitle as="h1" sprite="studio" subtitle={term ? t.resultsFor.replace("{q}", term) : t.prompt}>
          {t.title}
        </SectionTitle>
      </header>

      {/* Refine the query here; on a phone this is the only search field. */}
      <Form action={withLocale("/search", lang)} role="search" className="flex max-w-xl gap-2">
        <input
          name="q"
          type="search"
          required
          defaultValue={term}
          autoFocus={!term}
          maxLength={SEARCH_MAX_LENGTH}
          aria-label={t.title}
          className="min-w-0 flex-1 rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 py-2.5 text-sm outline-none focus:ring-2 focus:ring-[var(--color-general)]/20"
        />
        <Button type="submit">{t.title}</Button>
      </Form>

      {term && !found && <IslandEmpty island="studio" title={t.empty.replace("{q}", term)} hint={t.emptyHint} />}

      {projects.length > 0 && (
        <section aria-labelledby="search-projects" className="flex flex-col gap-4">
          <h2 id="search-projects" className="text-2xl">{t.projects}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} lang={lang} showIsland />
            ))}
          </div>
        </section>
      )}

      {/* Tracks and podcast episodes: the same lists as on a Records project. */}
      <RecordsSection tracks={tracks} podcasts={podcasts} lang={lang} />

      {entries.length > 0 && (
        <section aria-labelledby="search-journal" className="flex flex-col gap-4">
          <h2 id="search-journal" className="text-2xl">{t.journal}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {entries.map((e) => (
              <JournalCard key={e.id} entry={e} lang={lang} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
