import { ChevronLeft } from "lucide-react";
import Link from "@/components/locale-link";
import { cn } from "@/lib/utils";
import type { Island } from "@/lib/projects";
import { ISLAND_THEME, islandArt } from "./island-theme";

// Header of a page that belongs to an island (Records -> Muzyka, Dev ->
// Narzędzia...): the island's colour and line art, and the way back to it.
// Replaces the old full-width photo heroes.
export function SectionHero({ island, islandName, title, lead, className }: {
  island: Island;
  islandName: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  className?: string;
}) {
  const theme = ISLAND_THEME[island];
  return (
    <section className={cn("relative overflow-hidden rounded-[var(--radius-card)] px-6 py-8 md:px-10 md:py-10", theme.poster, theme.accent, className)}>
      <div className="relative z-10 flex max-w-2xl flex-col gap-3">
        <Link href={`/${island}`} className="inline-flex w-fit items-center gap-1 text-sm font-semibold hover:underline">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {islandName}
        </Link>
        <h1 className="headline break-words text-4xl sm:text-5xl md:text-7xl">{title}</h1>
        {lead && <p className="max-w-xl text-base font-medium md:text-lg">{lead}</p>}
      </div>
      {/* Decorative: the island's line art, peeking in from the side. */}
      <img
        src={islandArt(island)}
        alt=""
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-28 right-2 hidden h-[22rem] w-auto lg:block"
      />
    </section>
  );
}
