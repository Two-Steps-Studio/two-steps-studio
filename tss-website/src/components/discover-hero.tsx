import Link from "next/link";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { IslandCity, type CityIsland } from "@/components/world/IslandCity";
import { withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

// Discover's opening: a short line about the studio, then the island city.
// Server-rendered - the city animates with SVG alone.
export function DiscoverHero({ lang }: { lang: Locale }) {
  const m = messages[lang];
  const t = m.discoverHero;
  const islands: CityIsland[] = [
    { kind: "studio", label: m.nav.studio, href: withLocale("/studio", lang) },
    { kind: "games", label: m.nav.games, href: withLocale("/games", lang) },
    { kind: "records", label: m.nav.records, href: withLocale("/records", lang) },
    { kind: "films", label: m.discoverHero.films, href: withLocale("/films", lang) },
    { kind: "dev", label: m.nav.dev, href: withLocale("/dev", lang) },
  ];
  return (
    <section className="flex flex-col gap-6 rounded-[2.5rem] bg-[linear-gradient(180deg,var(--ocean-bg),var(--records-bg)_45%,var(--games-bg)_75%,transparent)] pt-6 md:pt-10">
      <div className="mx-auto flex max-w-2xl flex-col items-center gap-4 px-4 text-center">
        <h1 className="title-pop text-5xl md:text-8xl">{t.title}</h1>
        <p className="text-base text-muted-foreground md:text-lg">{t.lead}</p>
        <div className="flex flex-wrap justify-center gap-3">
          <Button asChild size="lg">
            <Link href={withLocale("/download", lang)}>
              <Download aria-hidden="true" />
              {t.ctaDownload}
            </Link>
          </Button>
          <Button asChild size="lg" variant="outline">
            <Link href={withLocale("/login", lang)}>{t.ctaJoin}</Link>
          </Button>
        </div>
      </div>
      <IslandCity islands={islands} label={t.cityLabel} />
    </section>
  );
}
