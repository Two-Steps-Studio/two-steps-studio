"use client";

import { useState } from "react";
import { ColorPicker } from "@/components/dev-tools/ColorPicker";
import { hsvToRgb, parseColor, rgbToHsv, toHex, type HSV } from "@/components/dev-tools/color";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/** <input type="color"> with the palette from /dev/tools instead of the browser's. */
export function ColorField({ label, value, onChange }: { label: string; value: string; onChange: (hex: string) => void }) {
  // Kept as HSV: grey and black have no hue, so a hex value would lose it.
  const [hsv, setHsv] = useState<HSV>(() => rgbToHsv(parseColor(value) ?? { r: 0, g: 0, b: 0 }));
  return (
    <Popover>
      <PopoverTrigger type="button" className="flex items-center gap-2 rounded-md text-xs text-[var(--text-muted)] outline-none focus-visible:ring-2 focus-visible:ring-ring">
        {label}
        {/* The colour is the value itself, so no class can hold it. */}
        <span className="h-8 w-12 rounded-md border border-[var(--border-color)]" style={{ backgroundColor: value }} />
        <span className="font-mono">{value}</span>
      </PopoverTrigger>
      <PopoverContent align="start">
        <ColorPicker
          value={hsv}
          onChange={(next) => {
            setHsv(next);
            onChange(toHex(hsvToRgb(next)));
          }}
          areaLabel="Nasycenie i jasność"
          hueLabel="Odcień"
        />
      </PopoverContent>
    </Popover>
  );
}
