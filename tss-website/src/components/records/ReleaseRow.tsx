import type { ReactNode } from "react";
import Link from "@/components/locale-link";
import { MiniSprite } from "@/components/doodles/Doodles";

/** One release (a track or an episode) as a line of a list: its cover, or the
 *  Records sprite when it has none, then the title and the facts about it. */
export function ReleaseRow({ href, cover, title, subtitle, description, facts, children }: {
  href: string;
  cover?: string | null;
  title: string;
  subtitle?: string;
  description?: string | null;
  facts: ReactNode[];
  /** Buttons at the end of the line; they stay above the row's link. */
  children?: ReactNode;
}) {
  return (
    <li className="group relative flex items-center gap-4 border-b border-[var(--border-color)] py-4 md:gap-6 md:py-5">
      <div className="size-20 shrink-0 overflow-hidden rounded-xl bg-records-art md:size-24">
        {cover ? (
          <img src={cover} alt="" loading="lazy" className="h-full w-full object-cover" />
        ) : (
          <MiniSprite look="records" className="h-full w-full scale-90" />
        )}
      </div>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <h2 className="text-lg leading-tight md:text-2xl">
          <Link href={href} className="after:absolute after:inset-0 group-hover:text-records-ink focus-visible:outline-none focus-visible:after:rounded-xl focus-visible:after:outline-2 focus-visible:after:outline-records-ink">
            {title}
          </Link>
        </h2>
        {subtitle && <p className="text-muted-foreground">{subtitle}</p>}
        {description && <p className="line-clamp-2 max-w-2xl text-sm text-muted-foreground">{description}</p>}
        <p className="flex flex-wrap gap-x-4 text-sm tabular-nums text-muted-foreground md:hidden">{facts.map((f, i) => <span key={i}>{f}</span>)}</p>
      </div>
      <div className="flex shrink-0 gap-8 text-sm tabular-nums text-muted-foreground max-md:hidden">{facts.map((f, i) => <span key={i}>{f}</span>)}</div>
      {children && <div className="relative z-10 shrink-0">{children}</div>}
    </li>
  );
}
