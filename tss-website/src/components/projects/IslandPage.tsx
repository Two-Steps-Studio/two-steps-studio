import type { Locale } from "@/lib/i18n";
import type { Island, Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ProjectCard } from "./ProjectCard";
import { artSrc } from "@/lib/art";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { ISLAND_THEME, islandArt } from "./island-theme";
import { IslandEmpty } from "./IslandEmpty";
import { IslandSubnav } from "./IslandSubnav";

export function IslandPage({ island, lang, projects }: { island: Island; lang: Locale; projects: Project[] }) {
  const m = messages[lang];
  const copy = m.islandPage[island];
  const theme = ISLAND_THEME[island];

  return (
    <div className={cn("flex flex-col gap-10 md:gap-14", theme.accent)}>
      <section
        className={cn(
          "grid items-center gap-6 overflow-hidden rounded-[var(--radius-card)] px-6 pt-8 md:grid-cols-[1fr_1.1fr] md:px-10 md:py-6",
          theme.bg
        )}
      >
        <div className="flex flex-col gap-4">
          <h1 className="title-pop break-words text-4xl sm:text-5xl tracking-tight md:text-7xl">{copy.title}</h1>
          <p className="max-w-md text-base text-[var(--text)] md:text-lg">{copy.lead}</p>
          <IslandSubnav island={island} className="pt-2" />
        </div>
        {/* Decorative: the island's line art. */}
        <img
          src={islandArt(island)}
          alt=""
          aria-hidden="true"
          className="mx-auto -mb-4 h-60 w-auto md:mb-0 md:h-auto md:max-h-[30rem] md:w-full md:object-contain"
        />
      </section>

      <section aria-labelledby="island-projects" className="flex flex-col gap-5">
        <SectionTitle id="island-projects" tone={theme.ink} accent={theme.accent} sprite={island} className="mb-2">
          {m.islandPage.projects}
        </SectionTitle>
        {projects.length > 0 ? (
          <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {projects.map((p) => (
              <ProjectCard key={p.id} project={p} lang={lang} />
            ))}
          </div>
        ) : (
          <IslandEmpty island={island} title={m.islandPage.empty} hint={m.islandPage.emptyHint} />
        )}
      </section>
    </div>
  );
}
