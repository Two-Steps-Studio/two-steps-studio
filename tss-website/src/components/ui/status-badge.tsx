import { cn } from "@/lib/utils";

export type ProjectStatus = "concept" | "development" | "released" | "archived";

const STATUS_CLASSES: Record<ProjectStatus, string> = {
  concept: "text-status-concept",
  development: "text-status-development",
  released: "text-status-released",
  archived: "text-status-archived",
};

/**
 * Project status chip. Colour is a hint only: the label always says the
 * status, so it reads the same in grayscale and to screen readers.
 */
export function StatusBadge({
  status,
  label,
  className,
}: {
  status: ProjectStatus;
  label: string;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border border-current/25 bg-[var(--card-bg)] px-2.5 py-0.5 text-xs font-semibold",
        STATUS_CLASSES[status],
        className
      )}
    >
      <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden />
      {label}
    </span>
  );
}
