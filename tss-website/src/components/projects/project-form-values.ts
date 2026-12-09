// Form values for ProjectForm, outside its "use client" file: the edit page
// (a Server Component) builds them, and a server can't call a client export.
import type { Island, Project, ProjectStatus, ProjectVisibility } from "@/lib/projects";

export type ProjectFormValues = {
  title_pl: string;
  title_en: string;
  slug: string;
  island: Island;
  status: ProjectStatus;
  visibility: ProjectVisibility;
  summary_pl: string;
  summary_en: string;
  body_pl: string;
  body_en: string;
  cover_url: string;
  /** Left out while the github_repo column doesn't exist (add-content-columns.sql). */
  github_repo?: string;
};

export const EMPTY_PROJECT_FORM: ProjectFormValues = {
  title_pl: "", title_en: "", slug: "", island: "games", status: "concept", visibility: "public",
  summary_pl: "", summary_en: "", body_pl: "", body_en: "", cover_url: "",
};

/** Values for editing an existing project. */
export function formValuesOf(
  p: Project & { visibility: ProjectVisibility },
  githubRepo?: string | null
): ProjectFormValues {
  return {
    title_pl: p.title_pl, title_en: p.title_en ?? "", slug: p.slug, island: p.island, status: p.status,
    visibility: p.visibility, summary_pl: p.summary_pl ?? "", summary_en: p.summary_en ?? "",
    body_pl: p.body_pl ?? "", body_en: p.body_en ?? "", cover_url: p.cover_url ?? "",
    ...(githubRepo !== undefined ? { github_repo: githubRepo ?? "" } : {}),
  };
}
