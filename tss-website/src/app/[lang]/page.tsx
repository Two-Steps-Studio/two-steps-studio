import { HomeClient } from "@/components/home-client";
import { DiscoverHero } from "@/components/discover-hero";
import { DiscoverFeed } from "@/components/discover/DiscoverFeed";
import type { Metadata } from "next";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";

export async function generateMetadata({ params }: { params: Promise<{ lang: string }> }): Promise<Metadata> {
  const { lang } = await params;
  return {
    alternates: {
      canonical: `/${isLocale(lang) ? lang : DEFAULT_LOCALE}`,
      languages: { pl: "/pl", en: "/en", "x-default": "/pl" },
    },
  };
}

// Discover: the island city, then what is new across TSS (DiscoverFeed,
// server-rendered), then live Discord numbers and the newsletter.
export default async function Home({ params }: { params: Promise<{ lang: string }> }) {
  const { lang: raw } = await params;
  const lang = isLocale(raw) ? raw : DEFAULT_LOCALE;
  return (
    <div className="flex flex-col gap-16 md:gap-24">
      <DiscoverHero lang={lang} />
      <div className="flex flex-col gap-16 px-4 md:gap-24">
        <DiscoverFeed lang={lang} />
        <HomeClient />
      </div>
    </div>
  );
}
