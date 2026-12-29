"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { AREAS, PAY_KINDS, type Area, type PayKind, type RecruitmentRole } from "@/lib/recruitment";
import { AREA_LABEL, PAY_LABEL, selectClass } from "./labels";

export type RoleDraft = Omit<RecruitmentRole, "id">;
const EMPTY: RoleDraft = { area: "games", title_pl: "", title_en: null, description_pl: "", description_en: null, project: null, pay: "volunteer", open: true };

export function RoleForm({ role, busy, onSave, onCancel }: {
  role: RecruitmentRole | null;
  busy: boolean;
  onSave: (draft: RoleDraft) => void;
  onCancel: () => void;
}) {
  const [f, setF] = useState<RoleDraft>(() => {
    if (!role) return EMPTY;
    const { id: _id, ...draft } = role;
    return draft;
  });
  const set = (patch: Partial<RoleDraft>) => setF((prev) => ({ ...prev, ...patch }));
  const label = "flex flex-col gap-1 text-sm";

  return (
    <form onSubmit={(e) => { e.preventDefault(); onSave(f); }} className="glass grid grid-cols-[minmax(0,1fr)] gap-4 rounded-[var(--radius-card)] p-4 md:grid-cols-2 md:p-6">
      <h2 className="text-xl md:col-span-2">{role ? "Edycja ogłoszenia" : "Nowe ogłoszenie"}</h2>
      <label className={label}>Kogo szukamy
        <Input value={f.title_pl} onChange={(e) => set({ title_pl: e.target.value })} required minLength={2} maxLength={100} placeholder="np. Grafik 3D" />
      </label>
      <label className={label}>Po angielsku (opcjonalnie)
        <Input value={f.title_en ?? ""} onChange={(e) => set({ title_en: e.target.value })} maxLength={100} />
      </label>
      <label className={label}>Dział
        <select value={f.area} onChange={(e) => set({ area: e.target.value as Area })} className={selectClass}>
          {AREAS.map((a) => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
        </select>
      </label>
      <label className={label}>Projekt (opcjonalnie)
        <Input value={f.project ?? ""} onChange={(e) => set({ project: e.target.value })} maxLength={100} placeholder="np. Life Flipper" />
      </label>
      <label className={label}>Wynagrodzenie
        <select value={f.pay} onChange={(e) => set({ pay: e.target.value as PayKind })} className={selectClass}>
          {PAY_KINDS.map((p) => <option key={p} value={p}>{PAY_LABEL[p]}</option>)}
        </select>
      </label>
      <label className={`${label} md:col-span-2`}>Opis: co będzie robić i co powinna umieć ta osoba
        <Textarea value={f.description_pl} onChange={(e) => set({ description_pl: e.target.value })} required maxLength={3000} rows={6} />
      </label>
      <label className={`${label} md:col-span-2`}>Opis po angielsku (bez niego na /en jest polski)
        <Textarea value={f.description_en ?? ""} onChange={(e) => set({ description_en: e.target.value })} maxLength={3000} rows={4} />
      </label>
      <label className="flex items-center gap-2 text-sm md:col-span-2">
        <input type="checkbox" checked={f.open} onChange={(e) => set({ open: e.target.checked })} className="size-4" />
        Pokaż na stronie
      </label>
      <div className="flex gap-2 md:col-span-2">
        <Button type="submit" disabled={busy}>Zapisz</Button>
        <Button type="button" variant="ghost" onClick={onCancel}>Anuluj</Button>
      </div>
    </form>
  );
}
