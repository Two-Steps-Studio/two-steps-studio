"use client";

import { useEffect, useState, use } from "react";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import {
  ArrowLeft,
  Clock,
  Calendar,
  Mic2,
  User
} from "lucide-react";
import Link from "@/components/locale-link";
import type { PodcastWithSeries } from "@/types/games-records";
import { AudioPlayer } from "@/components/records/AudioPlayer";
import { useLanguage } from "@/hooks/use-translation";
import { intlLocale } from "@/lib/i18n";

export default function PodcastDetailClient({ params }: { params: Promise<{ id: string }> }) {
  const { t, language } = useLanguage();
  const [podcast, setPodcast] = useState<PodcastWithSeries | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const unwrappedParams = use(params);

  useEffect(() => {
    const fetchPodcast = async () => {
      try {
        const res = await fetch(`/api/podcasts?id=${unwrappedParams.id}`);
        if (!res.ok) {
          if (res.status === 404) {
            throw new Error(t.recordsPodcasts.notFound);
          }
          throw new Error(t.recordsPodcasts.fetchError);
        }
        const data = await res.json();

        if (!data.success || !data.data) {
          throw new Error(t.recordsPodcasts.notFound);
        }

        setPodcast(data.data);
      } catch (err) {
        console.error("[PODCAST DETAIL] Error:", err);
        // Only our own messages; a network/parse error's text is technical English.
        const ours = [t.recordsPodcasts.fetchError, t.recordsPodcasts.notFound];
        setError(err instanceof Error && ours.includes(err.message) ? err.message : t.recordsPodcasts.unknownError);
      } finally {
        setLoading(false);
      }
    };

    fetchPodcast();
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

  if (error || !podcast) {
    return (
      <div className="container mx-auto p-6 md:mt-6 max-w-7xl">
        <div className="p-6 rounded-xl bg-red-500/10 border border-red-500/30 text-games-ink mb-8">
          <strong>{t.recordsPodcasts.errorLabel}</strong> {error || t.recordsPodcasts.notFound}
        </div>
        <Link href="/records/podcasts" className="inline-flex items-center gap-2 px-6 py-3 bg-[var(--color-records)] hover:bg-[var(--color-records)]/90 text-on-accent rounded-full font-medium transition-colors shadow-lg">
          <ArrowLeft size={18} />
          {t.recordsPodcasts.backToPodcasts}
        </Link>
      </div>
    );
  }

  return (
    <div className="container mx-auto p-6 md:mt-6 max-w-7xl">
      <div className="mb-8">
        <Link
          href="/records/podcasts"
          className="inline-flex items-center gap-2 text-records-ink hover:text-records-ink/80 transition-colors"
        >
          <ArrowLeft size={18} />
          <span>{t.recordsPodcasts.backToPodcasts}</span>
        </Link>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-8">
        <div className="lg:col-span-2 space-y-8">
          {/* Header with Thumbnail */}
          <Card className="border border-[var(--border-color)] rounded-2xl overflow-hidden">
            <div className="grid grid-cols-1 md:grid-cols-2">
              {podcast.thumbnail_url && (
                <div className="aspect-square md:aspect-auto md:h-full">
                  <img
                    src={podcast.thumbnail_url}
                    alt={podcast.title}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div className="p-8 flex flex-col justify-center">
                <div className="space-y-4">
                  <div className="flex items-center gap-3 flex-wrap">
                    {podcast.episode_number && (
                      <Badge className="bg-[var(--color-records)]/20 text-records-ink border-[var(--color-records)]/30">
                        {t.recordsPodcasts.episodePrefix}{podcast.episode_number}
                      </Badge>
                    )}
                    {podcast.season && (
                      <Badge variant="secondary" className="bg-[var(--surface-hover)] text-[var(--text)] border-[var(--border-color)]">
                        {t.recordsPodcasts.seasonPrefix}{podcast.season}
                      </Badge>
                    )}
                  </div>
                  <h1 className="text-3xl md:text-4xl font-bold text-[var(--text)] font-[family-name:var(--font-space)]">
                    {podcast.title}
                  </h1>
                  {podcast.host && (
                    <div className="flex items-center gap-2 text-[var(--text-muted)]">
                      <User size={18} />
                      <span>{podcast.host}</span>
                    </div>
                  )}
                  {podcast.podcast_series && (
                    <Link href={`/records/podcasts/series/${podcast.series_id}`} className="w-fit text-[var(--text-muted)] hover:underline">
                      {podcast.podcast_series.title}
                    </Link>
                  )}
                  <div className="flex items-center gap-4 text-sm text-[var(--text-muted)]">
                    <div className="flex items-center gap-2">
                      <Clock size={16} />
                      <span>{formatDuration(podcast.duration_seconds)}</span>
                    </div>
                    {podcast.published_date && (
                      <div className="flex items-center gap-2">
                        <Calendar size={16} />
                        <span>{new Date(podcast.published_date).toLocaleDateString(intlLocale(language))}</span>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>
          </Card>

          <AudioPlayer src={podcast.audio_file_url} durationSeconds={podcast.duration_seconds} />

          {/* Description */}
          {podcast.description && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{t.recordsPodcasts.descriptionLabel}</h2>
              </CardHeader>
              <CardContent>
                <div className="text-[var(--text-muted)] leading-relaxed whitespace-pre-line">
                  {podcast.description}
                </div>
              </CardContent>
            </Card>
          )}

          {/* Guests */}
          {podcast.guests && podcast.guests.length > 0 && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{t.recordsPodcasts.guestsLabel}</h2>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {podcast.guests.map((guest) => (
                    <Badge key={guest} variant="secondary" className="bg-[var(--surface-hover)] text-[var(--text)] border-[var(--border-color)]">
                      {guest}
                    </Badge>
                  ))}
                </div>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-8">
          {/* Info */}
          <Card className="border border-[var(--border-color)] rounded-2xl">
            <CardHeader>
              <h2 className="text-2xl">{t.recordsPodcasts.infoLabel}</h2>
            </CardHeader>
            <CardContent className="space-y-4">
              {podcast.host && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{t.recordsPodcasts.hostLabel}</span>
                  <span className="text-[var(--text)]">{podcast.host}</span>
                </div>
              )}
              {podcast.episode_number && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{t.recordsPodcasts.episodeNumberLabel}</span>
                  <span className="text-[var(--text)]">{podcast.episode_number}</span>
                </div>
              )}
              {podcast.season && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{t.recordsPodcasts.seasonLabel}</span>
                  <span className="text-[var(--text)]">{podcast.season}</span>
                </div>
              )}
              {podcast.published_date && (
                <div className="flex justify-between items-center">
                  <span className="text-[var(--text-muted)]">{t.recordsPodcasts.publishDateLabel}</span>
                  <span className="text-[var(--text)]">{new Date(podcast.published_date).toLocaleDateString(intlLocale(language))}</span>
                </div>
              )}
              <div className="flex justify-between items-center">
                <span className="text-[var(--text-muted)]">{t.recordsPodcasts.playsLabel}</span>
                <div className="flex items-center gap-1">
                  <Mic2 size={14} className="text-records-ink" />
                  <span className="text-[var(--text)]">{podcast.plays || 0}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Tags */}
          {podcast.tags && podcast.tags.length > 0 && (
            <Card className="border border-[var(--border-color)] rounded-2xl">
              <CardHeader>
                <h2 className="text-2xl">{t.recordsPodcasts.tagsLabel}</h2>
              </CardHeader>
              <CardContent>
                <div className="flex flex-wrap gap-2">
                  {podcast.tags.map((tag) => (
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
