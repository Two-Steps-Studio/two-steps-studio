"use client";

import { useRef, useState, type ComponentProps } from "react";
import { CalendarDays, ChevronLeft, ChevronRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { useLanguage } from "@/hooks/use-translation";
import { monthDays, toDay } from "@/lib/calendar";
import { cn } from "@/lib/utils";

/**
 * <input type="date"> or "datetime-local" with our own calendar in place of
 * the browser's. The field itself stays native, so typing and form checks
 * work as usual; phones keep their own date wheel (globals.css hides the
 * button there).
 */
export function DateField({ className, type, ...props }: ComponentProps<"input"> & { type: "date" | "datetime-local" }) {
  const { t, language } = useLanguage();
  const input = useRef<HTMLInputElement>(null);
  const [open, setOpen] = useState(false);
  // Read when the calendar opens and after each pick.
  const [value, setValue] = useState("");
  const [month, setMonth] = useState(() => new Date());

  const toggle = (next: boolean) => {
    if (next) {
      const now = input.current?.value ?? "";
      setValue(now);
      setMonth(now ? new Date(`${now.slice(0, 10)}T00:00`) : new Date());
    }
    setOpen(next);
  };

  const change = (next: string) => {
    const el = input.current;
    if (!el) return;
    // Through the DOM's own setter, so React sees it and calls onChange.
    Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, "value")?.set?.call(el, next);
    el.dispatchEvent(new Event("input", { bubbles: true }));
    setValue(next);
  };
  const time = value.slice(11, 16) || "12:00";
  const pick = (day: string) => {
    change(type === "date" ? day : `${day}T${time}`);
    if (type === "date") setOpen(false);
  };
  const move = (by: number) => setMonth((m) => new Date(m.getFullYear(), m.getMonth() + by, 1));

  const today = toDay(new Date());
  const selected = value.slice(0, 10);
  const days = monthDays(month);
  const weekday = new Intl.DateTimeFormat(language, { weekday: "short" });
  const fullDate = new Intl.DateTimeFormat(language, { dateStyle: "full" });

  return (
    <div className="relative w-full min-w-0">
      <input
        ref={input}
        type={type}
        data-slot="input"
        className={cn(className, "date-field")}
        onKeyDown={(e) => {
          // The keys that open the browser's own calendar.
          if (e.key === " " || e.key === "F4" || (e.altKey && e.key === "ArrowDown")) {
            e.preventDefault();
            toggle(true);
          }
        }}
        {...props}
      />
      <Popover open={open} onOpenChange={toggle}>
        <PopoverTrigger
          type="button"
          disabled={props.disabled}
          aria-label={t.nativeUi.pickDate}
          className="date-field-button absolute top-1/2 right-1 grid size-7 -translate-y-1/2 place-items-center rounded-md p-0 text-[var(--text-muted)] outline-none hover:bg-accent hover:text-[var(--text)] focus-visible:ring-2 focus-visible:ring-ring disabled:opacity-50"
        >
          <CalendarDays className="size-4" aria-hidden />
        </PopoverTrigger>
        <PopoverContent align="end" className="w-72 rounded-2xl p-3">
          <div className="mb-2 flex items-center justify-between">
            <Button type="button" variant="ghost" size="icon" aria-label={t.nativeUi.previousMonth} onClick={() => move(-1)}>
              <ChevronLeft />
            </Button>
            <span aria-live="polite" className="text-sm font-bold first-letter:uppercase">
              {new Intl.DateTimeFormat(language, { month: "long", year: "numeric" }).format(month)}
            </span>
            <Button type="button" variant="ghost" size="icon" aria-label={t.nativeUi.nextMonth} onClick={() => move(1)}>
              <ChevronRight />
            </Button>
          </div>
          <div className="grid grid-cols-7 gap-0.5 text-center text-sm">
            {days.slice(0, 7).map((d) => (
              <span key={d.getDay()} aria-hidden className="py-1 text-xs text-[var(--text-muted)]">{weekday.format(d)}</span>
            ))}
            {days.map((d) => {
              const day = toDay(d);
              return (
                <button
                  key={day}
                  type="button"
                  aria-label={fullDate.format(d)}
                  aria-pressed={day === selected}
                  aria-current={day === today ? "date" : undefined}
                  onClick={() => pick(day)}
                  className={cn(
                    "grid h-8 place-items-center rounded-lg outline-none hover:bg-accent focus-visible:ring-2 focus-visible:ring-ring",
                    d.getMonth() !== month.getMonth() && "text-[var(--text-muted)] opacity-60",
                    day === today && "font-extrabold text-ocean-ink",
                    day === selected && "bg-primary font-bold text-on-accent hover:bg-primary"
                  )}
                >
                  {d.getDate()}
                </button>
              );
            })}
          </div>
          <div className="mt-2 flex items-center gap-2 border-t border-[var(--border-color)] pt-2">
            {type === "datetime-local" && (
              <input
                type="time"
                aria-label={t.nativeUi.time}
                value={time}
                onChange={(e) => e.target.value && change(`${selected || today}T${e.target.value}`)}
                className="date-field h-8 rounded-md border border-[var(--border-color)] bg-[var(--bg)] px-2 text-sm"
              />
            )}
            <Button type="button" variant="ghost" size="sm" className="ml-auto" onClick={() => pick(today)}>{t.nativeUi.today}</Button>
            {!props.required && (
              <Button type="button" variant="ghost" size="sm" onClick={() => { change(""); setOpen(false); }}>{t.nativeUi.clear}</Button>
            )}
          </div>
        </PopoverContent>
      </Popover>
    </div>
  );
}
