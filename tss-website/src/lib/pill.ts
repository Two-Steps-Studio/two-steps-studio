import { cn } from "@/lib/utils";

/** The one look of a filter pill (a link or a button), picked or not. */
export const pillClass = (active: boolean) =>
  cn(
    "inline-flex items-center rounded-full border px-4 py-2 text-sm font-semibold transition-colors",
    active
      ? "border-transparent bg-[var(--text)] text-[var(--bg)]"
      : "border-[var(--border-color)] bg-[var(--card-bg)] hover:bg-[var(--surface-hover)]"
  );
