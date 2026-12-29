"use client";

import { useCallback, useEffect, useState } from "react";
import { FileText } from "lucide-react";
import { toast } from "sonner";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { PageEditor, type EditedPage } from "@/components/admin/pages/PageEditor";
import { PageRow } from "@/components/admin/pages/PageRow";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm";
import { pillClass } from "@/lib/pill";
import { pageIssues, type StudioPage } from "@/lib/studio-pages";

// Internal tool, Polish only like the rest of /admin. What the islands show
// for the studio: fix a text, hide a page, delete a leftover.

const plural = (n: number, one: string, few: string, many: string) =>
  `${n} ${n === 1 ? one : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 12 || n % 100 > 14) ? few : many}`;

async function call<T>(method: string, id: string | null, body?: unknown): Promise<T | null> {
  const res = await fetch(`/api/admin/pages${id ? `?id=${id}` : ""}`, {
    method, headers: { "Content-Type": "application/json" }, body: body ? JSON.stringify(body) : undefined,
  }).catch(() => null);
  const out = await res?.json().catch(() => null);
  if (res?.ok) return out as T;
  toast.error(out?.error || "Nie udało się połączyć ze stroną.");
  return null;
}

export default function AdminPagesPage() {
  const [pages, setPages] = useState<StudioPage[]>([]);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  const [onlyIssues, setOnlyIssues] = useState(false);
  const [editing, setEditing] = useState<EditedPage | "new" | null>(null);
  const [busy, setBusy] = useState(false);

  const load = useCallback(() => {
    fetch("/api/admin/pages")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) throw new Error(String(res.status));
        setPages((await res.json()).pages);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);
  useEffect(load, [load]);

  if (state !== "ready") return <AdminState state={state} retry={load} />;

  if (editing) {
    return (
      <PageEditor
        edited={editing === "new" ? null : editing}
        onClose={() => setEditing(null)}
        onSaved={() => {
          setEditing(null);
          toast.success("Zapisane. Na stronie w ciągu minuty.");
          load();
        }}
      />
    );
  }

  const run = async (job: () => Promise<void>) => {
    setBusy(true);
    await job();
    setBusy(false);
  };
  const edit = (p: StudioPage) => run(async () => {
    const full = await call<EditedPage>("GET", p.id);
    if (full) setEditing(full);
  });
  const toggle = (p: StudioPage) => run(async () => {
    const saved = await call<{ page: StudioPage }>("PATCH", p.id, { visibility: p.visibility === "private" ? "public" : "private" });
    if (saved) setPages((all) => all.map((x) => (x.id === p.id ? saved.page : x)));
  });
  const remove = (p: StudioPage) => run(async () => {
    const full = await call<EditedPage>("GET", p.id);
    if (!full) return;
    const lost = [
      full.posts > 0 && plural(full.posts, "wpis", "wpisy", "wpisów"),
      full.reports > 0 && plural(full.reports, "zgłoszenie graczy", "zgłoszenia graczy", "zgłoszeń graczy"),
    ].filter(Boolean).join(" i ");
    const ok = await askConfirm({
      title: `Usunąć „${p.title_pl}”?`,
      description: `Zniknie adres /${p.island}/${p.slug}${lost ? `, a razem z nim ${lost}` : ""}. Nie da się tego cofnąć.`,
      action: "Usuń",
      destructive: true,
    });
    if (ok && (await call("DELETE", p.id))) setPages((all) => all.filter((x) => x.id !== p.id));
  });

  const withIssues = pages.filter((p) => pageIssues(p).length > 0);
  const shown = onlyIssues ? withIssues : pages;
  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <AdminHeader icon={FileText} title="Strony projektów">Strony studia na wyspach. Projektów społeczności tu nie ma.</AdminHeader>
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" aria-pressed={!onlyIssues} onClick={() => setOnlyIssues(false)} className={pillClass(!onlyIssues)}>Wszystkie ({pages.length})</button>
        <button type="button" aria-pressed={onlyIssues} onClick={() => setOnlyIssues(true)} className={pillClass(onlyIssues)}>Do poprawy ({withIssues.length})</button>
        <Button className="ml-auto" onClick={() => setEditing("new")}>Nowa strona</Button>
      </div>
      {shown.length === 0 && (
        <p className="glass rounded-[var(--radius-card)] p-6">{onlyIssues ? "Nic do poprawy." : "Studio nie ma jeszcze stron projektów."}</p>
      )}
      <ul className="flex flex-col">
        {shown.map((p) => <PageRow key={p.id} page={p} busy={busy} onEdit={edit} onToggle={toggle} onRemove={remove} />)}
      </ul>
    </div>
  );
}
