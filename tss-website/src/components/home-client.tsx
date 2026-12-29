"use client";

import dynamic from "next/dynamic";
import { useLanguage } from "../hooks/use-translation";
import Link from "@/components/locale-link";
import { DISCORD_PATH } from "@/lib/links";
import { Button } from "./ui/button";
import { Scene } from "./Scene";
import { GrassLine, MiniSprite } from "./doodles/Doodles";

// The client-only tail of Discover: live Discord numbers and the newsletter.
// Everything above it (city, projects, Journal, Społeczność) is server-
// rendered by DiscoverHero and DiscoverFeed.

const DiscordStatsLive = dynamic(() => import("./discord-stats-live").then(mod => mod.DiscordStatsLive), { ssr: false });

const NewsletterForm = dynamic(() => import("./newsletter-form").then(mod => mod.NewsletterForm), {
  ssr: false
});

export function HomeClient() {
  const { t } = useLanguage();

  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <section className="flex flex-col gap-6 rounded-[1.75rem] bg-records-art p-8 text-on-accent md:p-12 lg:max-xl:p-8">
        <h2 className="headline text-4xl md:text-5xl">{t.discover.discordTitle}</h2>
        <DiscordStatsLive />
        <div className="mt-auto flex flex-col items-start gap-6 sm:flex-row sm:items-end sm:justify-between lg:max-xl:flex-col lg:max-xl:items-start">
          <Button asChild size="lg" className="bg-on-accent text-white hover:bg-on-accent/85">
            <Link href={DISCORD_PATH} prefetch={false} target="_blank">{t.discover.discordCta}</Link>
          </Button>
          <Scene name="voice" className="w-60 shrink-0 max-sm:self-center lg:max-xl:self-center" />
        </div>
      </section>

      {/* Newsletter: a letter on paper, with the city's ground under it */}
      <section className="relative flex flex-col gap-6 overflow-hidden rounded-[1.75rem] border border-[var(--border-color)] bg-[var(--card-bg)] p-8 pb-28 md:p-12 md:pb-32">
        <h2 className="headline break-words text-4xl md:text-5xl">{t.home.newsletterTitle}</h2>
        <p className="max-w-md text-lg text-[var(--text-muted)]">{t.home.newsletterSubtitle}</p>
        <div className="relative z-10">
          <NewsletterForm />
        </div>
        <MiniSprite look="plain" walk className="absolute bottom-3 left-[12%] size-16" />
        <MiniSprite look="records" className="absolute bottom-3 right-[14%] size-14" />
        <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-films-art" />
      </section>
    </div>
  );
}
