import Link from "next/link";
import { withLocale, type Locale } from "@/lib/i18n";
import type { Island, Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ProjectCard } from "./ProjectCard";
import { artSrc } from "@/lib/art";
import { SectionTitle } from "@/components/doodles/SectionTitle";
import { ISLAND_THEME, islandArt } from "./island-theme";

type M = (typeof messages)[Locale];

// Island sections that already exist as their own pages. They stay
// reachable from the island until each one is rebuilt.
const SECTIONS: Record<Island, { href: string; label: (m: M) => string }[]> = {
  studio: [],
  games: [
    { href: "/games/library", label: (m) => m.gamesPage.navLibrary },
    { href: "/games/about", label: (m) => m.gamesShopPage.navAbout },
  ],
  records: [
    { href: "/records/music", label: (m) => m.recordsPage.navMusic },
    { href: "/records/podcasts", label: (m) => m.recordsPage.navPodcasts },
    { href: "/records/beats", label: (m) => m.recordsPage.navBeats },
  ],
  films: [],
  dev: [
    { href: "/dev/tools", label: (m) => m.devPage.navTools },
    { href: "/dev/services", label: (m) => m.devPage.navServices },
    { href: "/dev/recruitment", label: (m) => m.devPage.navRecruitment },
    { href: "/dev/about", label: (m) => m.devPage.navAbout },
  ],
};

export function IslandPage({ island, lang, projects }: { island: Island; lang: Locale; projects: Project[] }) {
  const m = messages[lang];
  const copy = m.islandPage[island];
  const theme = ISLAND_THEME[island];
  const sections = SECTIONS[island];

  return (
    <div className={cn("flex flex-col gap-10 md:gap-14", theme.accent)}>
      <section
        className={cn(
          "grid items-center gap-6 overflow-hidden rounded-[var(--radius-card)] px-6 pt-8 md:grid-cols-[1fr_1.1fr] md:px-10 md:py-6",
          theme.bg
        )}
      >
        <div className="flex flex-col gap-4">
          <h1 className="title-pop text-5xl tracking-tight md:text-7xl">{copy.title}</h1>
          <p className="max-w-md text-base text-[var(--text)] md:text-lg">{copy.lead}</p>
          {sections.length > 0 && (
            <nav aria-label={m.islandPage.sections} className="flex flex-wrap gap-2 pt-2">
              {sections.map((s) => (
                <Link
                  key={s.href}
                  href={withLocale(s.href, lang)}
                  className="inline-flex items-center rounded-full border-2 border-[var(--text)] bg-[var(--card-bg)] px-4 py-2 text-sm font-semibold shadow-[3px_3px_0_var(--accent)] transition-transform hover:-translate-y-0.5"
                >
                  {s.label(m)}
                </Link>
              ))}
            </nav>
          )}
        </div>
        {/* Decorative: the island's line art. */}
        <img
          src={islandArt(island)}
          alt=""
          aria-hidden="true"
          className="mx-auto -mb-4 h-60 w-auto md:mb-0 md:h-auto md:max-h-[30rem] md:w-full"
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
          <div className={cn("flex flex-col items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-[var(--accent)] px-6 py-10 text-center", theme.bg)}>
            <img src={artSrc("empty-nothing-here")} alt="" aria-hidden="true" className="h-40 w-auto" />
            <p className="text-lg font-semibold">{m.islandPage.empty}</p>
            <p className="text-sm text-muted-foreground">{m.islandPage.emptyHint}</p>
          </div>
        )}
      </section>
    </div>
  );
}
