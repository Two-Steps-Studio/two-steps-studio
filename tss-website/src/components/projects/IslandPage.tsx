import Link from "@/components/locale-link";
import type { Locale } from "@/lib/i18n";
import type { Island, Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { ISLAND_THEME, islandArt } from "./island-theme";
import { IslandDoors } from "./IslandDoors";
import { IslandEmpty } from "./IslandEmpty";
import { ProjectGrid } from "./ProjectGrid";

// An island opens like a poster: its name across a flat field of its colour,
// with the island itself standing in front and hanging over the edge.
export function IslandPage({ island, lang, projects }: { island: Island; lang: Locale; projects: Project[] }) {
  const m = messages[lang];
  const copy = m.islandPage[island];
  const theme = ISLAND_THEME[island];

  return (
    <div className={cn("flex flex-col gap-14 md:gap-20", theme.accent)}>
      <section className="@container relative">
        <div className={cn("h-[108cqw] rounded-[1.75rem] px-[5cqw] pt-[7cqw] md:h-[33cqw] md:px-[4cqw] md:pt-[5cqw]", theme.poster)}>
          <h1 className="text-[19.5cqw] leading-[0.9] md:text-[13.5cqw]">{copy.title}</h1>
        </div>
        {/* Decorative: the island's art. */}
        <img
          src={islandArt(island)}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute left-1/2 top-[20cqw] w-[84cqw] max-w-none -translate-x-1/2 md:left-auto md:right-0 md:top-[2cqw] md:w-[35cqw] md:translate-x-0"
        />
        <p className="mt-6 max-w-[34rem] text-pretty text-xl font-medium leading-snug md:mt-8 md:w-[52cqw] md:text-2xl">{copy.lead}</p>
      </section>

      <IslandDoors island={island} lang={lang} />

      {/* The studio island is about how the work gets done. */}
      {island === "studio" && (
        <section aria-labelledby="island-process" className="flex flex-col gap-8">
          <SectionTitle id="island-process">{m.islandPage.processTitle}</SectionTitle>
          <ol className="grid gap-x-8 gap-y-10 md:grid-cols-3">
            {m.islandPage.process.map((step) => (
              <li key={step.title} className="flex flex-col gap-3 border-t-4 border-ocean-art pt-5">
                <h3 className="font-display text-3xl font-normal">{step.title}</h3>
                <p className="text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      <section aria-labelledby="island-projects" className="flex flex-col gap-8">
        <SectionTitle id="island-projects">{m.islandPage.projects}</SectionTitle>
        {projects.length > 0 ? (
          <ProjectGrid projects={projects} lang={lang} />
        ) : (
          <IslandEmpty island={island} title={m.islandPage.empty}>
            <Link href="/collaborate" className={cn("font-semibold underline underline-offset-4", theme.ink)}>
              {m.islandPage.emptyCta}
            </Link>
          </IslandEmpty>
        )}
      </section>
    </div>
  );
}
