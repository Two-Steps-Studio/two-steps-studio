import type { Metadata } from "next";
import { cache } from "react";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase-server";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { localeAlternates } from "@/lib/page-metadata";
import MusicDetailClient from "./MusicDetailClient";
import { islandOgImage } from "@/components/projects/island-theme";

type Props = { params: Promise<{ lang: string; id: string }> };

// cache() dedupes this within a single request, so generateMetadata()
// below and the JSON-LD fetch in the page body share one query instead
// of two.
// null = no such row (404); a database error throws.
const getTrack = cache(async (trackId: number) => {
  const supabase = await createClient();
  const { data: track, error } = await supabase
    .from("music_tracks")
    .select("title, artist, album, genre, description, cover_image_url, duration_seconds, visibility")
    .eq("id", trackId)
    .maybeSingle();
  if (error) throw error;
  return track;
});

async function getPublicTrack(trackId: number) {
  const track = await getTrack(trackId);

  // Same gate /api/music?id= uses for anonymous access - only a public
  // track gets rich sharing metadata / structured data.
  if (!track || track.visibility !== "public") return null;
  return track;
}

// Server-side metadata so a link to a specific track (shared on Discord,
// Twitter, etc.) shows a real title/description/cover image instead of the
// site-wide default - MusicDetailClient is "use client" and fetches its
// own data in the browser, which link-preview crawlers never execute.
export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang, id } = await params;
  const trackId = parseInt(id, 10);
  if (Number.isNaN(trackId)) return {};
  // Own canonical, or the page inherits the list's from the layout.
  const alternates = localeAlternates(`/records/music/${trackId}`, isLocale(lang) ? lang : DEFAULT_LOCALE);

  try {
    const track = await getPublicTrack(trackId);
    if (!track) return { alternates };

    const title = track.artist ? `${track.title} - ${track.artist}` : track.title;
    const description = track.description || (track.artist ? `${track.artist} - Two Steps Studio Records` : undefined);
    const image = track.cover_image_url || undefined;

    return {
      alternates,
      title: `${title} - Two Steps Studio`,
      description,
      openGraph: {
        title,
        description,
        images: [{ url: image ?? islandOgImage("records") }],
        type: "music.song",
      },
      twitter: {
        card: "summary_large_image",
        title,
        description,
        images: [image ?? islandOgImage("records")],
      },
    };
  } catch {
    return { alternates };
  }
}

export default async function MusicDetailPage({ params }: Props) {
  const { id } = await params;
  const trackId = parseInt(id, 10);

  // MusicRecording structured data - the root layout only ever emits a
  // site-wide Organization schema, never anything per-page.
  let jsonLd: Record<string, unknown> | null = null;
  if (Number.isNaN(trackId)) notFound();
  // A missing row is a real 404 (not a 200 "not found" page); on a
  // database error the client page still gets its own try.
  const track = await getTrack(trackId).catch(() => undefined);
  if (track === null) notFound();
  if (track?.visibility === "public") {
    jsonLd = {
      "@context": "https://schema.org",
      "@type": "MusicRecording",
      name: track.title,
      byArtist: track.artist ? { "@type": "MusicGroup", name: track.artist } : undefined,
      inAlbum: track.album ? { "@type": "MusicAlbum", name: track.album } : undefined,
      genre: track.genre || undefined,
      duration: track.duration_seconds ? `PT${track.duration_seconds}S` : undefined,
      image: track.cover_image_url || undefined,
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
      <MusicDetailClient params={params} />
    </>
  );
}
