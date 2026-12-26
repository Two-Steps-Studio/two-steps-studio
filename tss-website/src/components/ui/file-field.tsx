"use client";

import { useState, type ComponentProps } from "react";
import { Upload } from "lucide-react";
import { useLanguage } from "@/hooks/use-translation";
import { cn } from "@/lib/utils";

/**
 * <input type="file"> without the browser's own button and "No file chosen"
 * (always in the browser's language). The real input lies invisible on top,
 * so clicks, dropped files, focus and form checks still go to it.
 */
export function FileField({ className, onChange, ...props }: Omit<ComponentProps<"input">, "type">) {
  const { t } = useLanguage();
  const [names, setNames] = useState("");
  return (
    <div className="relative w-full min-w-0">
      <input
        type="file"
        data-slot="input"
        className="peer absolute inset-0 z-10 size-full cursor-pointer opacity-0 disabled:cursor-not-allowed"
        onChange={(e) => {
          setNames(Array.from(e.target.files ?? [], (f) => f.name).join(", "));
          onChange?.(e);
        }}
        {...props}
      />
      <div
        aria-hidden
        className={cn(className, "flex items-center gap-2 peer-hover:bg-accent peer-focus-visible:ring-[3px] peer-focus-visible:ring-ring/50 peer-disabled:opacity-50")}
      >
        <Upload className="size-4 shrink-0" />
        <span className="shrink-0 font-semibold">{t.nativeUi.chooseFile}</span>
        <span className="min-w-0 truncate text-[var(--text-muted)]">{names}</span>
      </div>
    </div>
  );
}
