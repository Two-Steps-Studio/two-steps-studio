import { PageHeader } from "@/components/PageHeader";
import Form from "next/form";
import { DEFAULT_LOCALE, isLocale, withLocale, type Locale } from "@/lib/i18n";
import { pageMetadata } from "@/lib/page-metadata";
import { SEARCH_MAX_LENGTH, searchTerm } from "@/lib/search";
import { listRecentProjects, searchPodcasts, searchProjects, searchTracks } from "@/lib/projects-data";
import { searchJournal } from "@/lib/journal-data";
import { messages } from "@/locales";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { matchPlugins } from "@/lib/plugin-info";
import { PluginTiles } from "@/components/projects/IslandPlugins";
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

  // One list that fails must not hide what the others found.
  let failed = false;
  const orEmpty = <T,>(list: Promise<T[]>) => list.catch((): T[] => { failed = true; return []; });
  const [projects, plugins, tracks, podcasts, entries] = term
    ? await Promise.all([orEmpty(searchProjects(term)), orEmpty(getAudioPlugins().then((list) => matchPlugins(list ?? [], term))), orEmpty(searchTracks(term)), orEmpty(searchPodcasts(term)), orEmpty(searchJournal(term))])
    : [[], [], [], [], []];
  const found = projects.length + plugins.length + tracks.length + podcasts.length + entries.length > 0;

  // Something to open when there is nothing to show.
  const recent = found ? [] : await listRecentProjects(3);

  return (
    <div className="flex flex-col gap-8">
      <PageHeader title={t.title} lead={term ? t.resultsFor.replace("{q}", term) : undefined} scene="search" />

      {/* Refine the query here; on a phone this is the only search field. */}
      <Form action={withLocale("/search", lang)} role="search" aria-label={t.title} className="flex max-w-xl gap-2">
        <input
          key={term}
          name="q"
          type="search"
          required
          defaultValue={term}
          autoFocus={!term}
          maxLength={SEARCH_MAX_LENGTH}
          aria-label={t.title}
          placeholder={t.placeholder}
          className="min-w-0 h-12 flex-1 rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] px-4 text-base outline-none focus:border-ocean-ink"
        />
        <Button type="submit" size="lg">{t.title}</Button>
      </Form>

      {term && !found && <IslandEmpty island="studio" art="empty-no-results" title={failed ? t.failed : t.empty.replace("{q}", term)} hint={failed ? messages[lang].pageError.lead : t.emptyHint} />}

      {recent.length > 0 && (
        <section aria-labelledby="search-recent" className="flex flex-col gap-4 pt-4">
          <h2 id="search-recent" className="text-2xl">{t.recent}</h2>
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {recent.map((p) => (
              <ProjectCard key={p.id} project={p} lang={lang} showIsland />
            ))}
          </div>
        </section>
      )}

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

      {plugins.length > 0 && (
        <section aria-labelledby="search-plugins" className="flex flex-col gap-4">
          <h2 id="search-plugins" className="text-2xl">{messages[lang].recordsPlugins.title}</h2>
          <div className="sm:max-w-3xl"><PluginTiles plugins={plugins} lang={lang} /></div>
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
