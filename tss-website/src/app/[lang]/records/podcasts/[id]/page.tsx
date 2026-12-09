import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { localeAlternates } from "@/lib/page-metadata";
import PodcastDetailClient from "./PodcastDetailClient";
import { islandOgImage } from "@/components/projects/island-theme";

type Props = { params: Promise<{ lang: string; id: string }> };

// cache() dedupes this within a single request, so generateMetadata()
// below and the JSON-LD fetch in the page body share one query instead
// of two.
// null = no such row (404); a database error throws.
const getPodcast = cache(async (podcastId: number) => {
  const supabase = await createClient();
  const { data: podcast, error } = await supabase
    .from("podcasts")
    .select("title, description, host, season, episode_number, thumbnail_url, audio_file_url, duration_seconds, published_date, visibility")
    .eq("id", podcastId)
    .maybeSingle();
  if (error) throw error;
  return podcast;
});

async function getPublicPodcast(podcastId: number) {
  const podcast = await getPodcast(podcastId);

  // Same gate /api/podcasts?id= uses for anonymous access - a private/
  // unlisted podcast's title never leaks into a link preview.
  if (!podcast || podcast.visibility !== "public") return null;
  return podcast;
}

// Server-side metadata so a shared podcast link (Discord, Twitter, etc.)
// shows a real title/description instead of the site-wide default -
// PodcastDetailClient is "use client" and fetches its own data in the
// browser, which link-preview crawlers never execute. Mirrors
// games/[id]/page.tsx's generateMetadata - this page had no split (and
// so no real metadata) at all before.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, id } = await params;
  const podcastId = parseInt(id, 10);
  if (Number.isNaN(podcastId)) return {};
  // Own canonical, or the page inherits the list's from the layout.
  const alternates = localeAlternates(`/records/podcasts/${podcastId}`, isLocale(lang) ? lang : DEFAULT_LOCALE);

  try {
    const podcast = await getPublicPodcast(podcastId);
    if (!podcast) return { alternates };

    return {
      alternates,
      title: `${podcast.title} - Two Steps Studio`,
      description: podcast.description || undefined,
      openGraph: {
        title: podcast.title,
        description: podcast.description || undefined,
        images: [{ url: podcast.thumbnail_url ?? islandOgImage("records") }],
        type: "website",
      },
      twitter: {
        card: "summary_large_image",
        title: podcast.title,
        description: podcast.description || undefined,
        images: [podcast.thumbnail_url ?? islandOgImage("records")],
      },
    };
  } catch {
    return { alternates };
  }
}

export default async function PodcastDetailPage({ params }: Props) {
  const { id } = await params;
  const podcastId = parseInt(id, 10);

  // PodcastEpisode structured data - the root layout only ever emits a
  // site-wide Organization schema, never anything per-page.
  let jsonLd: Record<string, unknown> | null = null;
  if (Number.isNaN(podcastId)) notFound();
  // A missing row is a real 404 (not a 200 "not found" page); on a
  // database error the client page still gets its own try.
  const podcast = await getPodcast(podcastId).catch(() => undefined);
  if (podcast === null) notFound();
  if (podcast?.visibility === "public") {
    jsonLd = {
      "@context": "https://schema.org",
      "@type": "PodcastEpisode",
      name: podcast.title,
      description: podcast.description || undefined,
      image: podcast.thumbnail_url || undefined,
      datePublished: podcast.published_date || undefined,
      episodeNumber: podcast.episode_number || undefined,
      seasonNumber: podcast.season || undefined,
      duration: podcast.duration_seconds ? `PT${podcast.duration_seconds}S` : undefined,
      associatedMedia: podcast.audio_file_url ? { "@type": "MediaObject", contentUrl: podcast.audio_file_url } : undefined,
      partOfSeries: { "@type": "PodcastSeries", name: "Two Steps Studio Podcast" },
    };
  }

  return (
    <>
      {jsonLd && (
        <script
          type="application/ld+json"
          // "</script>" in a title would otherwise end the tag early
          dangerouslySetInnerHTML={{ __html: JSON.stringify(jsonLd).replace(/</g, "\\u003c") }}
        />
      )}
      <PodcastDetailClient params={params} />
    </>
  );
}
