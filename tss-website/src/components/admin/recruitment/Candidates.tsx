"use client";

import { useState } from "react";
import { toast } from "sonner";
import { APPLICATION_STATUSES, AREAS, type Application, type ApplicationStatus } from "@/lib/recruitment";
import { pillClass } from "@/lib/pill";
import { CandidateCard } from "./CandidateCard";
import { AREA_LABEL, STATUS_LABEL, selectClass } from "./labels";

export type ApplicationChange = Partial<Pick<Application, "status" | "area" | "staff_note">>;

/** Applicants by step, with how many wait in each. */
export function Candidates({ applications, isAdmin, onChange }: {
  applications: Application[];
  isAdmin: boolean;
  onChange: (update: (all: Application[]) => Application[]) => void;
}) {
  const [step, setStep] = useState<ApplicationStatus>("pending");
  const [area, setArea] = useState("");

  const inArea = applications.filter((a) => !area || (area === "none" ? !a.area : a.area === area));
  const shown = inArea.filter((a) => a.status === step);
  const timesApplied = new Map<string, number>();
  for (const a of applications) timesApplied.set(a.email.toLowerCase(), (timesApplied.get(a.email.toLowerCase()) ?? 0) + 1);

  const save = async (id: string, change: ApplicationChange) => {
    const res = await fetch("/api/admin/recruitment", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id, ...change }),
    }).catch(() => null);
    const body = await res?.json().catch(() => null);
    if (!res?.ok) {
      toast.error(res?.status === 409 ? body?.error : "Nie udało się zapisać.");
      return;
    }
    if (change.status) toast.success(`Przeniesione: ${STATUS_LABEL[change.status]}.`);
    const next = { ...change, ...(change.status && { reviewer: body?.reviewer ?? null }) };
    onChange((all) => all.map((a) => (a.id === id ? { ...a, ...next } : a)));
  };

  return (
    <>
      <div className="flex flex-wrap items-center gap-2">
        {APPLICATION_STATUSES.map((s) => (
          <button key={s} type="button" aria-pressed={step === s} onClick={() => setStep(s)} className={pillClass(step === s)}>
            {STATUS_LABEL[s]}<span className="ml-1.5 tabular-nums opacity-70">{inArea.filter((a) => a.status === s).length}</span>
          </button>
        ))}
        {isAdmin && (
          <select value={area} onChange={(e) => setArea(e.target.value)} className={selectClass} aria-label="Dział">
            <option value="">Wszystkie działy</option>
            {AREAS.map((a) => <option key={a} value={a}>{AREA_LABEL[a]}</option>)}
            <option value="none">Bez działu</option>
          </select>
        )}
      </div>
      {shown.length === 0 && <p className="glass rounded-[var(--radius-card)] p-6">Nikogo na tym etapie.</p>}
      <ul className="flex flex-col gap-4">
        {shown.map((a) => (
          <CandidateCard key={a.id} a={a} isAdmin={isAdmin} times={timesApplied.get(a.email.toLowerCase()) ?? 1} save={(change) => save(a.id, change)} />
        ))}
      </ul>
    </>
  );
}
