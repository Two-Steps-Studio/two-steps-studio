"use client";

import { useEffect, useState, use } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import {
  ArrowLeft,
  Clock,
  Calendar,
  Music,
  ExternalLink,
} from "lucide-react";
import Link from "@/components/locale-link";
import type { MusicTrack, MusicGenre } from "@/types/games-records";
import { AudioPlayer } from "@/components/records/AudioPlayer";
import { useLanguage } from "@/hooks/use-translation";
import { intlLocale } from "@/lib/i18n";

const GENRE_LABELS: Record<Exclude<MusicGenre, "other">, string> = {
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
};

export default function MusicDetailClient({ params }: { params: Promise<{ id: string }> }) {
  const [track, setTrack] = useState<MusicTrack | null>(null);
  const [loading, setLoading] = useState(true);
  const { t, language } = useLanguage();
  const tm = t.recordsMusic;
  const [error, setError] = useState<"fetchError" | "notFound" | "unknownError" | null>(null);

  const unwrappedParams = use(params);

  useEffect(() => {
    const fetchTrack = async () => {
      try {
        const res = await fetch(`/api/music?id=${unwrappedParams.id}`);
        if (!res.ok) {
          throw new Error("fetchError");
        }
        const data = await res.json();

        if (!data.success || !data.data) {
          throw new Error("notFound");
        }

        setTrack(data.data);
      } catch (err) {
        console.error("[MUSIC DETAIL] Error:", err);
        setError(err instanceof Error && (err.message === "fetchError" || err.message === "notFound") ? err.message : "unknownError");
      } finally {
        setLoading(false);
      }
    };

    fetchTrack();
  }, [unwrappedParams.id]);

  const formatDuration = (seconds?: number) => {
    if (!seconds) return "--:--";
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs.toString().padStart(2, "0")}`;
  };

  if (loading) {
    return (
      <div className="container mx-auto p-6 md:mt-6 max-w-7xl">
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-[var(--color-records)]"></div>
        </div>
      </div>
    );
  }

  if (error || !track) {
    return (
      <div className="container mx-auto p-6 md:mt-6 max-w-7xl">
        <div className="p-6 rounded-xl bg-red-500/10 border border-red-500/30 text-games-ink mb-8">
          <strong>{tm.errorLabel}</strong> {tm[error ?? "notFound"]}
        </div>
        <Link href="/records/music" className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--color-records)] hover:bg-[var(--color-records)]/90 text-on-accent rounded-full font-medium transition-colors shadow-lg">
          <ArrowLeft size={18} />
          {tm.backToMusic}
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 md:mt-6 max-w-7xl">
      <div className="mb-8">
        <Link
          href="/records/music"
          className="inline-flex items-center gap-2 text-records-ink hover:text-records-ink/80 transition-colors"
        >
          <ArrowLeft size={18} />
          <span>{tm.backToMusic}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* Header with Cover */}
          <Card className="border border-[var(--border-color)] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2">
              {track.cover_image_url && (
                <div className="aspect-square md:aspect-auto md:h-full">
                  <img
                    src={track.cover_image_url}
                    alt={track.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-8 flex flex-col justify-center">
                <div className="space-y-4">
                  {track.genre && (
                    <Badge className="bg-[var(--color-records)]/20 text-records-ink border-[var(--color-records)]/30 w-fit">
                      {track.genre === "other" ? tm.genreOther : GENRE_LABELS[track.genre]}
                    </Badge>
                  )}
                  <h1 className="text-3xl md:text-4xl font-bold text-[var(--text)] font-[family-name:var(--font-space)]">
                    {track.title}
                  </h1>
                  <p className="text-2xl text-[var(--text-muted)] font-[family-name:var(--font-outfit)]">
                    {track.artist}
                  </p>
                  {track.album && (
                    <Link href={`/records/music/album/${encodeURIComponent(track.album)}`} className="w-fit text-[var(--text-muted)] hover:underline">
                      {track.album}
                    </Link>
                  )}
                  <div className="flex items-center gap-4 text-sm text-[var(--text-muted)]">
                    <div className="flex items-center gap-2">
                      <Clock size={16} />
                      <span>{formatDuration(track.duration_seconds)}</span>
                    </div>
                    {track.release_date && (
                      <div className="flex items-center gap-2">
                        <Calendar size={16} />
                        <span>{new Date(track.release_date).toLocaleDateString(intlLocale(language))}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <AudioPlayer src={track.audio_file_url} durationSeconds={track.duration_seconds} />

          {/* Description */}
          {track.description && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{tm.descriptionLabel}</h2>
              </CardHeader>
              <CardContent>
                <div className="text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                  {track.description}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Lyrics */}
          {track.lyrics && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{tm.lyricsLabel}</h2>
              </CardHeader>
              <CardContent>
                <div className="text-[var(--text-muted)] leading-relaxed whitespace-pre-line font-mono text-sm">
                  {track.lyrics}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-8">
          {/* External Links */}
          {(track.spotify_url || track.youtube_url || track.soundcloud_url) && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{tm.externalLinksLabel}</h2>
              </CardHeader>
              <CardContent className="space-y-3">
                {track.spotify_url && (
                  <Button
                    variant="outline"
                    className="w-full border-[var(--border-color)] text-[var(--text)] rounded-full justify-start"
                    onClick={() => window.open(track.spotify_url, '_blank')}
                  >
                    <ExternalLink size={18} className="mr-2" />
                    Spotify
                  </Button>
                )}
                {track.youtube_url && (
                  <Button
                    variant="outline"
                    className="w-full border-[var(--border-color)] text-[var(--text)] rounded-full justify-start"
                    onClick={() => window.open(track.youtube_url, '_blank')}
                  >
                    <ExternalLink size={18} className="mr-2" />
                    YouTube
                  </Button>
                )}
                {track.soundcloud_url && (
                  <Button
                    variant="outline"
                    className="w-full border-[var(--border-color)] text-[var(--text)] rounded-full justify-start"
                    onClick={() => window.open(track.soundcloud_url, '_blank')}
                  >
                    <ExternalLink size={18} className="mr-2" />
                    SoundCloud
                  </Button>
                )}
              </CardContent>
            </Card>
          )}

          {/* Info */}
          <Card className="border border-[var(--border-color)] rounded-2xl">
            <CardHeader>
              <h2 className="text-2xl">{tm.infoLabel}</h2>
            </CardHeader>
            <CardContent className="space-y-4">
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)]">{tm.artistLabel}</span>
                <span className="text-[var(--text)]">{track.artist}</span>
              </div>
              {track.album && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{tm.albumLabel}</span>
                  <Link href={`/records/music/album/${encodeURIComponent(track.album)}`} className="text-[var(--text)] hover:underline">{track.album}</Link>
                </div>
              )}
              {track.release_date && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{tm.releaseDateLabel}</span>
                  <span className="text-[var(--text)]">{new Date(track.release_date).toLocaleDateString(intlLocale(language))}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)]">{tm.playsLabel}</span>
                <div className="flex items-center gap-1">
                  <Music size={14} className="text-records-ink" />
                  <span className="text-[var(--text)]">{track.plays || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tags */}
          {track.tags && track.tags.length > 0 && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{tm.tagsLabel}</h2>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {track.tags.map((tag) => (
                    <Badge key={tag} variant="secondary" className="bg-[var(--surface-hover)] text-[var(--text)] border-[var(--border-color)]">
                      {tag}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}
