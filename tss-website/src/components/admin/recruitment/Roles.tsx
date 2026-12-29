"use client";

import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm";
import { withLocale } from "@/lib/i18n";
import type { RecruitmentRole } from "@/lib/recruitment";
import { RoleForm, type RoleDraft } from "./RoleForm";
import { AREA_LABEL, PAY_LABEL } from "./labels";

/** The ads on /recruitment: write, open, close, remove. */
export function Roles({ roles, onChange }: { roles: RecruitmentRole[]; onChange: (next: RecruitmentRole[]) => void }) {
  const [editing, setEditing] = useState<RecruitmentRole | "new" | null>(null);
  const [busy, setBusy] = useState(false);

  const call = async (method: "PUT" | "DELETE", id: string | null, body?: RoleDraft) => {
    setBusy(true);
    const res = await fetch(`/api/admin/recruitment/roles${id ? `?id=${id}` : ""}`, {
      method, headers: { "Content-Type": "application/json" }, body: body && JSON.stringify(body),
    }).catch(() => null);
    const out = await res?.json().catch(() => null);
    setBusy(false);
    if (!res?.ok) toast.error(out?.error || "Nie udało się zapisać.");
    return res?.ok ? (out.role as RecruitmentRole) : null;
  };
  const save = async (id: string | null, draft: RoleDraft) => {
    const saved = await call("PUT", id, draft);
    if (!saved) return;
    onChange(id ? roles.map((r) => (r.id === id ? saved : r)) : [saved, ...roles]);
    setEditing(null);
    toast.success(saved.open ? "Zapisane. Na stronie w ciągu minuty." : "Zapisane, niewidoczne na stronie.");
  };
  const remove = async (r: RecruitmentRole) => {
    if (!(await askConfirm({ title: `Usunąć „${r.title_pl}”?`, description: "Zgłoszenia na tę rolę zostają w Kandydatach.", action: "Usuń", destructive: true }))) return;
    if (await call("DELETE", r.id)) onChange(roles.filter((x) => x.id !== r.id));
  };
  const copyLink = async (r: RecruitmentRole) => {
    try {
      await navigator.clipboard.writeText(`${window.location.origin}${withLocale("/recruitment", "pl")}?role=${r.id}`);
      toast.success("Link skopiowany.");
    } catch {
      toast.error("Przeglądarka nie pozwoliła skopiować linku.");
    }
  };

  if (editing) {
    return (
      <RoleForm
        role={editing === "new" ? null : editing}
        busy={busy}
        onSave={(draft) => save(editing === "new" ? null : editing.id, draft)}
        onCancel={() => setEditing(null)}
      />
    );
  }

  return (
    <>
      <Button className="self-start" onClick={() => setEditing("new")}>Nowe ogłoszenie</Button>
      {roles.length === 0 && <p className="glass rounded-[var(--radius-card)] p-6">Nie ma jeszcze ogłoszeń. Bez nich strona przyjmuje tylko zgłoszenia ogólne do działów.</p>}
      <ul className="flex flex-col">
        {roles.map((r) => (
          <li key={r.id} className="flex flex-wrap items-center gap-x-4 gap-y-2 border-b border-[var(--border-color)] py-4">
            <div className="min-w-0 flex-1 basis-60">
              <h2 className="break-words text-lg">{r.title_pl}</h2>
              <p className="text-sm text-muted-foreground">
                {[r.open ? "Na stronie" : "Ukryte", AREA_LABEL[r.area], r.project, PAY_LABEL[r.pay]].filter(Boolean).join(" · ")}
              </p>
            </div>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" variant="outline" disabled={busy} onClick={() => { const { id, ...draft } = r; save(id, { ...draft, open: !r.open }); }}>
                {r.open ? "Zamknij" : "Pokaż na stronie"}
              </Button>
              {r.open && <Button size="sm" variant="outline" onClick={() => copyLink(r)}>Kopiuj link</Button>}
              <Button size="sm" variant="outline" onClick={() => setEditing(r)}>Edytuj</Button>
              <Button size="sm" variant="ghost" className="text-destructive" disabled={busy} onClick={() => remove(r)}>Usuń</Button>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}
