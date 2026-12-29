import { ChevronLeft } from "lucide-react";
import Link from "@/components/locale-link";
import { cn } from "@/lib/utils";
import type { SceneName } from "@/lib/art";
import { Scene } from "@/components/Scene";
import type { Island } from "@/lib/projects";
import { ISLAND_THEME } from "./island-theme";

// Header of a page that belongs to an island (Records -> Muzyka, Dev ->
// Narzędzia...): the island's colour, the way back to it, and
// a small island about this very page.
// Replaces the old full-width photo heroes.
export function SectionHero({ island, scene, islandName, title, lead, className }: {
  island: Island;
  scene: SceneName;
  islandName: string;
  title: React.ReactNode;
  lead?: React.ReactNode;
  className?: string;
}) {
  const theme = ISLAND_THEME[island];
  return (
    <section className={cn("relative overflow-hidden rounded-[var(--radius-card)] px-6 pb-4 pt-8 md:flex md:items-center md:justify-between md:gap-6 md:px-10 md:py-6", theme.poster, theme.accent, className)}>
      <div className="flex min-w-0 max-w-2xl flex-col gap-3">
        <Link href={`/${island}`} className="inline-flex w-fit items-center gap-1 text-sm font-semibold hover:underline">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" />
          {islandName}
        </Link>
        <h1 className="headline break-words text-4xl sm:text-5xl xl:text-7xl">{title}</h1>
        {lead && <p className="max-w-xl text-base font-medium md:text-lg">{lead}</p>}
      </div>
      <Scene name={scene} eager className="mx-auto w-60 shrink-0 md:mx-0 md:w-72 xl:w-96" />
    </section>
  );
}
