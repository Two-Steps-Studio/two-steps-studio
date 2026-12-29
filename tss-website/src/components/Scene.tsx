import { artSrc, type SceneName } from "@/lib/art";
import { cn } from "@/lib/utils";

/** A page's own small island. Decorative: the title next to it says the same.
 *  `eager` for one at the top of the page; the others load when scrolled near. */
export function Scene({ name, eager, className }: { name: SceneName; eager?: boolean; className?: string }) {
  return <img src={artSrc(`scene-${name}`)} alt="" loading={eager ? "eager" : "lazy"} width={800} height={600} className={cn("art-outline scene-float pointer-events-none h-auto select-none", className)} />;
}
