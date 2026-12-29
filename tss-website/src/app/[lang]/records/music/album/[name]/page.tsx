import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { DEFAULT_LOCALE, isLocale, type Locale } from "@/lib/i18n";
import { localeAlternates } from "@/lib/page-metadata";
import { getAlbum } from "@/lib/projects-data";
import { SectionHero } from "@/components/projects/SectionHero";
import { RecordsSection } from "@/components/projects/RecordsSection";
import { islandOgImage } from "@/components/projects/island-theme";
import { messages } from "@/locales";

type Props = { params: Promise<{ lang: string; name: string }> };

const langOf = (lang: string): Locale => (isLocale(lang) ? lang : DEFAULT_LOCALE);
// Next hands the segment over still percent-encoded.
const albumName = (raw: string) => {
  try {
    return decodeURIComponent(raw).trim().slice(0, 200);
  } catch {
    return "";
  }
};

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { lang: raw, name: rawName } = await params;
  const lang = langOf(raw);
  const name = albumName(rawName);
  if (!name) return {};
  const alternates = localeAlternates(`/records/music/album/${encodeURIComponent(name)}`, lang);
  const album = await getAlbum(name).catch(() => null);
  if (!album) return { alternates };
  const title = `${album.name} - ${album.artist}`;
  return {
    title: `${title} - Two Steps Studio`,
    alternates,
    openGraph: { title, images: [{ url: album.cover ?? islandOgImage("records") }] },
  };
}

export default async function AlbumPage({ params }: Props) {
  const { lang: raw, name: rawName } = await params;
  const lang = langOf(raw);
  const name = albumName(rawName);
  if (!name) notFound();
  const album = await getAlbum(name);
  if (!album) notFound();
  const t = messages[lang];

  const jsonLd = JSON.stringify({
    "@context": "https://schema.org",
    "@type": "MusicAlbum",
    name: album.name,
    image: album.cover ?? undefined,
    byArtist: album.artist ? { "@type": "MusicGroup", name: album.artist } : undefined,
    numTracks: album.tracks.length,
    track: album.tracks.map((tr, i) => ({ "@type": "MusicRecording", name: tr.title, position: i + 1 })),
  }).replace(/</g, "\\u003c");

  return (
    <div className="container mx-auto flex max-w-5xl flex-col gap-8">
      {/* "<" escaped, so album text can never close the script tag. */}
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: jsonLd }} />
      <SectionHero
        island="records"
        scene="music"
        islandName={t.islandPage.records.title}
        title={album.name}
        lead={`${t.projectPage.records.album} · ${album.artist}`}
      />
      <RecordsSection tracks={album.tracks} podcasts={[]} lang={lang} />
    </div>
  );
}
