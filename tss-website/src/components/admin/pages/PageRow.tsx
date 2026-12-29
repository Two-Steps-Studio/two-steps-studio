import Link from "@/components/locale-link";
import { Button } from "@/components/ui/button";
import { ISLAND_LABEL, STATUS_LABEL, VISIBILITY_LABEL } from "./labels";
import { projectPath } from "@/lib/projects";
import { pageIssues, type StudioPage } from "@/lib/studio-pages";

export function PageRow({ page, busy, onEdit, onToggle, onRemove }: {
  page: StudioPage;
  busy: boolean;
  onEdit: (page: StudioPage) => void;
  onToggle: (page: StudioPage) => void;
  onRemove: (page: StudioPage) => void;
}) {
  const issues = pageIssues(page);
  return (
    <li className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border-color)] py-4">
      <div className="min-w-0 flex-1 basis-60">
        <h2 className="break-words text-lg">{page.title_pl}</h2>
        {page.summary_pl && <p className="line-clamp-2 break-words text-sm">{page.summary_pl}</p>}
        <p className="break-words text-sm text-muted-foreground">
          {[ISLAND_LABEL[page.island], STATUS_LABEL[page.status], VISIBILITY_LABEL[page.visibility]].join(" · ")}
          {" · "}
          {page.visibility === "private"
            ? projectPath(page)
            : <Link href={projectPath(page)} className="underline">{projectPath(page)}</Link>}
        </p>
        {issues.length > 0 && <p className="text-sm font-semibold text-destructive">Do poprawy: {issues.join(", ")}</p>}
      </div>
      <div className="flex flex-wrap gap-2">
        <Button size="sm" variant="outline" disabled={busy} onClick={() => onEdit(page)} aria-label={`Edytuj: ${page.title_pl}`}>Edytuj</Button>
        {page.gameId !== null ? (
          <Button size="sm" variant="outline" asChild><Link href={`/dev/games?edit=${page.gameId}`}>Katalog gier</Link></Button>
        ) : (
          <>
            <Button size="sm" variant="outline" disabled={busy} onClick={() => onToggle(page)}>{page.visibility === "private" ? "Pokaż" : "Ukryj"}</Button>
            <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => onRemove(page)}>Usuń</Button>
          </>
        )}
      </div>
    </li>
  );
}
