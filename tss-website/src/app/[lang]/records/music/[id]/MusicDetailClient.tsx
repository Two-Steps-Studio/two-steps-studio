"use client";

import { useEffect, useState, use } from "react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Slider } from "@/components/ui/slider";
import {
  ArrowLeft,
  Play,
  Pause,
  SkipBack,
  SkipForward,
  Volume2,
  Clock,
  Calendar,
  Music,
  ExternalLink,
  VolumeX
} from "lucide-react";
import Link from "@/components/locale-link";
import type { MusicTrack, MusicGenre } from "@/types/games-records";
import { useAudioPlayer } from "@/hooks/useAudioPlayer";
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

  const {
    audioRef,
    isPlaying,
    setIsPlaying,
    currentTime,
    volume,
    handlePlayPause,
    handleTimeUpdate,
    handleSeek,
    handleVolumeChange,
    handleSkip,
    formatTime,
  } = useAudioPlayer();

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
        <div className="p-6 rounded-xl bg-red-500/10 border border-red-500/30 text-red-200 mb-8">
          <strong>{tm.errorLabel}</strong> {tm[error ?? "notFound"]}
        </div>
        <Link href="/records/music" className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--color-records)] hover:bg-[var(--color-records)]/90 text-white rounded-full font-medium transition-colors shadow-lg">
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
          className="inline-flex items-center gap-2 text-[var(--color-records)] hover:text-[var(--color-records)]/80 transition-colors"
        >
          <ArrowLeft size={18} />
          <span>{tm.backToMusic}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* Header with Cover */}
          <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl overflow-hidden">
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
                    <Badge className="bg-[var(--color-records)]/20 text-[var(--color-records)] border-[var(--color-records)]/30 w-fit">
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

          {/* Audio Player */}
          <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl">
            <CardContent className="p-6">
              {track.audio_file_url && (
                <audio
                  ref={audioRef}
                  src={track.audio_file_url}
                  onTimeUpdate={handleTimeUpdate}
                  onEnded={() => setIsPlaying(false)}
                  onPlay={() => setIsPlaying(true)}
                  onPause={() => setIsPlaying(false)}
                />
              )}

              {track.audio_file_url ? (
                <div className="space-y-4">
                  {/* Progress Bar */}
                  <div className="space-y-2">
                    <Slider
                      value={[currentTime]}
                      max={track.duration_seconds || 0}
                      step={0.1}
                      onValueChange={handleSeek}
                      className="cursor-pointer"
                    />
                    <div className="flex justify-between text-xs text-[var(--text-muted)]">
                      <span>{formatTime(currentTime)}</span>
                      <span>{formatDuration(track.duration_seconds)}</span>
                    </div>
                  </div>

                  {/* Controls */}
                  <div className="flex items-center justify-center gap-4">
                    <Button variant="ghost" size="icon" onClick={() => handleSkip(-10)} className="text-[var(--text-muted)] hover:text-white">
                      <SkipBack size={24} />
                    </Button>
                    <Button
                      size="icon"
                      onClick={handlePlayPause}
                      className="w-16 h-16 rounded-full bg-[var(--color-records)] hover:bg-[var(--color-records)]/90 text-white"
                    >
                      {isPlaying ? <Pause size={28} /> : <Play size={28} className="ml-1" />}
                    </Button>
                    <Button variant="ghost" size="icon" onClick={() => handleSkip(10)} className="text-[var(--text-muted)] hover:text-white">
                      <SkipForward size={24} />
                    </Button>
                  </div>

                  {/* Volume */}
                  <div className="flex items-center gap-3 justify-center">
                    <Volume2 size={18} className="text-[var(--text-muted)]" />
                    <Slider
                      value={[volume]}
                      max={100}
                      step={1}
                      onValueChange={handleVolumeChange}
                      className="w-32 cursor-pointer"
                    />
                  </div>
                </div>
              ) : (
                // Was a fully-interactive player with only the play button
                // disabled (seek/skip/volume still there and doing nothing) -
                // that reads as broken, not "no audio yet". Tracks can be
                // published without an audio file attached (no upload
                // requirement in the admin form), so this needs to look
                // intentional instead.
                <div className="flex flex-col items-center justify-center gap-3 py-8 text-center">
                  <div className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--surface)]">
                    <VolumeX size={26} className="text-[var(--text-muted)]" />
                  </div>
                  <p className="text-sm font-semibold text-[var(--text-muted)]">{tm.noAudio}</p>
                  <p className="text-xs text-[var(--text-muted)]">{tm.noAudioDesc}</p>
                </div>
              )}
            </CardContent>
          </Card>

          {/* Description */}
          {track.description && (
            <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <CardTitle className="text-2xl font-bold text-[var(--text)]">{tm.descriptionLabel}</CardTitle>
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
            <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <CardTitle className="text-2xl font-bold text-[var(--text)]">{tm.lyricsLabel}</CardTitle>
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
            <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <CardTitle className="text-2xl font-bold text-[var(--text)]">{tm.externalLinksLabel}</CardTitle>
              </CardHeader>
              <CardContent className="space-y-3">
                {track.spotify_url && (
                  <Button
                    variant="outline"
                    className="w-full border-[var(--border-color)] text-[var(--text)] hover:bg-white/10 rounded-full justify-start"
                    onClick={() => window.open(track.spotify_url, '_blank')}
                  >
                    <ExternalLink size={18} className="mr-2" />
                    Spotify
                  </Button>
                )}
                {track.youtube_url && (
                  <Button
                    variant="outline"
                    className="w-full border-[var(--border-color)] text-[var(--text)] hover:bg-white/10 rounded-full justify-start"
                    onClick={() => window.open(track.youtube_url, '_blank')}
                  >
                    <ExternalLink size={18} className="mr-2" />
                    YouTube
                  </Button>
                )}
                {track.soundcloud_url && (
                  <Button
                    variant="outline"
                    className="w-full border-[var(--border-color)] text-[var(--text)] hover:bg-white/10 rounded-full justify-start"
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
          <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl">
            <CardHeader>
              <CardTitle className="text-2xl font-bold text-[var(--text)]">{tm.infoLabel}</CardTitle>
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
                  <Music size={14} className="text-[var(--color-records)]" />
                  <span className="text-[var(--text)]">{track.plays || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tags */}
          {track.tags && track.tags.length > 0 && (
            <Card className="bg-[var(--surface)] border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <CardTitle className="text-xl font-bold text-[var(--text)]">{tm.tagsLabel}</CardTitle>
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
