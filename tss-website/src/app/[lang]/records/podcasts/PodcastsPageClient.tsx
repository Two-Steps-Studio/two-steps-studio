"use client";

import Link from "@/components/locale-link";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Search } from "lucide-react";
import type { Podcast } from "@/types/games-records";
import { useLanguage } from "@/hooks/use-translation";
import { intlLocale } from "@/lib/i18n";
import { SectionHero } from "@/components/projects/SectionHero";
import { IslandSubnav } from "@/components/projects/IslandSubnav";
import { IslandEmpty } from "@/components/projects/IslandEmpty";
import { ReleaseRow } from "@/components/records/ReleaseRow";
import { pillClass } from "@/lib/pill";

const SEARCH_FROM = 5;

export default function PodcastsPageClient({ initialPodcasts }: { initialPodcasts: Podcast[] }) {
  const { t, language } = useLanguage();
  const podcasts = initialPodcasts;
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSeason, setSelectedSeason] = useState<number | "all">("all");

  const filteredPodcasts = podcasts.filter((podcast) => {
    const matchesSearch =
      searchQuery === "" ||
      podcast.title?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      podcast.description?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      podcast.host?.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesSeason =
      selectedSeason === "all" || podcast.season === selectedSeason;

    return matchesSearch && matchesSeason;
  });

  // Episodes without a season used to add an empty "undefined" season button.
  const seasons = Array.from(new Set(podcasts.map((p) => p.season).filter((s): s is number => typeof s === "number"))).sort((a, b) => a - b);

  return (
      <div className="container mx-auto max-w-7xl">
        <SectionHero island="records" scene="podcasts" islandName={t.islandPage.records.title} title={t.recordsPodcasts.title} className="mb-10" />

      <IslandSubnav island="records" className="mb-10" />

      {/* A search box over three episodes only takes their place. */}
      {(podcasts.length > SEARCH_FROM || seasons.length > 1) && (
        <div className="mb-8 flex flex-col gap-4">
          {podcasts.length > SEARCH_FROM && (
            <div className="relative">
              <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-[var(--text-muted)]" size={20} />
              <Input
                type="search"
                aria-label={t.recordsPodcasts.searchPlaceholder}
                placeholder={t.recordsPodcasts.searchPlaceholder}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="h-12 rounded-xl bg-[var(--card-bg)] pl-12"
              />
            </div>
          )}
          {seasons.length > 1 && (
            <div role="group" aria-label={t.recordsPodcasts.seasonLabel} className="flex flex-wrap gap-2">
              {(["all", ...seasons] as const).map((season) => (
                <button key={season} type="button" aria-pressed={selectedSeason === season} onClick={() => setSelectedSeason(season)} className={pillClass(selectedSeason === season)}>
                  {season === "all" ? t.recordsPodcasts.allSeasons : `${t.recordsPodcasts.seasonPrefix}${season}`}
                </button>
              ))}
            </div>
          )}
        </div>
      )}

      {filteredPodcasts.length === 0 ? (
        <IslandEmpty
          island="records"
          title={t.recordsPodcasts.emptyTitle}
          hint={searchQuery || selectedSeason !== "all" ? t.recordsPodcasts.emptyFiltered : undefined}
          art={searchQuery || selectedSeason !== "all" ? "empty-no-results" : undefined}
        >
          {!(searchQuery || selectedSeason !== "all") && (
            <Link href="/records/plugins" className="font-semibold text-records-ink underline underline-offset-4">{t.recordsPage.emptyLink}</Link>
          )}
        </IslandEmpty>
      ) : (
        <ul className="-mt-4">
          {filteredPodcasts.map((podcast) => (
            <ReleaseRow
              key={podcast.id}
              href={`/records/podcasts/${podcast.id}`}
              cover={podcast.thumbnail_url}
              title={podcast.title}
              subtitle={podcast.host}
              description={podcast.description}
              facts={[
                podcast.featured && t.recordsPodcasts.featuredBadge,
                podcast.season && `${t.recordsPodcasts.seasonPrefix}${podcast.season}`,
                podcast.episode_number && `${t.recordsPodcasts.episodePrefix}${podcast.episode_number}`,
                podcast.published_date ? new Date(podcast.published_date).toLocaleDateString(intlLocale(language)) : t.recordsPodcasts.recentlyFallback,
              ].filter(Boolean)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
