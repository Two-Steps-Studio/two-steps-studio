import { IslandCity, type CityIsland } from "@/components/world/IslandCity";
import { withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

// Discover's opening: the island city, big and scrollable sideways.
// Server-rendered - the city animates with SVG alone.
export function DiscoverHero({ lang }: { lang: Locale }) {
  const m = messages[lang];
  const t = m.discoverHero;
  const islands: CityIsland[] = [
    { kind: "studio", label: m.nav.studio },
    { kind: "games", label: m.nav.games, href: withLocale("/games", lang) },
    { kind: "records", label: m.nav.records, href: withLocale("/records", lang) },
    { kind: "dev", label: m.nav.dev, href: withLocale("/dev", lang) },
  ];
  return (
    <section className="flex flex-col pt-2">
      <h1 className="sr-only">{t.title}</h1>
      <IslandCity islands={islands} label={t.cityLabel} />
    </section>
  );
}
