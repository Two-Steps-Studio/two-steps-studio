"use client";

import type { ReactNode } from "react";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

/** A small bubble next to any element of the page; never takes the focus. */
export function Bubble({ anchor, role, className, children }: { anchor: Element; role: "tooltip" | "alert"; className?: string; children: ReactNode }) {
  return (
    <Popover open>
      <PopoverAnchor virtualRef={{ current: anchor }} />
      <PopoverContent
        role={role}
        side="bottom"
        align={role === "alert" ? "start" : "center"}
        sideOffset={6}
        collisionPadding={8}
        onOpenAutoFocus={(e) => e.preventDefault()}
        onCloseAutoFocus={(e) => e.preventDefault()}
        className={cn("pointer-events-none w-auto max-w-72 rounded-xl px-3 py-1.5 text-xs font-medium break-words", className)}
      >
        {children}
      </PopoverContent>
    </Popover>
  );
}
