"use client";

import { useCallback, useEffect, useState } from "react";
import { Inbox } from "lucide-react";
import { AdminHeader, AdminState } from "@/components/admin/AdminPage";
import { CopyEmail } from "@/components/CopyEmail";
import Link from "@/components/locale-link";
import { SUBMISSION_STATUSES, type QueueEntry, type SubmissionStatus } from "@/lib/submissions";
import { pillClass } from "@/lib/pill";
import { toast } from "sonner";

// Internal tool, Polish only like the rest of /admin. What people send from
// /collaborate; applications to the team are in /admin/recruitment.

const KIND_LABEL: Record<string, string> = {
  collaboration: "Wspólny projekt",
  idea: "Pomysł",
  business: "Biznes",
};
const STATUS_LABEL: Record<SubmissionStatus, string> = {
  new: "Nowe",
  in_review: "W trakcie",
  accepted: "Przyjęte",
  rejected: "Odrzucone",
  closed: "Zamknięte",
};

export default function SubmissionsQueuePage() {
  const [queue, setQueue] = useState<QueueEntry[] | null>(null);
  const [state, setState] = useState<"loading" | "forbidden" | "error" | "ready">("loading");
  const [busy, setBusy] = useState<QueueEntry["id"] | null>(null);
  const [filter, setFilter] = useState<"open" | "all">("open");

  const load = useCallback(() => {
    fetch("/api/admin/submissions")
      .then(async (res) => {
        if (res.status === 401 || res.status === 403) return setState("forbidden");
        if (!res.ok) return setState("error");
        setQueue((await res.json()).queue);
        setState("ready");
      })
      .catch(() => setState("error"));
  }, []);
  useEffect(load, [load]);

  const setStatus = async (entry: QueueEntry, status: SubmissionStatus) => {
    setBusy(entry.id);
    const res = await fetch("/api/admin/submissions", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ id: entry.id, status }),
    }).catch(() => null);
    setBusy(null);
    if (!res?.ok) return void toast.error("Nie udało się zmienić statusu.");
    setQueue((q) => q?.map((e) => (e.id === entry.id ? { ...e, status } : e)) ?? null);
  };

  if (state !== "ready") return <AdminState state={state} retry={load} />;

  const shown = (queue ?? []).filter((e) => filter === "all" || e.status === "new" || e.status === "in_review");

  return (
    <div className="flex max-w-4xl flex-col gap-6 pb-12">
      <AdminHeader icon={Inbox} title="Zgłoszenia">
        Propozycje ze strony Współpraca. Zamknięte są usuwane po 12 miesiącach. Kandydaci do zespołu: <Link href="/admin/recruitment" className="underline">Rekrutacja</Link>.
      </AdminHeader>
      <div className="flex gap-2">
        {(["open", "all"] as const).map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={pillClass(filter === f)}
          >
            {f === "open" ? "Otwarte" : "Wszystkie"}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="glass rounded-[var(--radius-card)] p-6">Brak zgłoszeń.</p>}
      <ul className="flex flex-col gap-4">
        {shown.map((e) => (
          <li key={e.id} className="glass flex flex-col gap-3 rounded-[var(--radius-card)] p-4">
            <div className="flex flex-wrap items-center gap-2 text-sm">
              <span className="rounded-full bg-[var(--surface-hover)] px-2.5 py-0.5 font-semibold">
                {KIND_LABEL[e.kind] ?? e.kind}
              </span>
              <time dateTime={e.created_at} className="text-muted-foreground">
                {new Date(e.created_at).toLocaleString("pl-PL")}
              </time>
            </div>
            <h2 className="text-xl">{e.title}</h2>
            <p className="text-sm">
              {e.name} · <CopyEmail email={e.email} />
              {e.discord && <> · Discord: {e.discord}</>}
            </p>
            <p className="whitespace-pre-wrap break-words text-sm text-muted-foreground">{e.message}</p>
            {e.link && /^https?:\/\//.test(e.link) && (
              <a href={e.link} target="_blank" rel="noopener noreferrer nofollow" className="text-sm underline">
                {e.link}
              </a>
            )}
            <label className="flex items-center gap-2 text-sm">
              Status
              <select
                value={e.status}
                disabled={busy === e.id}
                onChange={(ev) => setStatus(e, ev.target.value as SubmissionStatus)}
                className="h-9 rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2"
              >
                {SUBMISSION_STATUSES.map((s) => (
                  <option key={s} value={s}>{STATUS_LABEL[s]}</option>
                ))}
              </select>
            </label>
          </li>
        ))}
      </ul>
    </div>
  );
}
