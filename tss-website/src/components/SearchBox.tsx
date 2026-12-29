"use client";

import Form from "next/form";
import { useEffect, useId, useRef, useState } from "react";
import { Search } from "lucide-react";
import { withLocale } from "@/lib/i18n";
import { SEARCH_MAX_LENGTH } from "@/lib/search";
import { useLanguage } from "@/hooks/use-translation";
import { useMounted } from "@/hooks/use-mounted";
import { usePathname, useRouter } from "@/lib/locale-navigation";
import { matchPanels } from "@/lib/admin-panels";
import type { QuickHit } from "@/app/api/search/route";

// In /admin the same box also jumps to panels and people (Polish only, like the panel).
type Hit = Omit<QuickHit, "kind"> & { kind: QuickHit["kind"] | "panel" | "action" | "person" };

/**
 * Top bar search. Ctrl/⌘+K jumps here from anywhere; typing shows live
 * results (arrows + Enter open one), Enter alone opens /search?q=...
 * In /admin it puts matching panels and people (/api/admin/users) first.
 */
export function SearchBox() {
  const { t, language } = useLanguage();
  const router = useRouter();
  const mounted = useMounted();
  const inAdmin = usePathname().startsWith("/admin");
  const input = useRef<HTMLInputElement>(null);
  const listId = useId();
  const [query, setQuery] = useState("");
  const [hits, setHits] = useState<Hit[] | null>(null);
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        input.current?.focus();
        input.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  // Debounced fetch; a newer query aborts the older one.
  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    const ctrl = new AbortController();
    const timer = setTimeout(() => {
      const json = (url: string) => fetch(url, { signal: ctrl.signal }).then((r) => (r.ok ? r.json() : {})).catch(() => ({}));
      // People only for admins: the users route refuses anyone else.
      const people: Promise<{ users?: { id: string; username: string | null }[] }> = inAdmin
        ? json(`/api/admin/users?limit=5&search=${encodeURIComponent(q)}`)
        : Promise.resolve({});
      Promise.all([json(`/api/search?q=${encodeURIComponent(q)}&lang=${language}`), people]).then(([site, admin]) => {
        if (ctrl.signal.aborted) return;
        const personHits: Hit[] = (admin.users ?? []).map((u) => ({
          kind: "person", title: u.username || u.id, detail: "Członkowie", href: `/admin/members?q=${encodeURIComponent(u.username || u.id)}`,
        }));
        setHits([...personHits, ...((site as { hits?: QuickHit[] }).hits ?? [])]);
        setActive(-1);
      });
    }, 200);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
  }, [query, language, inAdmin]);

  const kindLabel: Record<Hit["kind"], string> = {
    panel: "Panel",
    action: "Akcja",
    person: "Osoba",
    project: t.searchPage.projects,
    track: t.searchPage.tracks,
    plugin: t.recordsPlugins.title,
    podcast: t.searchPage.podcasts,
    journal: t.searchPage.journal,
  };
  const panels: Hit[] = inAdmin
    ? matchPanels(query).map((p) => ({ kind: p.kind, title: p.title, detail: p.description, href: p.href }))
    : [];
  const shown = query.trim().length >= 2 && (hits || panels.length) ? [...panels, ...(hits ?? [])] : null;
  const go = (href: string) => {
    setOpen(false);
    input.current?.blur();
    router.push(href);
  };

  const onKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    if (!shown?.length) return;
    if (e.key === "ArrowDown" || e.key === "ArrowUp") {
      e.preventDefault();
      setOpen(true);
      const n = shown.length;
      setActive((i) => (e.key === "ArrowDown" ? (i + 1) % n : (i - 1 + n) % n));
    } else if (e.key === "Enter" && open && active >= 0) {
      e.preventDefault();
      go(shown[active].href);
    }
  };

  return (
    <Form
      action={withLocale("/search", language)}
      role="search"
      className="hidden md:flex items-center relative max-w-md w-full group"
      onSubmit={() => setOpen(false)}
    >
      <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground transition-colors group-focus-within:text-ocean-ink" size={18} aria-hidden="true" />
      <input
        ref={input}
        name="q"
        type="search"
        required
        autoComplete="off"
        maxLength={SEARCH_MAX_LENGTH}
        placeholder={t.nav.searchPlaceholder}
        aria-label={t.nav.searchPlaceholder}
        aria-keyshortcuts="Control+K Meta+K"
        role="combobox"
        aria-expanded={open && !!shown}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        className="h-10 w-full rounded-xl border border-[var(--border-color)] bg-[var(--card-bg)] pl-10 pr-16 text-sm font-medium outline-none transition-colors focus:border-ocean-ink"
      />
      {mounted && !query && (
        <kbd aria-hidden="true" className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 font-sans text-xs font-medium text-muted-foreground">
          {/Mac|iPhone|iPad/.test(navigator.userAgent) ? "⌘K" : "Ctrl K"}
        </kbd>
      )}
      {open && shown && (
        <ul
          id={listId}
          role="listbox"
          aria-label={t.nav.searchPlaceholder}
          className="absolute left-0 right-0 top-full z-50 mt-2 max-h-[60vh] overflow-y-auto rounded-2xl border border-[var(--border-color)] bg-[var(--card-bg)] p-1.5 shadow-lg"
        >
          {shown.length === 0 && <li className="px-3 py-2 text-sm text-muted-foreground">{t.searchPage.liveEmpty}</li>}
          {shown.map((hit, i) => (
            <li
              key={`${hit.kind}-${hit.href}`}
              id={`${listId}-${i}`}
              role="option"
              aria-selected={i === active}
              // mousedown, not click: the input's blur would close the list first.
              onMouseDown={(e) => {
                e.preventDefault();
                go(hit.href);
              }}
              onMouseEnter={() => setActive(i)}
              className={`flex cursor-pointer items-center gap-3 rounded-xl px-3 py-2 text-sm ${i === active ? "bg-[var(--surface-hover)]" : ""}`}
            >
              <span className="w-20 shrink-0 text-xs text-muted-foreground">{kindLabel[hit.kind]}</span>
              <span className="min-w-0 flex-1 truncate font-semibold">{hit.title}</span>
              {hit.detail && <span className="max-w-[35%] shrink-0 truncate text-xs text-muted-foreground">{hit.detail}</span>}
            </li>
          ))}
          <li role="presentation" className="border-t border-[var(--border-color)] mt-1 pt-1">
            <button type="submit" className="w-full rounded-xl px-3 py-2 text-left text-sm text-ocean-ink hover:bg-[var(--surface-hover)]" onMouseDown={(e) => e.preventDefault()}>
              {t.searchPage.seeAll.replace("{q}", query.trim())}
            </button>
          </li>
        </ul>
      )}
    </Form>
  );
}
