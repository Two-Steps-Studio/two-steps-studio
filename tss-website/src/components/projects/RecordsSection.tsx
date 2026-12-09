import Link from "next/link";
import { Music2, Podcast } from "lucide-react";
import { withLocale, type Locale } from "@/lib/i18n";
import type { ProjectPodcast, ProjectTrack } from "@/lib/projects-data";
import { messages } from "@/locales";

const duration = (s?: number) => (s ? `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}` : "");

/** Tracks and podcast series of a Records project, linking to their players. */
export function RecordsSection({ tracks, podcasts, lang, podcastsTitle }: {
  tracks: ProjectTrack[];
  podcasts: ProjectPodcast[];
  lang: Locale;
  /** Heading over the episodes; a series page calls them "Odcinki". */
  podcastsTitle?: string;
}) {
  const t = messages[lang].projectPage.records;
  if (tracks.length === 0 && podcasts.length === 0) return null;
  return (
    <>
      {tracks.length > 0 && (
        <section aria-labelledby="project-tracks" className="flex flex-col gap-4">
          <h2 id="project-tracks" className="text-2xl">{t.tracks}</h2>
          <ol className="glass flex flex-col divide-y divide-[var(--border-color)] overflow-hidden rounded-[var(--radius-card)]">
            {tracks.map((track, i) => (
              <li key={track.id} className="flex items-center gap-3 p-3">
                <span className="w-6 text-right text-sm tabular-nums text-muted-foreground">{i + 1}</span>
                {track.cover_image_url ? (
                  <img src={track.cover_image_url} alt="" className="size-10 rounded-md object-cover" />
                ) : (
                  <span aria-hidden className="grid size-10 place-items-center rounded-md bg-records-bg text-records-ink">
                    <Music2 className="size-4" />
                  </span>
                )}
                <Link href={withLocale(`/records/music/${track.id}`, lang)} className="flex min-w-0 flex-1 flex-col hover:underline">
                  <span className="truncate font-semibold">{track.title}</span>
                  <span className="truncate text-sm text-muted-foreground">{track.artist}</span>
                </Link>
                <span className="text-sm tabular-nums text-muted-foreground">{duration(track.duration_seconds)}</span>
              </li>
            ))}
          </ol>
        </section>
      )}
      {podcasts.length > 0 && (
        <section aria-labelledby="project-podcasts" className="flex flex-col gap-4">
          <h2 id="project-podcasts" className="text-2xl">{podcastsTitle ?? t.podcasts}</h2>
          <ul className="grid gap-4 sm:grid-cols-2">
            {podcasts.map((p) => (
              <li key={p.id}>
                <Link
                  href={withLocale(`/records/podcasts/${p.id}`, lang)}
                  className="glass flex items-center gap-3 rounded-[var(--radius-card)] p-4 hover:border-records-ink/40"
                >
                  <span aria-hidden className="grid size-12 shrink-0 place-items-center rounded-lg bg-records-bg text-records-ink">
                    <Podcast className="size-5" />
                  </span>
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">{p.title}</span>
                    {p.description && <span className="line-clamp-2 text-sm text-muted-foreground">{p.description}</span>}
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}
    </>
  );
}
