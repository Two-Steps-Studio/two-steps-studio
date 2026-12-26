"use client";

import { useEffect, useState } from "react";
import { ClipboardPaste, Copy, Link2, Scissors, TextSelect, type LucideIcon } from "lucide-react";
import { toast } from "sonner";
import { Popover, PopoverAnchor, PopoverContent } from "@/components/ui/popover";
import { useLanguage } from "@/hooks/use-translation";

type Action = "cut" | "copy" | "paste" | "selectAll" | "copyLink";
type Field = HTMLInputElement | HTMLTextAreaElement;
type Menu = { x: number; y: number; actions: Action[]; field: Field | null; link: string };

const ICONS: Record<Action, LucideIcon> = { cut: Scissors, copy: Copy, paste: ClipboardPaste, selectAll: TextSelect, copyLink: Link2 };
// Input types that hold text and let a script read the selection.
const TEXT_FIELD = "textarea, input:is([type=text], [type=search], [type=url], [type=tel], [type=email], [type=number], [type=password], :not([type]))";

function menuFor(e: MouseEvent): Menu | null {
  const target = e.target instanceof Element ? e.target : null;
  const field = target?.closest<Field>(TEXT_FIELD) ?? null;
  const link = target?.closest<HTMLAnchorElement>("a[href]")?.href ?? "";
  const actions: Action[] = [];
  if (field && !field.disabled) {
    // null for email and number fields: they don't say, so offer it.
    const selected = field.selectionStart === null || field.selectionStart !== field.selectionEnd;
    if (selected && field.type !== "password") actions.push(...(field.readOnly ? [] : (["cut"] as const)), "copy");
    if (!field.readOnly) actions.push("paste");
    if (field.value) actions.push("selectAll");
  } else {
    if (getSelection()?.toString().trim()) actions.push("copy");
    if (/^https?:/.test(link)) actions.push("copyLink");
  }
  return actions.length ? { x: e.clientX, y: e.clientY, actions, field, link } : null;
}

/**
 * The right-click menu of the desktop app, in place of the browser's (Back,
 * Save as, Print...). Only what works on the thing under the cursor; nothing
 * to do there, no menu. On the website the browser's own menu stays.
 */
export function ContextMenu() {
  const { t } = useLanguage();
  const labels = t.nativeUi.menu;
  const [menu, setMenu] = useState<Menu | null>(null);

  useEffect(() => {
    const onContextMenu = (e: MouseEvent) => {
      if (e.defaultPrevented) return;
      e.preventDefault();
      setMenu(menuFor(e));
    };
    const close = () => setMenu(null);
    document.addEventListener("contextmenu", onContextMenu);
    window.addEventListener("blur", close);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("contextmenu", onContextMenu);
      window.removeEventListener("blur", close);
      window.removeEventListener("resize", close);
    };
  }, []);

  if (!menu) return null;

  const run = async (action: Action) => {
    const { field, link } = menu;
    setMenu(null);
    if (action === "copyLink") return void navigator.clipboard.writeText(link).catch(() => {});
    const text = action === "paste" ? await navigator.clipboard.readText().catch(() => null) : "";
    if (text === null) return void toast.error(labels.pasteFailed);
    // The menu had the focus; the field kept its selection.
    field?.focus();
    // execCommand is old but the only way that keeps Ctrl+Z and tells React.
    if (action === "paste") document.execCommand("insertText", false, text);
    else document.execCommand(action);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLDivElement>) => {
    const by = e.key === "ArrowDown" ? 1 : e.key === "ArrowUp" ? -1 : 0;
    if (!by) return;
    e.preventDefault();
    const items = [...e.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]')];
    items[(items.indexOf(document.activeElement as HTMLElement) + by + items.length) % items.length].focus();
  };

  return (
    // A new key for each place, so the menu moves there.
    <Popover key={`${menu.x},${menu.y}`} open onOpenChange={(open) => !open && setMenu(null)}>
      <PopoverAnchor virtualRef={{ current: { getBoundingClientRect: () => new DOMRect(menu.x, menu.y, 0, 0) } }} />
      <PopoverContent role="menu" align="start" sideOffset={2} collisionPadding={8} onKeyDown={onKeyDown} className="w-52 rounded-xl p-1">
        {menu.actions.map((action) => {
          const Icon = ICONS[action];
          return (
            <button
              key={action}
              type="button"
              role="menuitem"
              onClick={() => void run(action)}
              className="flex min-h-0 w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm outline-none hover:bg-accent focus:bg-accent"
            >
              <Icon className="size-4 text-[var(--text-muted)]" aria-hidden />
              {labels[action]}
            </button>
          );
        })}
      </PopoverContent>
    </Popover>
  );
}
