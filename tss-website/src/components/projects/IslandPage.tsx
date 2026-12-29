import Link from "@/components/locale-link";
import type { AudioPlugin } from "@/lib/audio-plugins";
import type { Locale } from "@/lib/i18n";
import type { Island, Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import type { SceneName } from "@/lib/art";
import { Scene } from "@/components/Scene";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { ISLAND_THEME, islandArt } from "./island-theme";
import { IslandDoors } from "./IslandDoors";
import { IslandEmpty } from "./IslandEmpty";
import { IslandPlugins } from "./IslandPlugins";
import { ProjectGrid } from "./ProjectGrid";

// The steps of the Studio island, in the order of islandPage.process.
const PROCESS_SCENES: SceneName[] = ["create", "build", "inspire"];

// An island opens like a poster: its name across a flat field of its colour,
// with the island itself standing in front and hanging over the edge.
export function IslandPage({ island, lang, projects, elsewhere = [], plugins = [] }: {
  island: Island;
  lang: Locale;
  projects: Project[];
  /** Projects of other islands, shown when this one has none. */
  elsewhere?: Project[];
  /** The Records island's audio plugins. */
  plugins?: AudioPlugin[];
}) {
  const m = messages[lang];
  const copy = m.islandPage[island];
  const theme = ISLAND_THEME[island];

  return (
    <div className={cn("flex flex-col gap-14 md:gap-20", theme.accent)}>
      <section className="@container relative">
        <div className={cn("rounded-[1.75rem] px-[5cqw] pb-[72cqw] pt-[7cqw] md:min-h-[29cqw] md:px-[4cqw] md:pb-[4cqw] md:pt-[4.5cqw]", theme.poster)}>
          <h1 className="text-[19.5cqw] leading-[0.9] md:text-[13.5cqw]">{copy.title}</h1>
        </div>
        {/* Decorative: the island's art. */}
        <img
          src={islandArt(island)}
          alt=""
          aria-hidden="true"
          fetchPriority="high"
          className="pointer-events-none absolute left-1/2 top-[20cqw] w-[66cqw] max-w-none -translate-x-1/2 md:left-auto md:right-0 md:top-[-1.5cqw] md:w-[33cqw] md:translate-x-0"
        />
      </section>

      <IslandDoors island={island} lang={lang} />

      {/* The studio island is about how the work gets done. */}
      {island === "studio" && (
        <section aria-labelledby="island-process" className="flex flex-col gap-8">
          <SectionTitle id="island-process">{m.islandPage.processTitle}</SectionTitle>
          <ol className="grid gap-x-8 gap-y-10 md:grid-cols-3">
            {m.islandPage.process.map((step, i) => (
              <li key={step.title} className="flex flex-col gap-3">
                <Scene name={PROCESS_SCENES[i]} className="mb-2 w-full max-w-80" />
                <h3 className="font-display text-3xl font-normal">{step.title}</h3>
                <p className="text-muted-foreground">{step.text}</p>
              </li>
            ))}
          </ol>
        </section>
      )}

      {plugins.length > 0 && <IslandPlugins plugins={plugins} lang={lang} />}

      {(projects.length > 0 || plugins.length === 0) && <section aria-labelledby="island-projects" className="flex flex-col gap-8">
        <SectionTitle id="island-projects">{m.islandPage.projects}</SectionTitle>
        {projects.length > 0 ? (
          <ProjectGrid projects={projects} lang={lang} />
        ) : elsewhere.length > 0 ? (
          <ProjectGrid projects={elsewhere} lang={lang} showIsland />
        ) : (
          <IslandEmpty island={island} title={m.islandPage.empty} scene={island === "films" ? "cinema" : undefined}>
            <Link href="/collaborate" className={cn("font-semibold underline underline-offset-4", theme.ink)}>
              {m.islandPage.emptyCta}
            </Link>
          </IslandEmpty>
        )}
      </section>}
    </div>
  );
}
