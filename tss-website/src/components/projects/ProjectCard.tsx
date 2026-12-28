import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { withLocale, type Locale } from "@/lib/i18n";
import { localizeProject, projectPath, type Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ISLAND_THEME } from "./island-theme";
import { ProjectCover } from "./ProjectCover";

/** `showIsland` names the island on mixed lists (Discover), where the
 *  colour alone would not say which one a project lives on. `lead` is the
 *  one big card that opens a list. */
export function ProjectCard({ project, lang, showIsland = false, lead = false, wide = false, tall = false, className }: {
  project: Project;
  lang: Locale;
  showIsland?: boolean;
  lead?: boolean;
  /** The picture beside the text, for a card as wide as the page. */
  wide?: boolean;
  /** The picture fills the height left by the text, for a card over two rows. */
  tall?: boolean;
  className?: string;
}) {
  const m = messages[lang];
  const text = localizeProject(project, lang);
  const theme = ISLAND_THEME[project.island];
  return (
    <Link
      href={withLocale(projectPath(project), lang)}
      className={cn(
        "group glass flex flex-col overflow-hidden rounded-[var(--radius-card)] transition-colors focus-visible:outline-none focus-visible:ring-2",
        wide && "md:flex-row",
        theme.ring,
        className
      )}
    >
      <div className={cn("overflow-hidden", wide ? "aspect-[16/9] md:w-3/5" : tall ? "aspect-[16/9] lg:aspect-auto lg:min-h-80 lg:flex-1" : "aspect-[16/9]")}>
        <ProjectCover project={project} className="transition-transform duration-500 ease-out group-hover:scale-[1.03]" />
      </div>
      <div className={cn("flex flex-col gap-2 p-5", lead && "md:p-7", !tall && "flex-1", wide && "md:w-2/5 md:justify-center md:p-10")}>
        <h3 className={cn("transition-colors", lead ? "font-display text-3xl font-normal leading-none md:text-4xl" : "text-xl leading-tight", theme.hoverInk)}>
          {text.title}
        </h3>
        {text.summary && <p className={cn("line-clamp-3 text-muted-foreground", lead ? "max-w-xl" : "text-sm")}>{text.summary}</p>}
        <div className={cn("flex flex-wrap items-center gap-x-3 gap-y-1 pt-2", !wide && "mt-auto")}>
          <StatusBadge status={project.status} label={m.projectStatus[project.status]} />
          {showIsland && <span className={cn("text-xs font-semibold", theme.ink)}>{m.islandPage[project.island].title}</span>}
          <span className="text-xs font-medium text-muted-foreground">
            {m.projectPage.relation[project.relation]}
          </span>
        </div>
      </div>
    </Link>
  );
}
