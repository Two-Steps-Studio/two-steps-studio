import { cn } from "@/lib/utils";
import type { Island } from "@/lib/projects";
import { MiniSprite } from "@/components/doodles/Doodles";
import { FACE } from "@/components/world/WalkerArt";
import { ISLAND_THEME } from "./island-theme";

// "Nothing here yet" in an island's colour, with that island's own sprite
// waiting in the corner.
export function IslandEmpty({ island, title, hint, children }: { island: Island; title: string; hint?: string; children?: React.ReactNode }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-card)] px-6 pb-36 pt-8 md:flex md:min-h-44 md:items-center md:px-10 md:py-10", ISLAND_THEME[island].bg)}>
      <div className="flex max-w-md flex-col items-start gap-4">
        <p className="text-balance text-2xl font-bold leading-tight">{title}</p>
        {hint && <p className="text-[var(--text-muted)]">{hint}</p>}
        {children}
      </div>
      <MiniSprite look={island} face={FACE.surprised} className="absolute -bottom-2 right-6 size-28 md:right-16 md:size-36" />
    </div>
  );
}
