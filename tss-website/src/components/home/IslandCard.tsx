import Link from "@/components/locale-link";
import { ArrowRight } from "lucide-react";
import type { Island } from "@/lib/projects";
import { ISLAND_THEME, islandArt } from "@/components/projects/island-theme";
import { Tape } from "@/components/doodles/Doodles";
import { cn } from "@/lib/utils";

// A department card on Discover: the island's own line art on its tinted
// paper, taped to the page. The whole card is the link.
export function IslandCard({
  island,
  title,
  desc,
  stat,
  cta,
  href,
  big = false,
  tilt = 0,
}: {
  island: Island;
  title: string;
  desc: string;
  stat: string;
  cta: string;
  href: string;
  big?: boolean;
  tilt?: -1 | 0 | 1;
}) {
  const theme = ISLAND_THEME[island];
  return (
    <Link
      href={href}
      className={cn(
        "group relative flex overflow-hidden rounded-[2rem] border-2 border-[var(--text)] p-7 transition-transform duration-300 hover:-translate-y-1 focus-visible:outline-none focus-visible:ring-4 md:p-10",
        big ? "min-h-[26rem] flex-col justify-end md:flex-row md:items-end" : "min-h-[22rem] flex-col justify-end",
        tilt === -1 && "md:-rotate-[0.6deg]",
        tilt === 1 && "md:rotate-[0.6deg]",
        theme.bg,
        theme.ring,
      )}
    >
      <Tape className={cn("absolute -top-1 left-8 h-7 w-24 -rotate-3", theme.ink)} />
      <img
        src={islandArt(island)}
        alt=""
        aria-hidden="true"
        className={cn(
          "pointer-events-none absolute transition-transform duration-500 group-hover:-translate-y-2 group-hover:rotate-1",
          big ? "-right-6 -top-10 w-[62%] md:-right-4 md:-top-16 md:w-[50%]" : "-right-8 -top-10 w-[64%]",
        )}
      />
      <div className={cn("relative z-10 flex flex-col gap-3", big ? "max-w-md" : "max-w-xs")}>
        <span className={cn("self-start rounded-full border-2 border-current bg-[var(--card-bg)] px-3 py-1 text-xs font-bold uppercase tracking-widest", theme.ink)}>
          {stat}
        </span>
        <h2 className={cn(big ? "text-6xl md:text-8xl" : "text-5xl", theme.ink)}>{title}</h2>
        <p className="text-lg text-[var(--text)]">{desc}</p>
        <span className={cn("mt-2 inline-flex items-center gap-2 font-bold", theme.ink)}>
          {cta}
          <ArrowRight size={18} className="transition-transform group-hover:translate-x-1" />
        </span>
      </div>
    </Link>
  );
}
