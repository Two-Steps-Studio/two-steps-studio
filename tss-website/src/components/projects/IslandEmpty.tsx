import { artSrc } from "@/lib/art";
import { cn } from "@/lib/utils";
import type { Island } from "@/lib/projects";
import { ISLAND_THEME } from "./island-theme";

// "Nothing here yet" in an island's colour, with the waiting sprite.
export function IslandEmpty({ island, title, hint, children }: { island: Island; title: string; hint?: string; children?: React.ReactNode }) {
  const theme = ISLAND_THEME[island];
  return (
    <div className={cn("flex flex-col items-center gap-3 rounded-[var(--radius-card)] border-2 border-dashed border-[var(--accent)] px-6 py-10 text-center", theme.bg, theme.accent)}>
      <img src={artSrc("empty-nothing-here")} alt="" aria-hidden="true" className="h-40 w-auto" />
      <p className="text-lg font-semibold">{title}</p>
      {hint && <p className="text-sm text-[var(--text-muted)]">{hint}</p>}
      {children}
    </div>
  );
}
