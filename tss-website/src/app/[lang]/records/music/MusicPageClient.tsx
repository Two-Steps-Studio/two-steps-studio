"use client";

import Link from "@/components/locale-link";
import { useMemo, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Search, ExternalLink } from "lucide-react";
import type { MusicTrack, MusicGenre } from "@/types/games-records";
import { useLanguage } from "@/hooks/use-translation";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { ReleaseRow } from "@/components/records/ReleaseRow";
import { pillClass } from "@/lib/pill";

const GENRES: MusicGenre[] = ['pop', 'rock', 'hip_hop', 'electronic', 'classical', 'jazz', 'blues', 'country', 'reggae', 'metal', 'indie', 'other'];
const SEARCH_FROM = 5;

export default function MusicPageClient({ initialTracks }: { initialTracks: MusicTrack[] }) {
  const { t } = useLanguage();

  const GENRE_LABELS: Record<MusicGenre, string> = {
    pop: 'Pop',
    rock: 'Rock',
    hip_hop: 'Hip-Hop',
    electronic: 'Electronic',
    classical: 'Classical',
    jazz: 'Jazz',
    blues: 'Blues',
    country: 'Country',
    reggae: 'Reggae',
    metal: 'Metal',
    indie: 'Indie',
    other: t.recordsMusic.genreOther,
  };

  const tracks = initialTracks;
  const genres = GENRES.filter((g) => tracks.some((track) => track.genre === g));
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedGenre, setSelectedGenre] = useState<MusicGenre | "all">("all");

  const formatDuration = (seconds?: number) => {
    if (!seconds) return "--:--";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  const filteredTracks = useMemo(() => tracks.filter((track) => {
    const matchesSearch =
      searchQuery === "" ||
      track.title?.toLowerCase ().includes(searchQuery.toLowerCase()) ||
      track.artist?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      track.album?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesGenre =
      selectedGenre === "all" || track.genre === selectedGenre;

    return matchesSearch && matchesGenre;
  }), [tracks, searchQuery, selectedGenre]);

  return (
    <div className="container mx-auto max-w-7xl">
      <SectionHero island="records" scene="music" islandName={t.islandPage.records.title} title={t.recordsMusic.title} className="mb-10" />

      <IslandSubnav island="records" className="mb-10" />

      {/* A search box over three songs only takes their place. */}
      {(tracks.length > SEARCH_FROM || genres.length > 1) && (
        <div className="mb-8 flex flex-col gap-4">
          {tracks.length > SEARCH_FROM && (
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" size={20} />
              <Input
                type="search"
                aria-label={t.recordsMusic.searchPlaceholder}
                placeholder={t.recordsMusic.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 rounded-xl bg-[var(--card-bg)] pl-12"
              />
            </div>
          )}
          {genres.length > 1 && (
            <div role="group" aria-label={t.recordsMusic.genreLabel} className="flex flex-wrap gap-2">
              {(["all", ...genres] as const).map((genre) => (
                <button key={genre} type="button" aria-pressed={selectedGenre === genre} onClick={() => setSelectedGenre(genre)} className={pillClass(selectedGenre === genre)}>
                  {genre === "all" ? t.recordsMusic.allGenres : GENRE_LABELS[genre]}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {filteredTracks.length === 0 ? (
        <IslandEmpty
          island="records"
          title={t.recordsMusic.emptyTitle}
          hint={searchQuery || selectedGenre !== "all" ? t.recordsMusic.emptyFiltered : undefined}
          art={searchQuery || selectedGenre !== "all" ? "empty-no-results" : undefined}
        >
          {!(searchQuery || selectedGenre !== "all") && (
            <Link href="/records/plugins" className="font-semibold text-records-ink underline underline-offset-4">{t.recordsPage.emptyLink}</Link>
          )}
        </IslandEmpty>
      ) : (
        <ul className="-mt-4">
          {filteredTracks.map((track) => (
            <ReleaseRow
              key={track.id}
              href={`/records/music/${track.id}`}
              cover={track.cover_image_url}
              title={track.title}
              subtitle={[track.artist, track.album].filter(Boolean).join(", ")}
              facts={[track.genre && GENRE_LABELS[track.genre], formatDuration(track.duration_seconds)].filter(Boolean)}
            >
              {track.spotify_url && (
                <Button asChild variant="outline" size="icon">
                  <a href={track.spotify_url} target="_blank" rel="noopener noreferrer" aria-label={`Spotify: ${track.title}`}>
                    <ExternalLink aria-hidden="true" />
                  </a>
                </Button>
              )}
            </ReleaseRow>
          ))}
        </ul>
      )}
    </div>
  );
}
