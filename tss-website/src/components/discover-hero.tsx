import Link from "next/link";
import { Suspense } from "react";
import { Download } from "lucide-react";
import { Button } from "@/components/ui/button";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { IslandHighlight } from "@/components/discover/IslandHighlight";
import { JoinButton } from "@/components/discover/JoinButton";
import { IslandCity } from "@/components/world/IslandCity";
import { IslandDirectory } from "@/components/world/IslandDirectory";
import { withLocale, type Locale } from "@/lib/i18n";
import { messages } from "@/locales";

const ISLANDS = ["studio", "games", "records", "films", "dev"] as const;

// Discover's opening: the studio's name across the page, one line about it,
// then the island city with the list of departments beside it.
export function DiscoverHero({ lang }: { lang: Locale }) {
  const m = messages[lang];
  const t = m.discoverHero;
  const islands = ISLANDS.map((kind) => ({
    kind,
    label: m.islandPage[kind].title,
    href: withLocale(`/${kind}`, lang),
    poster: ISLAND_THEME[kind].poster,
  }));
  const directory = islands.map((s) => ({
    ...s,
    highlight: <Suspense fallback={null}><IslandHighlight island={s.kind} lang={lang} /></Suspense>,
  }));
  return (
    <section className="@container flex flex-col gap-8 pt-4 md:gap-10 md:pt-6">
      <h1 className="text-[21cqw] leading-[0.86] md:whitespace-nowrap md:text-[10.4cqw]">{t.title}</h1>
      <div className="flex flex-col gap-6 md:flex-row md:items-end md:justify-between md:gap-12">
        <p className="max-w-[34rem] text-pretty text-lg font-medium leading-snug md:text-2xl">{t.lead}</p>
        <div className="flex shrink-0 flex-wrap gap-3">
          <Button asChild size="lg" className="in-data-[desktop=tauri]:hidden pointer-coarse:hidden">
            <Link href={withLocale("/download", lang)}>
              <Download aria-hidden="true" />
              {t.ctaDownload}
            </Link>
          </Button>
          <JoinButton />
        </div>
      </div>
      <IslandDirectory islands={directory} label={t.directoryLabel}>
        <IslandCity islands={islands} label={t.cityLabel} />
      </IslandDirectory>
    </section>
  );
}
