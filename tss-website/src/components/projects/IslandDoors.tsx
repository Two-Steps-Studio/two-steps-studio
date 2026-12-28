import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { withLocale, type Locale } from "@/lib/i18n";
import { ISLAND_SECTIONS, type Island } from "@/lib/navigation";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ISLAND_THEME } from "./island-theme";

/** The way into an island's pages: one big link each. */
export function IslandDoors({ island, lang }: { island: Island; lang: Locale }) {
  const m = messages[lang];
  const sections = ISLAND_SECTIONS[island];
  if (sections.length === 0) return null;
  const theme = ISLAND_THEME[island];

  return (
    <nav aria-label={m.islandPage.sections}>
      <ul className={cn("grid gap-x-10 md:grid-cols-2", sections.length === 3 && "lg:grid-cols-3")}>
        {sections.map((section) => (
          <li key={section.href} className="border-t-2 border-[var(--text)]">
            <Link
              href={withLocale(section.href, lang)}
              className={cn(
                "group flex items-center justify-between gap-6 px-2 py-5 transition-colors md:px-4 md:py-6",
                "focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--text)]",
                theme.doorHover
              )}
            >
              <span className="font-display text-3xl leading-none md:text-4xl">{section.label(m)}</span>
              <ArrowRight aria-hidden="true" className="size-7 shrink-0 transition-transform group-hover:translate-x-1" />
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
