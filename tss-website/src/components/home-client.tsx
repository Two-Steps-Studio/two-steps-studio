"use client";

import dynamic from "next/dynamic";
import { useLanguage } from "../hooks/use-translation";
import { Star, ArrowRight, Rocket, Gamepad2, Mic2, Code2, Trophy, Library, FileVideo } from "lucide-react";
import Link from "@/components/locale-link";
import { motion } from "framer-motion";
import { IslandCard } from "./home/IslandCard";
import { SectionTitle } from "./doodles/SectionTitle";
import { Cloud, Envelope, GrassLine, MiniSprite, Tape } from "./doodles/Doodles";

export const metadata = {
  title: 'Two Steps Studio — Beatmaps, Games and Community',
  description: 'The Two Steps Studio website — a platform with beatmaps, games, and podcasts. Join other users and discover the world!',
  keywords: [ 'games', 'discord', 'music', 'podcasts'],
  openGraph: {
    type: 'website',
    locale: 'en_US',
    url: 'https://tss.net',
    siteName: 'Two Steps Studio',
    images: [
      {
        url: '/og-image.png',
        width: 1200,
        height: 630,
        alt: 'Two Steps Studio',
      },
    ],
  },
  twitter: {
    card: 'summary_large_image',
    site: '@two_stepstudio',
    creator: '@two_stepstudio',
  },
  robots: {
    index: true,
    follow: true,
    googleBot: {
      index: true,
      follow: true,
    },
  },
};
const OnlineChart = dynamic(() => import("./online-chart").then(mod => mod.OnlineChart), {
  ssr: false,
  loading: () => <div className="h-60 rounded-[2.5rem] bg-white/5 animate-pulse" />
});

const NewsFeed = dynamic(() => import("./news-feed").then(mod => mod.NewsFeed), {
  ssr: false,
  loading: () => <div className="h-96 rounded-[3rem] bg-white/5 animate-pulse" />
});

const DiscordStatsLive = dynamic(() => import("./discord-stats-live").then(mod => mod.DiscordStatsLive), {
  ssr: false,
  loading: () => <div className="h-40 rounded-[2.5rem] bg-white/5 animate-pulse" />
});

const NewsletterForm = dynamic(() => import("./newsletter-form").then(mod => mod.NewsletterForm), {
  ssr: false
});

const t = {
    pl: {
        hero: {
            badge: "",
            title: "TWO STEPS",
            titleAccent: "STUDIO",
            desc: "Kreatywny kolektyw przesuwający granice cyfrowego świata. Od epickich światów gier po nowoczesne rozwiązania programistyczne.",
            ctaPrimary: "POBIERZ NASZ APLIKACJĘ ",
            ctaSecondary: "DOŁĄCZ DO NAS",
        },
        marquee: ["Nowe projekty", "E-sport", "Games", "Records", "DEV", "Community",],
        sections: {
            games: { title: "Games", desc: "Interaktywne światy.", stats: "0 gier" },
            records: { title: "Records", desc: "Brzmienie pasji.", stats: "0 utwory" },
            dev: { title: "DEV", desc: "Kod przyszłości.", stats: "1 projektów" },
        }
    },
    en: {
        hero: {
            badge: "",
            title: "TWO STEPS",
            titleAccent: "STUDIO",
            desc: "A creative collective pushing the boundaries of the digital world. From epic game worlds to cutting-edge software solutions.",
            ctaPrimary: "DOWNLOAD OUR APP",
            ctaSecondary: "JOIN US",
        },
        marquee: ["New projects", "Games", "Records", "DEV", "Community"],
        sections: {
            games: { title: "Games", desc: "Interactive worlds.", stats: "0 games" },
            records: { title: "Records", desc: "Sound of passion.", stats: "0 tracks" },
            dev: { title: "DEV", desc: "Code of tomorrow.", stats: "1 projects" },
        }
    },
    de: {
        hero: {
            badge: "",
            title: "TWO STEPS",
            titleAccent: "STUDIO",
            desc: "Ein kreatives Kollektiv, das die Grenzen der digitalen Welt verschiebt. Von epischen Spielwelten bis zu modernen Softwarelösungen.",
            ctaPrimary: "APP HERUNTERLADEN",
            ctaSecondary: "MACH MIT",
        },
        marquee: ["Neue Projekte", "E-Sport", "Games", "Records", "DEV", "Community"],
        sections: {
            games: { title: "Games", desc: "Interaktive Welten.", stats: "0 Spiele" },
            records: { title: "Records", desc: "Klang der Leidenschaft.", stats: "0 Titel" },
            dev: { title: "DEV", desc: "Code der Zukunft.", stats: "1 Projekte" },
        }
    }
};

interface HomeNewsItem {
  id: number;
  slug: string;
  title: string;
  content: string;
  image_url: string;
  category: string;
  published_at: string;
}

export function HomeClient({ initialNews = [] }: { initialNews?: HomeNewsItem[] }) {
  const { language, t: translations } = useLanguage();
  const content = t[language as keyof typeof t] || t.en;

  return (
    <div className="flex flex-col gap-16 md:gap-32 pb-20">
      {/* Marquee Section */}
      <div className="relative py-4 overflow-hidden border-y border-[var(--border-color)] bg-black/5 dark:bg-white/5 backdrop-blur-sm -mx-4 md:-mx-8">
        <motion.div 
          animate={{ x: [0, -1000] }}
          transition={{ duration: 20, repeat: Infinity, ease: "linear" }}
          className="flex whitespace-nowrap gap-12 items-center"
        >
          {[...Array(4)].map((_, i) => (
            <div key={i} className="flex gap-12 items-center">
              {content.marquee.map((item) => (
                  <div key={item} className="flex items-center gap-4 pr-4">
                    <Star size={16} className="text-ocean-ink fill-current" />
                      <span className="text-2xl font-black tracking-tight opacity-80">{item}</span>
                  </div>
              ))}
            </div>
          ))}
        </motion.div>
      </div>

      {/* Departments: each one is its island, on its own paper */}
      <section className="px-4">
        <div className="grid grid-cols-1 gap-8 md:grid-cols-12">
          <div className="md:col-span-7">
            <IslandCard island="games" big tilt={-1} href="/games" title={content.sections.games.title} desc={content.sections.games.desc} stat={content.sections.games.stats} cta={translations.homeExtra.exploreLink} />
          </div>
          <div className="md:col-span-5">
            <IslandCard island="records" tilt={1} href="/records" title={content.sections.records.title} desc={content.sections.records.desc} stat={content.sections.records.stats} cta={translations.homeExtra.exploreLink} />
          </div>
          <div className="md:col-span-5">
            <IslandCard island="dev" tilt={1} href="/dev" title={content.sections.dev.title} desc={content.sections.dev.desc} stat={content.sections.dev.stats} cta={translations.homeExtra.exploreLink} />
          </div>
          <div className="relative hidden items-center justify-center md:col-span-7 md:flex">
            <Cloud className="absolute left-10 top-6 h-12 w-24 text-[var(--text)]" />
            <Cloud className="absolute bottom-10 right-16 h-10 w-20 text-[var(--text)]" />
            <MiniSprite look="studio" walk className="h-40 w-40" />
          </div>
        </div>
      </section>

      {/* News Feed Section */}
      <section className="px-4">
        <SectionTitle
          className="mb-12"
          subtitle={translations.home.newsSubtitle}
          sprite="studio"
          action={
            <Link href="/journal" className="group flex items-center gap-3 text-lg font-bold text-ocean-ink">
              {translations.home.viewAll}
              <span className="flex h-12 w-12 items-center justify-center rounded-full border-2 border-current transition-colors group-hover:bg-[var(--color-ocean-bg)]">
                <ArrowRight size={20} />
              </span>
            </Link>
          }
        >
          {translations.home.newsTitle}
        </SectionTitle>
        <NewsFeed initialNews={initialNews} />
      </section>

      {/* Community Stats Section */}
      <section className="px-4">
        <SectionTitle align="center" className="mb-16" tone="text-records-ink" sprite="records">
          {translations.home.communityTitle}
        </SectionTitle>
        <div className="grid grid-cols-1 gap-8">
          <DiscordStatsLive />
          <OnlineChart />
        </div>
      </section>

      {/* Newsletter: a letter on paper, with the city's ground under it */}
      <section className="px-4">
        <div className="relative overflow-hidden rounded-[2.5rem] border-2 border-[var(--text)] bg-[var(--card-bg)] px-6 pb-20 pt-14 text-center md:px-24 md:pt-20">
          <Tape className="absolute -top-1 left-1/2 h-7 w-28 -translate-x-1/2 rotate-2 text-ocean-ink" />
          <Cloud className="absolute left-8 top-10 hidden h-12 w-24 text-[var(--text)] md:block" />
          <Cloud className="absolute right-12 top-24 hidden h-9 w-20 text-[var(--text)] md:block" />
          <Envelope className="mx-auto mb-6 h-24 w-36 text-ocean-ink" />
          <h2 className="mb-5 text-5xl md:text-7xl">{translations.home.newsletterTitle}</h2>
          <p className="mx-auto mb-10 max-w-2xl text-lg text-[var(--text-muted)] md:text-xl">{translations.home.newsletterSubtitle}</p>
          <div className="relative z-10 mx-auto max-w-xl">
            <NewsletterForm />
          </div>
          <MiniSprite look="plain" walk className="absolute bottom-3 left-[12%] h-16 w-16" />
          <MiniSprite look="records" className="absolute bottom-3 right-[14%] h-14 w-14" />
          <GrassLine className="absolute inset-x-0 bottom-0 h-7 w-full text-[var(--text)]" />
        </div>
      </section>

    </div>
  );
}
