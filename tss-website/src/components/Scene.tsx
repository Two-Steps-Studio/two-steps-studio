import { artSrc, type SceneName } from "@/lib/art";
import { cn } from "@/lib/utils";

/** A page's own small island. Decorative: the title next to it says the same. */
export function Scene({ name, className }: { name: SceneName; className?: string }) {
  return <img src={artSrc(`scene-${name}`)} alt="" width={800} height={600} className={cn("art-outline scene-float pointer-events-none h-auto select-none", className)} />;
}
