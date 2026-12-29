// Small pieces used everywhere.
import { AudioLines, Box, Clapperboard, FileBox, Image, Music, Type, X, type LucideIcon } from "lucide-react";
import { useEffect, useId, useRef, useState, type ComponentProps, type ReactNode } from "react";
import { LICENSES, USAGE_LABEL, type Kind, type License } from "../../shared/catalog.ts";
import { say, t } from "./lang.ts";

export const KIND_ICON: Record<Kind, LucideIcon> = {
  music: Music, sound: AudioLines, image: Image, model: Box, video: Clapperboard, font: Type, other: FileBox,
};

export function IconButton({ label, icon: Icon, active, className = "", ...rest }:
  { label: string; icon: LucideIcon; active?: boolean } & ComponentProps<"button">) {
  return (
    <button type="button" className={`icon-button ${className}`} aria-label={label} data-tip={label} aria-pressed={active} {...rest}>
      <Icon size={18} aria-hidden />
    </button>
  );
}

export function UsageMark({ license, full = false }: { license: License; full?: boolean }) {
  const { usage, label } = LICENSES[license];
  return (
    <span className={`usage usage-${usage}`} title={full ? undefined : `${say(label)}: ${say(USAGE_LABEL[usage]).toLowerCase()}`}>
      <i aria-hidden />{say(full ? USAGE_LABEL[usage] : label)}
    </span>
  );
}

/** A real <dialog>: Escape, focus and the backdrop come from the browser. */
export function Dialog({ title, onClose, children, wide }: { title: string; onClose(): void; children: ReactNode; wide?: boolean }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => { const d = ref.current!; d.showModal(); return () => d.close(); }, []);
  return (
    <dialog ref={ref} className={wide ? "dialog wide" : "dialog"} aria-labelledby={id} onCancel={(e) => { if (e.target === e.currentTarget) { e.preventDefault(); onClose(); } }}>
      <header className="dialog-head">
        <h2 id={id}>{title}</h2>
        <IconButton label={t("Zamknij", "Close")} icon={X} onClick={onClose} />
      </header>
      {children}
    </dialog>
  );
}

export function Field({ label, hint, children }: { label: string; hint?: ReactNode; children: ReactNode }) {
  return <label className="field"><span>{label}</span>{children}{hint && <small>{hint}</small>}</label>;
}

export function Empty({ art, title, children }: { art: "empty" | "no-results"; title: string; children?: ReactNode }) {
  return (
    <div className="empty">
      <div className="empty-art"><img src={`/art/${art}.png`} alt="" /></div>
      <h2>{title}</h2>
      {children}
    </div>
  );
}

/** Tags as chips: Enter or a comma adds, Backspace takes the last one back. */
export function TagInput({ value, onChange, suggestions, placeholder = t("Dodaj tag", "Add a tag") }:
  { value: string[]; onChange(tags: string[]): void; suggestions: string[]; placeholder?: string }) {
  const [text, setText] = useState("");
  const list = useId();
  const add = (raw: string) => {
    const fresh = raw.split(",").map((t) => t.trim().replace(/^#+/, "").toLowerCase()).filter((t) => t && !value.includes(t));
    if (fresh.length) onChange([...value, ...new Set(fresh)]);
    setText("");
  };
  return (
    <div className="tag-input">
      {value.map((tag) => (
        <span className="chip" key={tag}>{tag}
          <button type="button" aria-label={t(`Usuń tag ${tag}`, `Remove tag ${tag}`)} onClick={() => onChange(value.filter((t) => t !== tag))}><X size={12} aria-hidden /></button>
        </span>
      ))}
      <input value={text} list={list} placeholder={value.length ? "" : placeholder} aria-label={placeholder}
        onChange={(e) => (e.target.value.endsWith(",") ? add(e.target.value) : setText(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" && text.trim()) { e.preventDefault(); add(text); }
          if (e.key === "Backspace" && !text && value.length) onChange(value.slice(0, -1));
        }}
        onBlur={() => text.trim() && add(text)} />
      <datalist id={list}>{suggestions.filter((s) => !value.includes(s)).map((s) => <option key={s} value={s} />)}</datalist>
    </div>
  );
}

/** The shape of a sound. The played part is brighter; a click jumps there. */
export function Waveform({ peaks, progress = 0, onSeek, bars = 80 }: { peaks: number[]; progress?: number; onSeek?(at: number): void; bars?: number }) {
  const step = peaks.length / bars;
  const heights = Array.from({ length: bars }, (_, i) => Math.max(4, ...peaks.slice(Math.floor(i * step), Math.floor((i + 1) * step) || 1)));
  const path = (from: number, to: number) => heights.slice(from, to).map((h, i) => `M${from + i + 0.5} ${50 - h * 0.46}v${h * 0.92}`).join("");
  const played = Math.round(progress * bars);
  return (
    <svg className="waveform" viewBox={`0 0 ${bars} 100`} preserveAspectRatio="none" aria-hidden
      onClick={onSeek && ((e) => {
        e.stopPropagation();
        const box = e.currentTarget.getBoundingClientRect();
        onSeek((e.clientX - box.left) / box.width);
      })}>
      <path className="played" d={path(0, played)} />
      <path className="ahead" d={path(played, bars)} />
    </svg>
  );
}
