"use client";

import { startTransition, useActionState, useState } from "react";
import { Bug } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { useTranslation } from "@/hooks/use-translation";
import { useRouter } from "@/lib/locale-navigation";
import { submitGameReport } from "@/lib/game-reports-actions";
import {
  GAME_REPORT_BODY_MAX,
  GAME_REPORT_BODY_MIN,
  GAME_REPORT_KINDS,
  GAME_REPORT_PLATFORMS,
  GAME_REPORT_VERSION_MAX,
  type GameReportKind,
  type GameReportResult,
} from "@/lib/game-reports";
import { cn } from "@/lib/utils";

/** The small bug / feedback form, closed behind one button until needed. */
export function GameReportForm({ projectId }: { projectId: string }) {
  const { t } = useTranslation();
  const tr = t.gameReports;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [kind, setKind] = useState<GameReportKind>("bug");
  const [body, setBody] = useState("");
  const [version, setVersion] = useState("");
  const [platform, setPlatform] = useState("");
  // A sent report closes the form and shows up in "your reports".
  const [state, action, pending] = useActionState<{ result: GameReportResult | null }, FormData>(
    async (prev, formData) => {
      const next = await submitGameReport(projectId, prev, formData);
      if (next.result === "sent") {
        setOpen(false);
        setBody("");
        setVersion("");
        setPlatform("");
        router.refresh();
      }
      return next;
    },
    { result: null }
  );

  const message = state.result && <p role={state.result === "sent" ? "status" : "alert"}
    className={cn("text-sm", state.result !== "sent" && "text-destructive")}>{tr.results[state.result]}</p>;

  if (!open) {
    return (
      <div className="flex flex-col items-start gap-2">
        <Button variant="outline" onClick={() => setOpen(true)}>
          <Bug className="size-4" aria-hidden />
          {tr.open}
        </Button>
        {message}
      </div>
    );
  }

  const select = "h-9 w-full rounded-md border border-[var(--border-color)] bg-[var(--card-bg)] px-2 text-sm";
  return (
    <form
      // Not <form action>: React would clear the fields after a refused report
      // too (a controlled <select> as well).
      onSubmit={(e) => {
        e.preventDefault();
        const data = new FormData(e.currentTarget);
        startTransition(() => action(data));
      }}
      className="glass flex flex-col gap-4 rounded-[var(--radius-card)] p-4"
    >
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-medium">{tr.kind}</legend>
        <input type="hidden" name="kind" value={kind} />
        <div className="flex gap-2">
          {GAME_REPORT_KINDS.map((k) => (
            <button
              key={k}
              type="button"
              aria-pressed={kind === k}
              onClick={() => setKind(k)}
              className={cn(
                "rounded-full border px-4 py-2 text-sm font-semibold",
                kind === k ? "border-transparent bg-[var(--text)] text-[var(--bg)]" : "border-[var(--border-color)]"
              )}
            >
              {tr.kinds[k]}
            </button>
          ))}
        </div>
      </fieldset>
      <div className="flex flex-col gap-2">
        <Label htmlFor="game-report-body">{tr.body}</Label>
        <Textarea
          id="game-report-body"
          name="body"
          value={body}
          onChange={(e) => setBody(e.target.value)}
          required
          minLength={GAME_REPORT_BODY_MIN}
          maxLength={GAME_REPORT_BODY_MAX}
          rows={4}
          placeholder={tr.bodyPlaceholder}
          aria-describedby="game-report-body-hint"
          className="min-h-24 resize-y"
        />
        <p id="game-report-body-hint" className="text-xs text-muted-foreground">
          {tr.bodyHint.replace("{min}", String(GAME_REPORT_BODY_MIN)).replace("{max}", String(GAME_REPORT_BODY_MAX))}
        </p>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor="game-report-version">{tr.version}</Label>
          <Input id="game-report-version" name="version" value={version} onChange={(e) => setVersion(e.target.value)} maxLength={GAME_REPORT_VERSION_MAX} placeholder={tr.versionPlaceholder} />
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor="game-report-platform">{tr.platform}</Label>
          <select id="game-report-platform" name="platform" value={platform} onChange={(e) => setPlatform(e.target.value)} className={select}>
            <option value="">{tr.platformNone}</option>
            {GAME_REPORT_PLATFORMS.map((p) => (
              <option key={p} value={p}>{tr.platforms[p]}</option>
            ))}
          </select>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-end gap-2">
        <Button type="button" variant="ghost" onClick={() => setOpen(false)}>{tr.cancel}</Button>
        <Button type="submit" disabled={pending}>{pending ? tr.sending : tr.send}</Button>
      </div>
      {state.result !== "sent" && message}
    </form>
  );
}
