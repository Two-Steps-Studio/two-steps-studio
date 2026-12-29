import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { localeAlternates } from "@/lib/page-metadata";
import { getPodcastSeries } from "@/lib/projects-data";
import { SectionHero } from "@/components/projects/SectionHero";
import { RecordsSection } from "@/components/projects/RecordsSection";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { islandOgImage } from "@/components/projects/island-theme";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string; id: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);
const seriesId = (id: string) => (/^\d+$/.test(id) ? Number(id) : null);

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, id: rawId } = await params;
  const lang = langOf(raw);
  const id = seriesId(rawId);
  if (id === null) return {};
  const alternates = localeAlternates(`/records/podcasts/series/${id}`, lang);
  const data = await getPodcastSeries(id).catch(() => null);
  if (!data) return { alternates };
  const { series } = data;
  const image = series.cover_image_url ?? islandOgImage("records");
  return {
    title: `${series.title} - Two Steps Studio`,
    description: series.description ?? undefined,
    alternates,
    openGraph: { title: series.title, description: series.description ?? undefined, images: [{ url: image }] },
  };
}

export default async function PodcastSeriesPage({ params }: Props) {
  const { lang: raw, id: rawId } = await params;
  const lang = langOf(raw);
  const id = seriesId(rawId);
  if (id === null) notFound();
  const data = await getPodcastSeries(id);
  if (!data) notFound();
  const { series, episodes } = data;
  const t = messages[lang];
  const r = t.projectPage.records;

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "PodcastSeries",
    name: series.title,
    description: series.description ?? undefined,
    image: series.cover_image_url ?? undefined,
    author: series.host ? { "@type": "Person", name: series.host } : undefined,
  }).replace(/</g, "\\u003c");

  return (
    <div className="container mx-auto flex max-w-5xl flex-col gap-8">
      {/* "<" escaped, so series text can never close the script tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <SectionHero
        island="records"
        scene="podcasts"
        islandName={t.islandPage.records.title}
        title={series.title}
        lead={
          <>
            {series.description}
            {series.host && <span className="mt-2 block text-sm text-muted-foreground">{r.hostedBy.replace("{host}", series.host)}</span>}
          </>
        }
      />
      {episodes.length > 0 ? (
        <RecordsSection tracks={[]} podcasts={episodes} lang={lang} podcastsTitle={r.episodes} />
      ) : (
        <IslandEmpty island="records" title={t.recordsPodcasts.emptyTitle} />
      )}
    </div>
  );
}
