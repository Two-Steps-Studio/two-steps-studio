// The project model behind the island pages (migration add-projects.sql).
// Pure: no Supabase here, so tests and client code can import it.
import type { Locale } from "@/lib/i18n";
import type { ProjectStatus } from "@/components/ui/status-badge";

export type { ProjectStatus };

export const ISLANDS = ["studio", "games", "records", "dev"] as const;
export type Island = (typeof ISLANDS)[number];
export type ProjectRelation = "original" | "partnership" | "community" | "experiment";

export interface Project {
  id: string;
  slug: string;
  island: Island;
  status: ProjectStatus;
  relation: ProjectRelation;
  title_pl: string;
  title_en: string | null;
  summary_pl: string | null;
  summary_en: string | null;
  body_pl: string | null;
  body_en: string | null;
  cover_url: string | null;
  featured: boolean;
  updated_at: string;
}

/** Columns a card needs; the page adds the bodies. */
export const PROJECT_CARD_COLUMNS =
  "id, slug, island, status, relation, title_pl, title_en, summary_pl, summary_en, cover_url, featured, updated_at";
export const PROJECT_PAGE_COLUMNS = `${PROJECT_CARD_COLUMNS}, body_pl, body_en`;

/**
 * Names the island pages already use for their own sections. A project slug
 * can never be one of them. Keep in step with projects_slug_not_reserved in
 * add-projects.sql.
 */
export const RESERVED_SLUGS = [
  "about", "shop", "library", "music", "podcasts", "beats",
  "game", "games", "recruitment", "services", "tools", "new",
] as const;

export function isIsland(value: unknown): value is Island {
  return typeof value === "string" && (ISLANDS as readonly string[]).includes(value);
}

export function isProjectSlug(value: string): boolean {
  return (
    value.length <= 80 &&
    /^[a-z0-9]+(-[a-z0-9]+)*$/.test(value) &&
    !(RESERVED_SLUGS as readonly string[]).includes(value)
  );
}

export interface LocalizedProject {
  title: string;
  summary: string | null;
  body: string | null;
  /** True when /en shows Polish text because the English one is missing. */
  fallback: boolean;
}

/**
 * Text for one language (decision 15): Polish is always there; on /en
 * each missing English field falls back to Polish and the page says so.
 */
export function localizeProject(
  p: Pick<Project, "title_pl" | "title_en" | "summary_pl" | "summary_en"> &
    Partial<Pick<Project, "body_pl" | "body_en">>,
  lang: Locale
): LocalizedProject {
  if (lang === "pl") {
    return { title: p.title_pl, summary: p.summary_pl, body: p.body_pl ?? null, fallback: false };
  }
  const pick = (en: string | null | undefined, pl: string | null | undefined) =>
    en?.trim() ? { value: en, fallback: false } : { value: pl ?? null, fallback: !!pl?.trim() };
  const title = pick(p.title_en, p.title_pl);
  const summary = pick(p.summary_en, p.summary_pl);
  const body = pick(p.body_en, p.body_pl);
  return {
    title: title.value ?? p.title_pl,
    summary: summary.value,
    body: body.value,
    fallback: title.fallback || summary.fallback || body.fallback,
  };
}

/** Public path of a project, without the language prefix. */
export function projectPath(p: Pick<Project, "island" | "slug">): string {
  return `/${p.island}/${p.slug}`;
}
