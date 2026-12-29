import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

/** A section heading: the title, a line under it, and a link on the right. */
export function SectionTitle({ children, subtitle, id, action, className }: {
  children: ReactNode;
  subtitle?: ReactNode;
  id?: string;
  action?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("flex flex-col gap-4 md:flex-row md:items-end md:justify-between", className)}>
      <div className="flex flex-col gap-3">
        <h2 id={id} className="scroll-mt-28 headline break-words text-3xl sm:text-4xl md:text-5xl">{children}</h2>
        {subtitle && <p className="max-w-xl text-lg text-[var(--text-muted)]">{subtitle}</p>}
      </div>
      {action}
    </div>
  );
}
