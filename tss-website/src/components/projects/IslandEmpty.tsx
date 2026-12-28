import { cn } from "@/lib/utils";
import type { Island } from "@/lib/projects";
import { artSrc } from "@/lib/art";
import { MiniSprite } from "@/components/doodles/Doodles";
import { FACE } from "@/components/world/WalkerArt";
import { ISLAND_THEME } from "./island-theme";

// "Nothing here yet" in an island's colour, with that island's own sprite
// waiting in the corner, or with one of the painted pictures.
export function IslandEmpty({ island, title, hint, art, children }: { island: Island; title: string; hint?: string; art?: "empty-no-results" | "empty-nothing-here"; children?: React.ReactNode }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-card)] px-6 pb-36 pt-8 md:flex md:min-h-44 md:items-center md:px-10 md:py-10", ISLAND_THEME[island].bg)}>
      <div className="flex max-w-md flex-col items-start gap-4">
        <p className="text-balance text-2xl font-bold leading-tight">{title}</p>
        {hint && <p className="text-[var(--text-muted)]">{hint}</p>}
        {children}
      </div>
      {art ? (
        <img src={artSrc(art)} alt="" width={800} height={600} className="art-outline pointer-events-none absolute bottom-0 right-0 h-36 w-auto md:right-6 md:h-44" />
      ) : (
        <MiniSprite look={island} face={FACE.surprised} className="absolute -bottom-2 right-6 size-28 md:right-16 md:size-36" />
      )}
    </div>
  );
}
