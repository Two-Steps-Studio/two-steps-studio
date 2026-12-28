import { useId, type ReactNode } from "react";
import { cn } from "@/lib/utils";

/** One group of account settings: what it is on the left, the controls on the
 *  right, a line above. Stacked, so short and long groups leave no holes. */
export function SettingsSection({ id, title, hint, children, className }: { id?: string; title: string; hint?: string; children: ReactNode; className?: string }) {
  const titleId = useId();
  return (
    <section
      id={id}
      aria-labelledby={titleId}
      className={cn("grid scroll-mt-24 gap-5 border-t-2 border-[var(--text)] py-8 md:grid-cols-[minmax(0,15rem)_minmax(0,1fr)] md:gap-12 md:py-10", className)}
    >
      <div className="flex flex-col gap-2">
        <h2 id={titleId} className="text-xl leading-tight">{title}</h2>
        {hint && <p className="text-sm text-muted-foreground">{hint}</p>}
      </div>
      <div className="min-w-0">{children}</div>
    </section>
  );
}

/** A line of a settings group: the label, and its switch or button. */
export function SettingsRow({ label, hint, children }: { label: ReactNode; hint?: ReactNode; children: ReactNode }) {
  return (
    <div className="flex items-center justify-between gap-6 border-b border-[var(--border-color)] py-4 first:pt-0 last:border-0 last:pb-0">
      <div>
        <div className="font-medium">{label}</div>
        {hint && <p className="mt-0.5 text-sm text-muted-foreground">{hint}</p>}
      </div>
      {children}
    </div>
  );
}
