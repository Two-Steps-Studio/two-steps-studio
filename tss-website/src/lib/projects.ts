// The project model behind the island pages (migration add-projects.sql).
// Pure: no Supabase here, so tests and client code can import it.
import type { Locale } from "@/lib/i18n";
import { pickText } from "./localized-text";
import { SITE_ORIGIN } from "./site-url";
import type { ProjectStatus } from "@/components/ui/status-badge";

export type { ProjectStatus };

export const ISLANDS = ["studio", "games", "records", "dev", "films"] as const;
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

/** Text for one language; see pickText. */
export function localizeProject(
  p: Pick<Project, "title_pl" | "title_en" | "summary_pl" | "summary_en"> &
    Partial<Pick<Project, "body_pl" | "body_en">>,
  lang: Locale
): LocalizedProject {
  const title = pickText(p.title_pl, p.title_en, lang);
  const summary = pickText(p.summary_pl, p.summary_en, lang);
  const body = pickText(p.body_pl, p.body_en, lang);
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

/**
 * schema.org data for a project page: a VideoGame on the Games island, a
 * plain CreativeWork elsewhere (a Records or Films project can be an album,
 * a series or one piece, so a narrower type would often be wrong).
 */
export function projectJsonLd(
  p: Pick<Project, "island" | "slug" | "title_pl" | "title_en" | "summary_pl" | "summary_en" | "cover_url" | "updated_at">,
  lang: Locale
) {
  const text = localizeProject(p, lang);
  return {
    "@context": "https://schema.org",
    "@type": p.island === "games" ? "VideoGame" : "CreativeWork",
    name: text.title,
    description: text.summary ?? undefined,
    url: `${SITE_ORIGIN}/${lang}${projectPath(p)}`,
    image: p.cover_url ?? undefined,
    inLanguage: lang,
    dateModified: p.updated_at,
    creator: { "@type": "Organization", name: "Two Steps Studio", url: SITE_ORIGIN },
  };
}

/** A slug suggestion from a title: "Zażółć Gęślą Jaźń!" -> "zazolc-gesla-jazn". */
export function slugify(title: string): string {
  const slug = title
    .toLowerCase()
    .replace(/ł/g, "l")
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 80)
    .replace(/-+$/, "");
  return (RESERVED_SLUGS as readonly string[]).includes(slug) ? `${slug}-project` : slug;
}

export const PROJECT_STATUSES = ["concept", "development", "released", "archived"] as const;
export const PROJECT_VISIBILITIES = ["public", "unlisted", "private"] as const;
export type ProjectVisibility = (typeof PROJECT_VISIBILITIES)[number];
