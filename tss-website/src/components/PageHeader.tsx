import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MiniSprite } from "@/components/doodles/Doodles";

/** The top of a page that is not on an island: title, one line about it, and a
 *  sprite standing on the ground line under both. */
export function PageHeader({ title, lead, sprite = "studio", className }: {
  title: ReactNode;
  lead?: ReactNode;
  sprite?: "plain" | "games" | "records" | "dev" | "studio" | "films";
  className?: string;
}) {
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
