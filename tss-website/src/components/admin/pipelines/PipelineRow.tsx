"use client";

import { useState } from "react";
import { ExternalLink } from "lucide-react";
import { Button } from "@/components/ui/button";
import { needsFix, runState, type FailedJob, type Pipeline, type RunState } from "@/lib/pipelines";
import { cn } from "@/lib/utils";

const STATE: Record<RunState, { label: string; dot: string }> = {
  ok: { label: "działa", dot: "bg-status-released" },
  failed: { label: "nie udało się", dot: "bg-destructive" },
  running: { label: "trwa", dot: "bg-status-development animate-pulse motion-reduce:animate-none" },
  other: { label: "pominięte", dot: "bg-muted-foreground" },
  none: { label: "jeszcze nie działał", dot: "bg-muted-foreground" },
};
const date = (iso: string) => new Date(iso).toLocaleString("pl-PL", { dateStyle: "short", timeStyle: "short" });
const duration = (s: number) => (s < 60 ? `${s} s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.floor(s / 3600)} h ${Math.round((s % 3600) / 60)} min`);

export type PipelineAction = "run" | "rerun" | "cancel" | "enable" | "disable";

/** One workflow: how its last run went and what can be done with it. */
export function PipelineRow({ repo, pipeline: p, canChange, busy, onAction, onOpen }: {
  repo: string; pipeline: Pipeline; canChange: boolean; busy: boolean;
  onAction: (action: PipelineAction, run?: number) => void; onOpen: () => void;
}) {
  const [failed, setFailed] = useState<{ run: number; jobs: FailedJob[] | null } | null>(null);
  const run = p.runs[0];
  const state = runState(run);

  const { stats } = p;
  const usual = p.setup ? "" : [
    stats.seconds !== null && `zwykle ${duration(stats.seconds)}`,
    stats.failed > 0 && `nie udało się ${stats.failed} z ${stats.finished} ostatnich`,
  ].filter(Boolean).join(", ");

  const why = async () => {
    const res = await fetch(`/api/admin/pipelines?repo=${encodeURIComponent(repo)}&run=${run.id}`).catch(() => null);
    setFailed({ run: run.id, jobs: res?.ok ? (await res.json()).jobs : null });
  };

  return (
    <li className="flex flex-col gap-2 border-b border-[var(--border-color)] pb-3 last:border-0 last:pb-0">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <div className="min-w-0 flex-1 basis-56">
          <h3 className="font-semibold">{p.name}</h3>
          <p className="flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
            <span className={cn("size-2 rounded-full", p.enabled ? STATE[state].dot : "bg-muted-foreground", p.enabled && p.setup && "bg-status-development")} aria-hidden />
            <span className={cn(state === "failed" && p.enabled && "font-semibold text-destructive")}>{!p.enabled ? "wyłączony" : p.setup ? "czeka na ustawienie" : STATE[state].label}</span>
            {run && (
              <a href={run.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 underline">
                {date(run.startedAt)}{run.status === "completed" && `, ${duration(run.seconds)}`} <ExternalLink className="size-3" aria-hidden />
              </a>
            )}
            {usual && <span>{usual}</span>}
          </p>
          {p.enabled && p.setup && <p className="text-sm">Przechodzi, ale niczego nie buduje: <span lang="en">{p.setup}</span></p>}
        </div>
        <div className="flex flex-wrap gap-2">
          {state === "failed" && <Button size="sm" variant="ghost" onClick={why}>Co padło?</Button>}
          {canChange && p.enabled && state === "failed" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction("rerun", run.id)}>Ponów</Button>}
          {canChange && state === "running" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction("cancel", run.id)}>Zatrzymaj</Button>}
          {canChange && p.enabled && p.runnable && state !== "running" && <Button size="sm" variant="outline" disabled={busy} onClick={() => onAction("run")}>Uruchom</Button>}
          {canChange && <Button size="sm" variant="ghost" disabled={busy} onClick={() => onAction(p.enabled ? "disable" : "enable")}>{p.enabled ? "Wyłącz" : "Włącz"}</Button>}
          <Button size="sm" variant={needsFix(p) || p.tips ? "default" : "outline"} onClick={onOpen}>
            {p.problems ? "Napraw plik" : p.tips ? `Ulepsz (${p.tips})` : "Plik"}
          </Button>
        </div>
      </div>
      {failed && failed.run === run?.id && (
        <ul role="status" className="flex flex-col gap-1 text-sm">
          {!failed.jobs && <li className="text-destructive">Nie udało się sprawdzić.</li>}
          {failed.jobs?.length === 0 && <li>GitHub nie podał, które zadanie padło. Szczegóły są w linku z datą.</li>}
          {failed.jobs?.map((job) => (
            <li key={job.url}>
              <a href={job.url} target="_blank" rel="noopener noreferrer" className="underline">{job.name}</a>
              {job.step && <span className="text-muted-foreground">: krok „{job.step}”</span>}
            </li>
          ))}
        </ul>
      )}
    </li>
  );
}
