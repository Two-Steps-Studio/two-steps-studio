import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { withLocale, type Locale } from "@/lib/i18n";
import { ISLAND_SECTIONS, type Island } from "@/lib/navigation";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ISLAND_THEME } from "./island-theme";

/** The way into an island's pages: one wide row each, with what is inside. */
export function IslandDoors({ island, lang }: { island: Island; lang: Locale }) {
  const m = messages[lang];
  const sections = ISLAND_SECTIONS[island];
  if (sections.length === 0) return null;
  const leads: Record<string, string> = m.islandPage.sectionLeads;
  const theme = ISLAND_THEME[island];

  return (
    <nav aria-label={m.islandPage.sections}>
      <ul className="border-t-2 border-[var(--text)]">
        {sections.map((section) => (
          <li key={section.href} className="border-b-2 border-[var(--text)]">
            <Link
              href={withLocale(section.href, lang)}
              className={cn(
                "group grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-1 px-2 py-5 transition-colors md:grid-cols-[minmax(0,2fr)_minmax(0,3fr)_auto] md:px-4 md:py-6",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text)]",
                theme.doorHover
              )}
            >
              <span className="font-display text-3xl leading-none md:text-4xl">{section.label(m)}</span>
              <span className="col-start-1 text-muted-foreground transition-colors group-hover:text-inherit md:col-start-2">{leads[section.href]}</span>
              <ArrowRight aria-hidden="true" className="col-start-2 row-start-1 size-7 transition-transform group-hover:translate-x-1 md:col-start-3" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
