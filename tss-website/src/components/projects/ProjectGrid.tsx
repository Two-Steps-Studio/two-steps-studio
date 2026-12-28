import type { Locale } from "@/lib/i18n";
import type { Project } from "@/lib/projects";
import { ProjectCard } from "./ProjectCard";

/** Projects with the first one big: it takes two columns and two rows, so three
 *  projects fill the block without a hole. Two stand side by side as equals and a
 *  project alone takes the whole width. */
export function ProjectGrid({ projects, lang, showIsland }: { projects: Project[]; lang: Locale; showIsland?: boolean }) {
  if (projects.length === 1) return <ProjectCard project={projects[0]} lang={lang} showIsland={showIsland} lead wide />;
  if (projects.length === 2) {
    return (
      <div className="grid gap-5 sm:grid-cols-2">
        {projects.map((p) => <ProjectCard key={p.id} project={p} lang={lang} showIsland={showIsland} lead />)}
      </div>
    );
  }
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {projects.map((p, i) => (
        <ProjectCard
          key={p.id}
          project={p}
          lang={lang}
          showIsland={showIsland}
          lead={i === 0}
          tall={i === 0}
          className={i === 0 ? "sm:col-span-2 lg:row-span-2" : undefined}
        />
      ))}
    </div>
  );
}
