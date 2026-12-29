import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import type { SceneName } from "@/lib/art";
import { MiniSprite } from "@/components/doodles/Doodles";
import { Scene } from "@/components/Scene";

/** The top of a page that is not on an island: title, one line about it, and
 *  the page's own small island, or a sprite standing on the ground line. */
export function PageHeader({ title, lead, sprite = "studio", scene, className }: {
  title: ReactNode;
  lead?: ReactNode;
  sprite?: "plain" | "games" | "records" | "dev" | "studio" | "films";
  scene?: SceneName;
  className?: string;
}) {
  if (scene) {
    return (
      <header className={cn("flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between sm:gap-6", className)}>
        <div className="flex min-w-0 flex-col gap-3 max-sm:pt-4">
          <h1 className="headline break-words text-4xl sm:text-5xl xl:text-6xl">{title}</h1>
          {lead && <p className="max-w-2xl text-pretty text-base text-muted-foreground md:text-lg">{lead}</p>}
        </div>
        <Scene name={scene} eager className="w-60 shrink-0 self-center sm:w-64 md:w-80" />
      </header>
    );
  }
  return (
    <header className={cn("flex items-end justify-between gap-4 border-b-2 border-[var(--text)] pt-4 md:pt-8", className)}>
      <div className="flex min-w-0 flex-col gap-3 pb-6">
        <h1 className="headline break-words text-4xl sm:text-5xl md:text-7xl">{title}</h1>
        {lead && <p className="max-w-2xl text-pretty text-base text-muted-foreground md:text-lg">{lead}</p>}
      </div>
      <MiniSprite look={sprite} className="-mb-2 size-20 shrink-0 max-sm:hidden md:size-28" />
    </header>
  );
}
