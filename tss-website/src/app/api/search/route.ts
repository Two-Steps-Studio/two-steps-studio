import { NextRequest, NextResponse } from "next/server";
import { checkRateLimit, getSanitizedClientIp } from "@/lib/api-rate-limit";
import { DEFAULT_LOCALE, isLocale } from "@/lib/i18n";
import { getAudioPlugins } from "@/lib/audio-plugins-server";
import { matchPlugins } from "@/lib/plugin-info";
import { searchTerm } from "@/lib/search";
import { localizeProject, projectPath } from "@/lib/projects";
import { localizeEntry } from "@/lib/journal";
import { searchPodcasts, searchProjects, searchTracks } from "@/lib/projects-data";
import { searchJournal } from "@/lib/journal-data";
import { messages } from "@/locales";

export type QuickHit = { kind: "project" | "plugin" | "track" | "podcast" | "journal"; title: string; detail: string | null; href: string };

// Live results for the top bar search (Ctrl/⌘+K): a few of each kind, the
// same queries as /search. Paths come without the language prefix.
export async function GET(req: NextRequest) {
  const limit = checkRateLimit(`quick-search:${getSanitizedClientIp(req)}`, "live");
  if (!limit.allowed) {
    return NextResponse.json({ hits: [] }, { status: 429, headers: { "Retry-After": String(limit.retryAfter || 60) } });
  }
  const term = searchTerm(req.nextUrl.searchParams.get("q"));
  if (term.length < 2) return NextResponse.json({ hits: [] });
  const raw = req.nextUrl.searchParams.get("lang");
  const lang = isLocale(raw) ? raw : DEFAULT_LOCALE;

  // One list that fails must not hide what the others found.
  const [projects, plugins, tracks, podcasts, entries] = await Promise.all([
    searchProjects(term, 4).catch(() => []),
    getAudioPlugins().then((list) => matchPlugins(list ?? [], term)).catch(() => []),
    searchTracks(term, 3).catch(() => []),
    searchPodcasts(term, 3).catch(() => []),
    searchJournal(term, 3).catch(() => []),
  ]);
  const hits: QuickHit[] = [
    ...projects.map((p) => ({ kind: "project" as const, title: localizeProject(p, lang).title, detail: messages[lang].islandPage[p.island].title, href: projectPath(p) })),
    ...plugins.map((p) => ({ kind: "plugin" as const, title: p.name, detail: messages[lang].islandPage.records.title, href: `/records/plugins/${p.slug}` })),
    ...tracks.map((t) => ({ kind: "track" as const, title: t.title, detail: t.artist, href: `/records/music/${t.id}` })),
    ...podcasts.map((p) => ({ kind: "podcast" as const, title: p.title, detail: null, href: `/records/podcasts/${p.id}` })),
    ...entries.map((e) => ({ kind: "journal" as const, title: localizeEntry(e, lang).title, detail: null, href: `/journal/${e.slug}` })),
  ];
  return NextResponse.json({ hits }, { headers: { "Cache-Control": "private, max-age=30" } });
}
