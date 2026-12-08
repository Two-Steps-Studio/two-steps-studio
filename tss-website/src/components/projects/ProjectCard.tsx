import Link from "next/link";
import { StatusBadge } from "@/components/ui/status-badge";
import { withLocale, type Locale } from "@/lib/i18n";
import { localizeProject, projectPath, type Project } from "@/lib/projects";
import { messages } from "@/locales";
import { cn } from "@/lib/utils";
import { ISLAND_THEME, islandArt } from "./island-theme";

/** `showIsland` names the island on mixed lists (Discover), where the
 *  colour alone would not say which one a project lives on. */
export function ProjectCard({ project, lang, showIsland = false }: { project: Project; lang: Locale; showIsland?: boolean }) {
  const m = messages[lang];
  const text = localizeProject(project, lang);
  const theme = ISLAND_THEME[project.island];
  return (
    <Link
      href={withLocale(projectPath(project), lang)}
      className={cn(
        "group glass flex flex-col overflow-hidden rounded-[var(--radius-card)] transition-colors focus-visible:outline-none focus-visible:ring-2",
        theme.ring
      )}
    >
      <div className={cn("relative aspect-[16/9] overflow-hidden", theme.bg)}>
        {/* Covers come from admins and creators on any https host, so a
            plain img: next/image would need every host allow-listed. */}
        {project.cover_url ? (
          <img src={project.cover_url} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <img
            src={islandArt(project.island)}
            alt=""
            loading="lazy"
            className="h-full w-full object-contain p-4 opacity-70 transition-transform duration-300 group-hover:scale-105"
          />
        )}
      </div>
      <div className="flex flex-1 flex-col gap-2 p-5">
        <div className="flex flex-wrap items-center gap-2">
          {showIsland && (
            <span className={cn("rounded-full px-2.5 py-0.5 text-xs font-semibold", theme.bg, theme.ink)}>
              {m.islandPage[project.island].title}
            </span>
          )}
          <StatusBadge status={project.status} label={m.projectStatus[project.status]} />
          <span className="text-xs font-medium text-muted-foreground">
            {m.projectPage.relation[project.relation]}
          </span>
        </div>
        <h3 className={cn("text-xl leading-tight transition-colors", theme.hoverInk)}>
          {text.title}
        </h3>
        {text.summary && <p className="line-clamp-3 text-sm text-muted-foreground">{text.summary}</p>}
      </div>
    </Link>
  );
}
