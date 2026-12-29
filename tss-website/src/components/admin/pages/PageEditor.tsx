"use client";

import { ArrowLeft } from "lucide-react";
import Link from "@/components/locale-link";
import { ProjectForm } from "@/components/projects/ProjectForm";
import { EMPTY_PROJECT_FORM, formValuesOf } from "@/components/projects/project-form-values";
import type { Project, ProjectVisibility } from "@/lib/projects";

/** One page in full, as GET /api/admin/pages?id= answers. */
export interface EditedPage {
  page: Project & { visibility: ProjectVisibility; github_repo?: string | null };
  gameId: number | null;
  posts: number;
  reports: number;
}

/** The form members use for their own projects, saved through the admin route. */
export function PageEditor({ edited, onClose, onSaved }: { edited: EditedPage | null; onClose: () => void; onSaved: () => void }) {
  const save = async (row: object) => {
    const res = await fetch(`/api/admin/pages${edited ? `?id=${edited.page.id}` : ""}`, {
      method: "PUT", headers: { "Content-Type": "application/json" }, body: JSON.stringify(row),
    }).catch(() => null);
    if (!res?.ok) return ((await res?.json().catch(() => null))?.error as string) || "Nie udało się zapisać.";
    onSaved();
    return null;
  };
  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <button type="button" onClick={onClose} className="flex items-center gap-2 self-start text-sm text-muted-foreground hover:underline">
        <ArrowLeft className="size-4" aria-hidden /> Strony projektów
      </button>
      <h1 className="break-words text-3xl md:text-4xl">{edited ? edited.page.title_pl : "Nowa strona studia"}</h1>
      {edited?.gameId != null && (
        <p className="text-sm">
          To strona gry. Etap, widoczność i okładkę zmienisz w <Link href={`/dev/games?edit=${edited.gameId}`} className="underline">Katalogu gier</Link>.
        </p>
      )}
      {!edited && (
        <p className="text-sm">Grę dodaj w <Link href="/dev/games" className="underline">Katalogu gier</Link>, jej strona powstanie sama.</p>
      )}
      <ProjectForm
        projectId={edited?.page.id}
        initial={edited ? formValuesOf(edited.page, edited.page.github_repo) : { ...EMPTY_PROJECT_FORM, island: "studio" }}
        textOnly={edited?.gameId != null}
        save={save}
      />
    </div>
  );
}
