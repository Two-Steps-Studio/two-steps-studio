"use client";

import dynamic from "next/dynamic";
import { useLanguage } from "../hooks/use-translation";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { SectionTitle } from "./doodles/SectionTitle";
import { Cloud, Envelope, GrassLine, MiniSprite, Tape } from "./doodles/Doodles";

// The client-only tail of Discover: live Discord numbers and the newsletter.
// Everything above it (city, projects, Journal, Społeczność) is server-
// rendered by DiscoverHero and DiscoverFeed.

const OnlineChart = dynamic(() => import("./online-chart").then(mod => mod.OnlineChart), {
  ssr: false,
  loading: () => <div className="h-60 rounded-2xl bg-white/5 animate-pulse" />
});

const DiscordStatsLive = dynamic(() => import("./discord-stats-live").then(mod => mod.DiscordStatsLive), {
  ssr: false,
  loading: () => <div className="h-40 rounded-2xl bg-white/5 animate-pulse" />
});

const NewsletterForm = dynamic(() => import("./newsletter-form").then(mod => mod.NewsletterForm), {
  ssr: false
});

export function HomeClient() {
  const { t: translations } = useLanguage();

  return (
    <div className="flex flex-col gap-16 md:gap-24 pb-20">
      {/* Community Stats Section */}
      <section>
        <SectionTitle align="center" className="mb-16" tone="text-records-ink" accent={ISLAND_THEME.records.accent} sprite="records">
          {translations.discover.discordTitle}
        </SectionTitle>
        <div className="grid grid-cols-1 gap-8">
          <DiscordStatsLive />
          <OnlineChart />
        </div>
      </section>

      {/* Newsletter: a letter on paper, with the city's ground under it */}
      <section>
        <div className="relative overflow-hidden rounded-2xl border-2 border-[var(--text)] bg-[var(--card-bg)] px-6 pb-20 pt-14 text-center md:px-24 md:pt-20">
          <Tape className="absolute -top-1 left-1/2 h-7 w-28 -translate-x-1/2 rotate-2 text-games-art" />
          <Cloud className="absolute left-8 top-10 hidden h-12 w-24 text-ocean-art md:block" />
          <Cloud className="absolute right-12 top-24 hidden h-9 w-20 text-records-art md:block" />
          <Envelope className="mx-auto mb-6 h-24 w-36 text-ocean-ink" />
          <h2 className="title-pop mb-5 break-words text-4xl sm:text-5xl md:text-7xl">{translations.home.newsletterTitle}</h2>
          <p className="mx-auto mb-10 max-w-2xl text-lg text-[var(--text-muted)] md:text-xl">{translations.home.newsletterSubtitle}</p>
          <div className="relative z-10 mx-auto max-w-xl">
            <NewsletterForm />
          </div>
          <MiniSprite look="plain" walk className="absolute bottom-3 left-[12%] h-16 w-16" />
          <MiniSprite look="records" className="absolute bottom-3 right-[14%] h-14 w-14" />
          <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
        </div>
      </section>
    </div>
  );
}
