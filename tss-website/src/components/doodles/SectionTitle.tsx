import type { ReactNode } from "react";
import { cn } from "@/lib/utils";
import { MiniSprite, Sparkle, Swash } from "./Doodles";

// A section heading with a drawn underline and a small doodle beside it.
// `tone` is a text colour class (an island ink) for the underline; `accent`
// sets --accent (ISLAND_THEME[...].accent) for the title shadow and sparkle.
export function SectionTitle({
  children,
  subtitle,
  id,
  as: Tag = "h2",
  tone = "text-ocean-ink",
  accent,
  sprite,
  align = "left",
  action,
  className,
}: {
  children: ReactNode;
  subtitle?: ReactNode;
  id?: string;
  as?: "h1" | "h2";
  tone?: string;
  accent?: string;
  sprite?: "plain" | "games" | "records" | "dev" | "studio" | "films";
  align?: "left" | "center";
  action?: ReactNode;
  className?: string;
}) {
  const center = align === "center";
  return (
    <div className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", center && "items-center text-center md:flex-col md:items-center", className)}>
      <div className={cn("flex flex-col gap-2", center && "items-center")}>
        <div className={cn("relative inline-block max-w-full self-start pr-10", center && "self-center", accent)}>
          <Tag id={id} className={cn("title-pop break-words", Tag === "h1" ? "text-4xl sm:text-5xl md:text-7xl" : "text-3xl sm:text-4xl md:text-6xl")}>
            {children}
          </Tag>
          <Swash className={cn("absolute -bottom-3 left-0 h-4 w-full", tone)} />
          {sprite ? (
            <MiniSprite look={sprite} className="absolute -right-4 -top-6 h-14 w-14 rotate-6" />
          ) : (
            <Sparkle className="absolute -right-1 -top-4 h-9 w-9 text-[var(--accent,var(--color-ocean-art))]" />
          )}
        </div>
        {subtitle && <p className="mt-3 max-w-xl text-lg text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
