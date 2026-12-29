import Image from "next/image";
import Link from "next/link";
import type { ReactNode } from "react";
import { ISLAND_THEME } from "@/components/projects/island-theme";
import { ProjectCover } from "@/components/projects/ProjectCover";
import { Scene } from "@/components/Scene";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { withLocale, type Locale } from "@/lib/i18n";
import { PLUGIN_INFO } from "@/lib/plugin-info";
import { localizeProject, projectPath, type Island } from "@/lib/projects";
import { listRecentProjects } from "@/lib/projects-data";
import { cn } from "@/lib/utils";

/** The newest thing on one island, shown under the list of islands while the
 *  map passes it. Records leads with a plugin: those are finished products,
 *  but not projects in the database. An island with nothing yet shows its drawing. */
export async function IslandHighlight({ island, lang }: { island: Island; lang: Locale }) {
  if (island === "records") {
    const plugin = (await getAudioPlugins().catch(() => null))?.find((p) => PLUGIN_INFO[p.slug]);
    const info = plugin && PLUGIN_INFO[plugin.slug];
    if (info) {
      return (
        <Card island={island} href={withLocale(`/records/plugins/${plugin.slug}`, lang)} title={plugin.name}>
          <Image src={info.image} width={info.width} height={info.height} sizes="22rem" alt="" className="size-full object-cover object-top" />
        </Card>
      );
    }
  }
  // The same list and limit as DiscoverFeed, so both read one cached answer.
  const project = (await listRecentProjects(6)).find((p) => p.island === island);
  if (project) {
    return (
      <Card island={island} href={withLocale(projectPath(project), lang)} title={localizeProject(project, lang).title}>
        <ProjectCover project={project} />
      </Card>
    );
  }
  return <Scene name={island === "films" ? "cinema" : "build"} className="mx-auto w-64" />;
}

function Card({ island, href, title, children }: { island: Island; href: string; title: string; children: ReactNode }) {
  const theme = ISLAND_THEME[island];
  return (
    <Link href={href} className={cn("group glass block overflow-hidden rounded-[var(--radius-card)] focus-visible:outline-none focus-visible:ring-2", theme.ring)}>
      <div className="aspect-[3/2] overflow-hidden">{children}</div>
      <p className={cn("truncate px-5 py-3.5 font-display text-2xl leading-none transition-colors", theme.hoverInk)}>{title}</p>
    </Link>
  );
}
