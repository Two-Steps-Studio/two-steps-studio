import { cn } from "@/lib/utils";
import type { Island } from "@/lib/projects";
import { artSrc, type SceneName } from "@/lib/art";
import { Scene } from "@/components/Scene";
import { MiniSprite } from "@/components/doodles/Doodles";
import { FACE } from "@/components/world/WalkerArt";
import { ISLAND_THEME } from "./island-theme";

// "Nothing here yet" in an island's colour, with that island's own sprite
// waiting in the corner, with one of
// the painted pictures, or with a scene of its own.
export function IslandEmpty({ island, title, hint, art, scene, children }: { island: Island; title: string; hint?: string; art?: "empty-no-results" | "empty-nothing-here"; scene?: SceneName; children?: React.ReactNode }) {
  return (
    <div className={cn("relative overflow-hidden rounded-[var(--radius-card)] px-6 pb-36 pt-8 md:flex md:min-h-44 md:items-center md:px-10 md:py-10", ISLAND_THEME[island].bg, scene && "pb-48 md:min-h-72")}>
      <div className="flex max-w-md flex-col items-start gap-4">
        <p className="text-balance text-2xl font-bold leading-tight">{title}</p>
        {hint && <p className="text-[var(--text-muted)]">{hint}</p>}
        {children}
      </div>
      {scene ? (
        <Scene name={scene} className="absolute bottom-3 right-4 w-56 md:right-10 md:w-80" />
      ) : art ? (
        <img src={artSrc(art)} alt="" loading="lazy" width={800} height={600} className="art-outline pointer-events-none absolute bottom-0 right-0 h-36 w-auto md:right-6 md:h-44" />
      ) : (
        <MiniSprite look={island} face={FACE.surprised} className="absolute -bottom-2 right-6 size-28 md:right-16 md:size-36" />
      )}
    </div>
  );
}
